import { Router } from 'express'
import { z } from 'zod'
import { validateBranchName } from '@shared/rules'
import { providerFor } from '../providers/index.js'
import { asyncHandler } from '../middleware/security.js'
import { config } from '../config.js'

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
    res.json({ activity: await providerFor(req).listActivity(req.auth!.user.login) })
  }),
)
