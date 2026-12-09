import { Router } from 'express'
import { z } from 'zod'
import { validateBranchName } from '@shared/rules'
import { providerFor } from '../providers/index.js'
import { asyncHandler } from '../middleware/security.js'
import type { BranchOverview, PullSummary } from '@shared/types'
import { config } from '../config.js'
import { mapLimit } from '../util.js'

const MAX_OVERVIEW_BRANCHES = 150

export const repoRouter = Router()

export const ownerRepoSchema = z.object({
  owner: z.string().regex(/^[A-Za-z0-9_.-]{1,100}$/, 'invalid owner'),
  repo: z.string().regex(/^[A-Za-z0-9_.-]{1,100}$/, 'invalid repository name'),
})

export const branchField = z
  .string()
  .min(1)
  .max(200)
  .superRefine((v, ctx) => {
    const err = validateBranchName(v)
    if (err) ctx.addIssue({ code: 'custom', message: err })
  })

repoRouter.get(
  '/repos',
  asyncHandler(async (req, res) => {
    const q = z.string().max(100).optional().parse(req.query.q) ?? ''
    res.json({ repos: await providerFor(req).listRepos(q) })
  }),
)

repoRouter.get(
  '/repos/:owner/:repo/branches',
  asyncHandler(async (req, res) => {
    const { owner, repo } = ownerRepoSchema.parse(req.params)
    const provider = providerFor(req)
    const [meta, branches] = await Promise.all([provider.getRepo(owner, repo), provider.listBranches(owner, repo)])
    const isProtected = (name: string) => config.protectedBranches.some((p) => p.toLowerCase() === name.toLowerCase())
    res.json({
      repo: meta,
      branches: branches
        .map((b) => ({ ...b, protected: b.protected || isProtected(b.name) }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    })
  }),
)

/** Tree of any branch (used before a feature branch exists, e.g. to list projects). */
repoRouter.get(
  '/repos/:owner/:repo/tree',
  asyncHandler(async (req, res) => {
    const { owner, repo } = ownerRepoSchema.parse(req.params)
    const ref = branchField.parse(req.query.ref)
    res.json(await providerFor(req).getTree(owner, repo, ref))
  }),
)

repoRouter.get(
  '/repos/:owner/:repo/blob/:sha',
  asyncHandler(async (req, res) => {
    const { owner, repo } = ownerRepoSchema.parse(req.params)
    const sha = z.string().regex(/^[0-9a-f]{40}$/).parse(req.params.sha)
    res.json(await providerFor(req).getBlob(owner, repo, sha))
  }),
)

/** Collaborators: the people a pull request can be sent to for review. */
repoRouter.get(
  '/repos/:owner/:repo/people',
  asyncHandler(async (req, res) => {
    const { owner, repo } = ownerRepoSchema.parse(req.params)
    res.json({ people: await providerFor(req).listPeople(owner, repo) })
  }),
)

/** The signed-in user's recent Git activity, read live from the provider. */
repoRouter.get(
  '/activity',
  asyncHandler(async (req, res) => {
    const provider = providerFor(req)
    const login = req.auth!.user.login
    // The calendar is a nice-to-have: if it fails, the page still shows the activity list
    const [activity, calendar] = await Promise.all([
      provider.listActivity(login),
      provider.contributionCalendar(login).catch(() => null),
    ])
    res.json({ activity, calendar })
  }),
)

/**
 * Every branch with its latest save (who and when) and its open review, newest
 * first. Read live from the provider: one commit lookup per branch, capped.
 */
repoRouter.get(
  '/repos/:owner/:repo/branches/overview',
  asyncHandler(async (req, res) => {
    const { owner, repo } = ownerRepoSchema.parse(req.params)
    const provider = providerFor(req)
    const [meta, branches, pulls] = await Promise.all([
      provider.getRepo(owner, repo),
      provider.listBranches(owner, repo),
      provider.listPulls(owner, repo).catch(() => [] as PullSummary[]),
    ])
    const isProtected = (name: string) => config.protectedBranches.some((p) => p.toLowerCase() === name.toLowerCase())
    const list = branches.slice(0, MAX_OVERVIEW_BRANCHES)
    const rows: BranchOverview[] = await mapLimit(list, 8, async (b) => ({
      name: b.name,
      sha: b.sha,
      protected: b.protected || isProtected(b.name),
      isDefault: b.name === meta.defaultBranch,
      lastCommit: await provider.getCommit(owner, repo, b.sha).catch(() => null),
      pull: pulls.find((p) => p.head === b.name && p.state === 'open') ?? pulls.find((p) => p.head === b.name) ?? null,
    }))
    rows.sort((a, b) => (b.lastCommit?.date ?? '').localeCompare(a.lastCommit?.date ?? ''))
    res.json({ repo: meta, branches: rows, truncated: branches.length > list.length })
  }),
)

/** Commit history of one branch, newest first. */
repoRouter.get(
  '/repos/:owner/:repo/commits',
  asyncHandler(async (req, res) => {
    const { owner, repo } = ownerRepoSchema.parse(req.params)
    const branch = branchField.parse(req.query.branch)
    res.json({ commits: await providerFor(req).listCommits(owner, repo, branch) })
  }),
)

/** Recent reviews (pull requests), open and closed. */
repoRouter.get(
  '/repos/:owner/:repo/pulls',
  asyncHandler(async (req, res) => {
    const { owner, repo } = ownerRepoSchema.parse(req.params)
    res.json({ pulls: await providerFor(req).listPulls(owner, repo) })
  }),
)
