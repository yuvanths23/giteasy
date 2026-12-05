/**
 * End-to-end API test of the full workflow against the in-memory demo provider:
 * sign in → pick repository → create feature branch (with folder structure) →
 * commit & push → history → pull request with reviewers,
 * plus statelessness and the security guarantees (CSRF, auth, path traversal,
 * unsafe files, protected branches).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import type { AddressInfo } from 'node:net'

process.env.DEMO_MODE = 'true'
process.env.SESSION_SECRET = 'test-secret-test-secret-test-secret-1234'
process.env.GITHUB_CLIENT_ID = ''
process.env.GITHUB_CLIENT_SECRET = ''
process.env.ANTHROPIC_API_KEY = ''

let server: Server
let server2: Server
let base = ''
let base2 = ''
let cookie = ''
const H = { 'X-Requested-With': 'git-workflow-manager' }
const REPO = '/repos/acme/sdp-extensions'

async function call(method: string, url: string, body?: unknown, extraHeaders: Record<string, string> = H, origin = base) {
  const isForm = body instanceof FormData
  const res = await fetch(`${origin}/api${url}`, {
    method,
    headers: {
      ...extraHeaders,
      ...(cookie ? { Cookie: cookie } : {}),
      ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
    },
    body: isForm ? body : body ? JSON.stringify(body) : undefined,
  })
  const setCookie = res.headers.get('set-cookie')
  if (setCookie?.startsWith('gewm.sid=')) cookie = setCookie.split(';')[0]
  const json = await res.json().catch(() => null)
  return { status: res.status, json }
}

function commitForm(manifest: object, files: Record<string, string>) {
  const form = new FormData()
  form.append('manifest', JSON.stringify(manifest))
  for (const [field, content] of Object.entries(files)) form.append(field, new Blob([content]), 'file')
  return form
}

const listen = async (app: { listen: (p: number) => Server }) => {
  const s = app.listen(0)
  await new Promise((r) => s.once('listening', r))
  return { s, url: `http://127.0.0.1:${(s.address() as AddressInfo).port}` }
}

beforeAll(async () => {
  const { createApp } = await import('../backend/src/app')
  ;({ s: server, url: base } = await listen(createApp()))
  ;({ s: server2, url: base2 } = await listen(createApp()))
})

afterAll(() => {
  server?.close()
  server2?.close()
})

describe('auth, statelessness & security', () => {
  it('exposes public config', async () => {
    const { status, json } = await call('GET', '/config')
    expect(status).toBe(200)
    expect(json.demoMode).toBe(true)
    expect(json.protectedBranches).toContain('release')
  })

  it('rejects unauthenticated requests', async () => {
    expect((await call('GET', `${REPO}/features`)).status).toBe(401)
    expect((await call('GET', '/auth/me')).status).toBe(401)
  })

  it('rejects state-changing requests without the CSRF header', async () => {
    expect((await call('POST', '/auth/demo', undefined, {})).status).toBe(403)
  })

  it('signs in to demo mode', async () => {
    const { status, json } = await call('POST', '/auth/demo')
    expect(status).toBe(200)
    expect(json.user.login).toBe('demo-developer')
    expect(cookie).toMatch(/^gewm\.sid=/)
    expect((await call('GET', '/auth/me')).json.provider).toBe('demo')
  })

  it('keeps no server-side session: another server instance accepts the same cookie', async () => {
    const me = await call('GET', '/auth/me', undefined, H, base2)
    expect(me.status).toBe(200)
    expect(me.json.user.login).toBe('demo-developer')
  })

  it('rejects a tampered session cookie', async () => {
    const saved = cookie
    cookie = saved.slice(0, -4) + (saved.endsWith('AAAA') ? 'BBBB' : 'AAAA')
    expect((await call('GET', '/auth/me')).status).toBe(401)
    cookie = saved
  })

  it('never returns tokens in /auth/me', async () => {
    const me = await call('GET', '/auth/me')
    expect(JSON.stringify(me.json)).not.toMatch(/token/i)
  })
})

describe('workflow', () => {
  const branch = 'feature-ticket-sync-v2'
  const F = `${REPO}/features/${branch}`
  let headSha = ''

  it('lists repositories, branches and the folder structure file', async () => {
    const repos = await call('GET', '/repos?q=sdp')
    expect(repos.json.repos.map((r: { fullName: string }) => r.fullName)).toContain('acme/sdp-extensions')
    const br = await call('GET', `${REPO}/branches`)
    expect(br.json.branches.find((b: { name: string }) => b.name === 'release').protected).toBe(true)
    const tree = await call('GET', `${REPO}/tree?ref=release`)
    expect(tree.json.entries.some((e: { path: string }) => e.path === '.extflow.json')).toBe(true)
  })

  it('lists existing feature branches with their pull requests', async () => {
    const { json } = await call('GET', `${REPO}/features`)
    const fb = json.features.find((f: { branch: string }) => f.branch === 'feature-asset-tracker-export')
    expect(fb.pull.number).toBe(14)
    expect(fb.mine).toBe(true)
    expect(json.features.find((f: { branch: string }) => f.branch === 'feature-sla-timer').mine).toBe(false)
  })

  it('creates feature-<name> from the chosen base branch', async () => {
    const { status, json } = await call('POST', `${REPO}/features`, { baseBranch: 'release', featureName: 'Ticket Sync v2' })
    expect(status).toBe(201)
    expect(json.branch).toBe(branch)
    const dup = await call('POST', `${REPO}/features`, { baseBranch: 'release', featureName: 'Ticket Sync v2' })
    expect(dup.status).toBe(409)
    expect(dup.json.code).toBe('BRANCH_EXISTS')
  })

  it('saves a custom folder structure to a new branch and validates it', async () => {
    const structure = {
      version: 1,
      name: 'Portal',
      layout: 'single',
      projectsRoot: '',
      folders: [{ id: 'src', label: 'Source', path: 'src' }],
    }
    const ok = await call('POST', '/repos/acme/customer-portal/features', { baseBranch: 'release', featureName: 'Login page', structure })
    expect(ok.status).toBe(201)
    const tree = await call('GET', `/repos/acme/customer-portal/features/${ok.json.branch}/tree`)
    expect(tree.json.entries.some((e: { path: string }) => e.path === '.extflow.json')).toBe(true)

    const bad = await call('POST', '/repos/acme/customer-portal/features', {
      baseBranch: 'release',
      featureName: 'Bad structure',
      structure: { ...structure, folders: [{ id: 'x', label: 'X', path: '../escape' }] },
    })
    expect(bad.status).toBe(400)
  })

  it('resolves the base branch without any stored workspace', async () => {
    const { json } = await call('GET', F)
    expect(json.branchExists).toBe(true)
    expect(json.baseBranch).toBe('release')
    headSha = json.headSha
  })

  it('rejects path traversal, unsafe files, wrong and protected branches', async () => {
    const commit = (url: string, manifest: object, files: Record<string, string> = { f0: 'x' }) =>
      call('POST', `${url}/commit`, commitForm(manifest, files))
    const ok = { branch, message: 'feat: test' }

    const trav = await commit(F, { ...ok, changes: [{ path: '../outside.txt', action: 'upsert', field: 'f0' }] })
    expect(trav.json.code).toBe('INVALID_PATH')
    const git = await commit(F, { ...ok, changes: [{ path: '.git/hooks/pre-commit', action: 'upsert', field: 'f0' }] })
    expect(git.json.code).toBe('INVALID_PATH')
    const env = await commit(F, { ...ok, changes: [{ path: 'extensions/x/.env', action: 'upsert', field: 'f0' }] })
    expect(env.json.code).toBe('UNSAFE_FILE')
    const wrong = await commit(F, { ...ok, branch: 'release', changes: [{ path: 'a.txt', action: 'upsert', field: 'f0' }] })
    expect(wrong.json.code).toBe('WRONG_BRANCH')
    const prot = await commit(`${REPO}/features/release`, { ...ok, branch: 'release', changes: [{ path: 'a.txt', action: 'upsert', field: 'f0' }] })
    expect(prot.json.code).toBe('PROTECTED')
    const noMsg = await commit(F, { ...ok, message: ' ', changes: [{ path: 'a.txt', action: 'upsert', field: 'f0' }] })
    expect(noMsg.status).toBe(400)
  })

  it('commits and pushes added, modified and deleted files into the structure folders', async () => {
    const manifest = {
      branch,
      message: 'feat(ticket-sync): add retry button',
      expectedHeadSha: headSha,
      changes: [
        { path: 'extensions/ticket-sync/widget/app/retry.js', action: 'upsert', field: 'f0' },
        { path: 'extensions/ticket-sync/widget/app/styles.css', action: 'upsert', field: 'f1' },
        { path: 'extensions/ticket-sync/docs/README.md', action: 'delete' },
      ],
    }
    const { status, json } = await call(
      'POST',
      `${F}/commit`,
      commitForm(manifest, { f0: 'export const retry = () => {}\n', f1: 'body { margin: 0; }\n' }),
    )
    expect(status).toBe(201)
    expect(json.filesChanged).toBe(3)

    const tree = await call('GET', `${F}/tree`)
    const paths = tree.json.entries.map((e: { path: string }) => e.path)
    expect(paths).toContain('extensions/ticket-sync/widget/app/retry.js')
    expect(paths).not.toContain('extensions/ticket-sync/docs/README.md')
    expect(tree.json.sha).toBe(json.sha)
  })

  it('detects a stale head (someone else pushed)', async () => {
    const res = await call(
      'POST',
      `${F}/commit`,
      commitForm({ branch, message: 'fix: stale', expectedHeadSha: headSha, changes: [{ path: 'b.txt', action: 'upsert', field: 'f0' }] }, { f0: 'b' }),
    )
    expect(res.status).toBe(409)
    expect(res.json.code).toBe('HEAD_MOVED')
  })

  it('reports history and changed files relative to the base branch', async () => {
    const { json } = await call('GET', `${F}/history?base=release`)
    expect(json.comparison.aheadBy).toBe(1)
    expect(json.comparison.commits[0].message).toBe('feat(ticket-sync): add retry button')
    expect(json.comparison.files).toContain('extensions/ticket-sync/widget/app/retry.js')
  })

  it('lists collaborators who can review', async () => {
    const { json } = await call('GET', `${REPO}/people`)
    expect(json.people.map((p: { login: string }) => p.login)).toEqual(expect.arrayContaining(['priya-raman', 'arjun-mehta']))
  })

  it('opens a pull request with reviewers, then adds another reviewer', async () => {
    expect((await call('GET', `${F}/pull`)).json.pull).toBeNull()
    const { status, json } = await call('POST', `${F}/pull`, {
      title: 'Ticket Sync v2',
      body: 'Adds retry',
      base: 'release',
      reviewers: ['priya-raman', 'demo-developer'],
    })
    expect(status).toBe(201)
    expect(json.pull.base).toBe('release')
    expect(json.pull.requestedReviewers).toEqual(['priya-raman'])
    expect(json.reviewerError).toBeNull()

    const more = await call('POST', `${F}/pull/reviewers`, { reviewers: ['arjun-mehta'] })
    expect(more.json.pull.requestedReviewers).toEqual(['priya-raman', 'arjun-mehta'])
    const bad = await call('POST', `${F}/pull/reviewers`, { reviewers: ['not-a-collaborator'] })
    expect(bad.json.code).toBe('REVIEWERS')

    const again = await call('POST', `${F}/pull`, { title: 'dup', base: 'release' })
    expect(again.json.code).toBe('PR_EXISTS')
  })

  it('reads activity from the Git provider', async () => {
    const { json } = await call('GET', '/activity')
    const actions = json.activity.map((a: { action: string }) => a.action)
    expect(actions).toEqual(expect.arrayContaining(['branch.create', 'commit.push', 'pr.open', 'pr.reviewers']))
  })

  it('lists every branch with its last save, newest first', async () => {
    const { status, json } = await call('GET', `${REPO}/branches/overview`)
    expect(status).toBe(200)
    const names = json.branches.map((b: { name: string }) => b.name)
    expect(names).toEqual(expect.arrayContaining(['release', 'main']))
    const release = json.branches.find((b: { name: string }) => b.name === 'release')
    expect(release.protected).toBe(true)
    expect(release.lastCommit.authorName).toBeTruthy()
    const dates = json.branches.map((b: { lastCommit: { date: string } | null }) => b.lastCommit?.date ?? '')
    expect([...dates].sort().reverse()).toEqual(dates)
  })

  it('returns the commit history of a branch', async () => {
    const { status, json } = await call('GET', `${REPO}/commits?branch=release`)
    expect(status).toBe(200)
    expect(json.commits.length).toBeGreaterThan(0)
    expect(json.commits[0]).toHaveProperty('sha')
    expect((await call('GET', `${REPO}/commits?branch=..%2Fbad`)).status).toBe(400)
  })

  it('lists reviews', async () => {
    const { json } = await call('GET', `${REPO}/pulls`)
    expect(json.pulls.some((p: { number: number }) => p.number === 14)).toBe(true)
  })

  it('keeps Sha smart answers off without an API key', async () => {
    const res = await call('POST', '/sha/chat', { messages: [{ role: 'user', content: 'hello' }] })
    expect(res.status).toBe(404)
    expect(res.json.code).toBe('SHA_AI_OFF')
  })

  it('signs out', async () => {
    await call('POST', '/auth/logout')
    cookie = ''
    expect((await call('GET', F)).status).toBe(401)
  })
})
