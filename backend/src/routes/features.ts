import { Router, type Request } from 'express'
import multer from 'multer'
import { z } from 'zod'
import {
  MAX_COMMIT_BYTES,
  MAX_FILE_BYTES,
  MAX_FILES_PER_COMMIT,
  buildFeatureBranchName,
  checkFileSafety,
  isProtectedBranch,
  normalizeRepoPath,
  validateCommitMessage,
  validateRepoPath,
} from '@shared/rules'
import { STRUCTURE_FILE, serializeStructure, validateStructure } from '@shared/structure'
import type { CommitRequestManifest, ExtensionStructure, FeatureInfo, FeatureSummary } from '@shared/types'
import { config } from '../config.js'
import { asyncHandler } from '../middleware/security.js'
import { type GitProvider, providerFor, ProviderError } from '../providers/index.js'
import type { FileChange } from '../providers/types.js'
import { branchField, ownerRepoSchema } from './repos.js'

/**
 * Feature branches ("workspaces"). Nothing is stored by this app: a feature is
 * identified by repository + branch name, and everything about it (files,
 * commits, base branch, pull request, reviewers) is read live from Git.
 */
export const featureRouter = Router()

const BASE = '/repos/:owner/:repo/features'

function target(req: Request) {
  const { owner, repo } = ownerRepoSchema.parse(req.params)
  const branch = req.params.branch === undefined ? '' : branchField.parse(req.params.branch)
  return { owner, repo, branch }
}

function assertWritable(branch: string) {
  if (isProtectedBranch(branch, config.protectedBranches)) {
    throw new ProviderError(403, `"${branch}" is protected. Changes reach it through a pull request.`, 'PROTECTED')
  }
}

/** Run async work over items with bounded concurrency. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let i = 0
  const worker = async () => {
    while (i < items.length) {
      const idx = i++
      out[idx] = await fn(items[idx])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

/**
 * Which branch does this feature merge back into? In order: what the client
 * asked for, the base of the branch's pull request, the team default, the
 * repository default.
 */
async function resolveBase(
  provider: GitProvider,
  owner: string,
  repo: string,
  branch: string,
  requested: string | undefined,
  defaultBranch: string,
): Promise<{ base: string; source: FeatureInfo['baseSource'] }> {
  if (requested && requested !== branch && (await provider.getBranch(owner, repo, requested))) {
    return { base: requested, source: 'request' }
  }
  const pull = await provider.findPullForBranch(owner, repo, branch).catch(() => null)
  if (pull) return { base: pull.base, source: 'pull' }
  if (config.defaultBaseBranch !== branch && (await provider.getBranch(owner, repo, config.defaultBaseBranch))) {
    return { base: config.defaultBaseBranch, source: 'default' }
  }
  return { base: defaultBranch, source: 'default' }
}

const structureSchema = z.object({
  version: z.literal(1),
  name: z.string().trim().min(1).max(80),
  layout: z.enum(['projects', 'single']),
  projectsRoot: z.string().max(200),
  folders: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9._-]{1,60}$/),
        label: z.string().trim().min(1).max(60),
        path: z.string().min(1).max(200),
        hint: z.string().max(300).optional(),
      }),
    )
    .min(1)
    .max(12),
})

function checkStructure(input: unknown): ExtensionStructure {
  const s = structureSchema.parse(input) as ExtensionStructure
  const norm: ExtensionStructure = {
    ...s,
    projectsRoot: normalizeRepoPath(s.projectsRoot),
    folders: s.folders.map((f) => ({ ...f, path: normalizeRepoPath(f.path) })),
  }
  const err = validateStructure(norm)
  if (err) throw new ProviderError(400, err, 'VALIDATION')
  return norm
}

async function commitStructure(provider: GitProvider, owner: string, repo: string, branch: string, s: ExtensionStructure, expectedHeadSha?: string) {
  return provider.commitChanges(
    owner,
    repo,
    branch,
    `chore: set up "${s.name}" folder structure\n\nAdds ${STRUCTURE_FILE}, which tells the workflow app which folders an extension has.`,
    [{ path: STRUCTURE_FILE, action: 'upsert', content: Buffer.from(serializeStructure(s), 'utf8') }],
    expectedHeadSha,
  )
}

// ---- List & create ------------------------------------------------------------------

featureRouter.get(
  BASE,
  asyncHandler(async (req, res) => {
    const { owner, repo } = target(req)
    const provider = providerFor(req)
    const me = req.auth!.user.login
    const [branches, pulls] = await Promise.all([provider.listBranches(owner, repo), provider.listPulls(owner, repo)])
    const features = branches
      .filter((b) => b.name.startsWith(config.branchPrefix) && !isProtectedBranch(b.name, config.protectedBranches))
      .slice(0, 60)
    const summaries: FeatureSummary[] = await mapLimit(features, 6, async (b) => {
      const lastCommit = await provider.getCommit(owner, repo, b.sha).catch(() => null)
      const pull = pulls.find((p) => p.head === b.name && p.state === 'open') ?? pulls.find((p) => p.head === b.name) ?? null
      return {
        branch: b.name,
        sha: b.sha,
        lastCommit,
        pull,
        mine: lastCommit?.authorLogin === me || pull?.author === me,
      }
    })
    summaries.sort((a, b) => (b.lastCommit?.date ?? '').localeCompare(a.lastCommit?.date ?? ''))
    res.json({ features: summaries })
  }),
)

const createSchema = z.object({
  baseBranch: branchField,
  featureName: z.string().trim().min(1).max(100),
  /** When given, the folder structure is saved to the new branch as STRUCTURE_FILE. */
  structure: z.unknown().optional(),
})

featureRouter.post(
  BASE,
  asyncHandler(async (req, res) => {
    const { owner, repo } = target(req)
    const body = createSchema.parse(req.body)
    const structure = body.structure === undefined ? null : checkStructure(body.structure)
    const branch = buildFeatureBranchName(config.branchPrefix, body.featureName)
    if (!branch) throw new ProviderError(400, 'Use letters or numbers in the feature name.', 'VALIDATION')
    branchField.parse(branch)
    assertWritable(branch)

    const provider = providerFor(req)
    const created = await provider.createBranch(owner, repo, branch, body.baseBranch)
    let headSha = created.sha
    if (structure) headSha = (await commitStructure(provider, owner, repo, branch, structure, created.sha)).sha
    res.status(201).json({ branch, headSha, baseBranch: body.baseBranch })
  }),
)

// ---- One feature ------------------------------------------------------------------------

featureRouter.get(
  `${BASE}/:branch`,
  asyncHandler(async (req, res) => {
    const { owner, repo, branch } = target(req)
    const requested = req.query.base ? branchField.parse(req.query.base) : undefined
    const provider = providerFor(req)
    const [meta, head] = await Promise.all([provider.getRepo(owner, repo), provider.getBranch(owner, repo, branch)])
    const { base, source } = await resolveBase(provider, owner, repo, branch, requested, meta.defaultBranch)
    const info: FeatureInfo = {
      repo: meta,
      branch,
      branchExists: Boolean(head),
      headSha: head?.sha ?? null,
      baseBranch: base,
      baseSource: source,
    }
    res.json(info)
  }),
)

featureRouter.get(
  `${BASE}/:branch/tree`,
  asyncHandler(async (req, res) => {
    const { owner, repo, branch } = target(req)
    res.json(await providerFor(req).getTree(owner, repo, branch))
  }),
)

/** Save the folder structure to this branch (it reaches the base branch through the pull request). */
featureRouter.post(
  `${BASE}/:branch/structure`,
  asyncHandler(async (req, res) => {
    const { owner, repo, branch } = target(req)
    assertWritable(branch)
    const body = z
      .object({ structure: z.unknown(), expectedHeadSha: z.string().regex(/^[0-9a-f]{40}$/).optional() })
      .parse(req.body)
    const result = await commitStructure(providerFor(req), owner, repo, branch, checkStructure(body.structure), body.expectedHeadSha)
    res.status(201).json(result)
  }),
)

// ---- Commit & push -------------------------------------------------------------------

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_BYTES,
    files: MAX_FILES_PER_COMMIT,
    fields: 5,
    fieldSize: 2 * 1024 * 1024,
    parts: MAX_FILES_PER_COMMIT + 10,
  },
})

const manifestSchema = z.object({
  branch: z.string().min(1).max(200),
  message: z.string().max(5000),
  expectedHeadSha: z.string().regex(/^[0-9a-f]{40}$/).optional(),
  changes: z
    .array(
      z.object({
        path: z.string().min(1).max(400),
        action: z.enum(['upsert', 'delete']),
        field: z.string().regex(/^f\d{1,5}$/).optional(),
      }),
    )
    .min(1, 'Select at least one file to commit.')
    .max(MAX_FILES_PER_COMMIT),
})

featureRouter.post(
  `${BASE}/:branch/commit`,
  upload.any(),
  asyncHandler(async (req, res) => {
    const { owner, repo, branch } = target(req)
    let manifest: CommitRequestManifest
    try {
      manifest = manifestSchema.parse(JSON.parse(String(req.body?.manifest ?? '')))
    } catch (err) {
      if (err instanceof SyntaxError) throw new ProviderError(400, 'Missing or malformed commit manifest.', 'VALIDATION')
      throw err
    }

    // Commits only go to the feature branch in the URL, and never to protected branches.
    if (manifest.branch !== branch) {
      throw new ProviderError(400, "Commits can only target this feature's own branch.", 'WRONG_BRANCH')
    }
    assertWritable(branch)
    const msgErr = validateCommitMessage(manifest.message)
    if (msgErr) throw new ProviderError(400, msgErr, 'VALIDATION')

    const files = new Map((req.files as Express.Multer.File[] | undefined)?.map((f) => [f.fieldname, f]) ?? [])
    const seen = new Set<string>()
    let totalBytes = 0
    const changes: FileChange[] = []

    for (const item of manifest.changes) {
      const path = normalizeRepoPath(item.path)
      const pathErr = validateRepoPath(path)
      if (pathErr) throw new ProviderError(400, `${item.path}: ${pathErr}`, 'INVALID_PATH')
      if (seen.has(path)) throw new ProviderError(400, `Duplicate path in commit: ${path}`, 'DUPLICATE_PATH')
      seen.add(path)

      const safety = checkFileSafety(path)
      if (safety?.level === 'block' && item.action === 'upsert') {
        throw new ProviderError(400, `${path} was blocked: ${safety.reason}.`, 'UNSAFE_FILE')
      }

      if (item.action === 'upsert') {
        const file = item.field ? files.get(item.field) : undefined
        if (!file) throw new ProviderError(400, `File data missing for ${path}.`, 'MISSING_FILE')
        totalBytes += file.size
        if (totalBytes > MAX_COMMIT_BYTES) {
          throw new ProviderError(413, `Commit exceeds the ${MAX_COMMIT_BYTES / 1024 / 1024} MB limit. Split it into smaller commits.`, 'TOO_LARGE')
        }
        changes.push({ path, action: 'upsert', content: file.buffer })
      } else {
        changes.push({ path, action: 'delete' })
      }
    }

    const result = await providerFor(req).commitChanges(
      owner,
      repo,
      branch,
      manifest.message.trim(),
      changes,
      manifest.expectedHeadSha,
    )
    res.status(201).json(result)
  }),
)

// ---- History -------------------------------------------------------------------------

featureRouter.get(
  `${BASE}/:branch/history`,
  asyncHandler(async (req, res) => {
    const { owner, repo, branch } = target(req)
    const base = branchField.parse(req.query.base)
    const provider = providerFor(req)
    const [comparison, recent] = await Promise.all([
      provider.compare(owner, repo, base, branch).catch(() => null),
      provider.listCommits(owner, repo, branch),
    ])
    res.json({ comparison, recent })
  }),
)

// ---- Pull requests & reviewers ---------------------------------------------------------

featureRouter.get(
  `${BASE}/:branch/pull`,
  asyncHandler(async (req, res) => {
    const { owner, repo, branch } = target(req)
    res.json({ pull: await providerFor(req).findPullForBranch(owner, repo, branch) })
  }),
)

const loginList = z.array(z.string().regex(/^[A-Za-z0-9-]{1,39}$/)).max(15)

const pullSchema = z.object({
  title: z.string().trim().min(3).max(256),
  body: z.string().max(20000).default(''),
  base: branchField,
  draft: z.boolean().default(false),
  reviewers: loginList.default([]),
})

featureRouter.post(
  `${BASE}/:branch/pull`,
  asyncHandler(async (req, res) => {
    const { owner, repo, branch } = target(req)
    const body = pullSchema.parse(req.body)
    if (body.base === branch) throw new ProviderError(400, 'Target branch must differ from the feature branch.', 'VALIDATION')
    const provider = providerFor(req)
    let pull = await provider.createPull(owner, repo, {
      title: body.title,
      body: body.body,
      head: branch,
      base: body.base,
      draft: body.draft,
    })
    const reviewers = body.reviewers.filter((l) => l !== req.auth!.user.login)
    let reviewerError: string | null = null
    if (reviewers.length) {
      try {
        pull = await provider.requestReviewers(owner, repo, pull.number, reviewers)
      } catch (err) {
        // The pull request exists; report the reviewer problem without failing the whole request.
        reviewerError = err instanceof ProviderError ? err.message : 'Could not add reviewers.'
      }
    }
    res.status(201).json({ pull, reviewerError })
  }),
)

featureRouter.post(
  `${BASE}/:branch/pull/reviewers`,
  asyncHandler(async (req, res) => {
    const { owner, repo, branch } = target(req)
    const { reviewers } = z.object({ reviewers: loginList.min(1) }).parse(req.body)
    const provider = providerFor(req)
    const pull = await provider.findPullForBranch(owner, repo, branch)
    if (!pull || pull.state !== 'open') throw new ProviderError(404, 'This branch has no open pull request.', 'NO_PULL')
    res.json({ pull: await provider.requestReviewers(owner, repo, pull.number, reviewers) })
  }),
)
