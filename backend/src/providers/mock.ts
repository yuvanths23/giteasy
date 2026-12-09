import { createHash } from 'node:crypto'
import { STRUCTURE_FILE, STRUCTURE_PRESETS, serializeStructure } from '@shared/structure'
import type {
  ActivityAction,
  ActivityEntry,
  ContributionDay,
  Branch,
  CommitResult,
  CommitSummary,
  Comparison,
  FileContent,
  Person,
  PullRequest,
  PullSummary,
  Repo,
  RepoTree,
  TreeEntry,
  User,
} from '@shared/types'
import { gitBlobSha } from '../services/crypto.js'
import { type CreatePullInput, type FileChange, type GitProvider, ProviderError } from './types.js'

/**
 * In-memory Git provider used for DEMO_MODE. It behaves like a tiny Git host:
 * content-addressed blobs, commits with parents, branches as refs and PRs.
 * Lets anyone try the full workflow without configuring GitHub.
 */

export const DEMO_USER: User = {
  id: 'demo:1',
  login: 'demo-developer',
  name: 'Demo Developer',
  avatarUrl:
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="#6366f1"/><text x="32" y="41" font-family="Arial" font-size="26" font-weight="700" fill="#fff" text-anchor="middle">DD</text></svg>',
    ),
  profileUrl: '#',
}

interface MockCommit {
  sha: string
  parents: string[]
  message: string
  author: string
  date: string
  files: Map<string, string> // path -> blob sha
}

interface MockRepo {
  meta: Repo
  commits: Map<string, MockCommit>
  branches: Map<string, string>
  protectedBranches: Set<string>
  pulls: PullRequest[]
  people: Person[]
}

const blobs = new Map<string, Buffer>()
const events: ActivityEntry[] = []
let eventSeq = 0

function log(e: { actor: string; action: ActivityAction; repo: string; branch: string | null; detail: string; at?: string }) {
  events.push({ id: `e${++eventSeq}`, url: null, ...e, at: e.at ?? new Date().toISOString() })
}
const repos = new Map<string, MockRepo>()

const key = (owner: string, repo: string) => `${owner}/${repo}`.toLowerCase()

function putBlob(content: Buffer | string): string {
  const buf = typeof content === 'string' ? Buffer.from(content, 'utf8') : content
  const sha = gitBlobSha(buf)
  blobs.set(sha, buf)
  return sha
}

function commitSha(parents: string[], message: string, files: Map<string, string>, date: string): string {
  const h = createHash('sha1')
  h.update(parents.join(',')).update(message).update(date)
  for (const [p, s] of [...files.entries()].sort()) h.update(`${p}:${s};`)
  return h.digest('hex')
}

function addCommit(
  r: MockRepo,
  parent: string | null,
  message: string,
  author: string,
  date: string,
  change: (files: Map<string, string>) => void,
): string {
  const files = new Map(parent ? r.commits.get(parent)!.files : [])
  change(files)
  const parents = parent ? [parent] : []
  const sha = commitSha(parents, message, files, date)
  r.commits.set(sha, { sha, parents, message, author, date, files })
  return sha
}

const daysAgo = (d: number, h = 0) => new Date(Date.now() - d * 86400000 - h * 3600000).toISOString()

function createRepo(owner: string, name: string, description: string, isPrivate: boolean, daysOld: number): MockRepo {
  const r: MockRepo = {
    meta: {
      id: String(repos.size + 1),
      owner,
      name,
      fullName: `${owner}/${name}`,
      private: isPrivate,
      description,
      defaultBranch: 'main',
      updatedAt: daysAgo(daysOld),
      htmlUrl: '#',
      permissions: { push: true, admin: false },
    },
    commits: new Map(),
    branches: new Map(),
    protectedBranches: new Set(['main', 'release']),
    pulls: [],
    people: [],
  }
  repos.set(key(owner, name), r)
  return r
}

function seed() {
  const set = (files: Map<string, string>, p: string, c: string) => files.set(p, putBlob(c))
  const manifest = (name: string, version: string, locations: string[]) =>
    JSON.stringify({ name, version, locations, permissions: ['requests.read'] }, null, 2) + '\n'

  // ---- acme/sdp-extensions: SDP extensions, one folder per extension --------
  const ext = createRepo('acme', 'sdp-extensions', 'ServiceDesk Plus extensions: widget, docs and Deluge callbacks', true, 0)

  let head = addCommit(ext, null, 'chore: repository structure for SDP extensions', 'Priya Raman', daysAgo(40), (f) => {
    set(f, 'README.md', '# SDP extensions\n\nEach extension lives in `extensions/<name>/` with three folders:\n\n- `widget/` — the extension widget\n- `docs/` — documentation\n- `deluge-callback/` — Deluge callback code\n\nBranch from `release` as `feature-<name>` and open a pull request into `release`.\n')
    set(f, '.gitignore', 'node_modules/\ndist/\n.env\n*.log\n')
    set(f, STRUCTURE_FILE, serializeStructure(STRUCTURE_PRESETS[0].structure))
  })
  head = addCommit(ext, head, 'feat(ticket-sync): add ticket sync extension', 'Arjun Mehta', daysAgo(30), (f) => {
    set(f, 'extensions/ticket-sync/widget/plugin-manifest.json', manifest('ticket-sync', '1.0.0', ['request.rightpanel']))
    set(f, 'extensions/ticket-sync/widget/app/widget.html', '<!doctype html>\n<html>\n  <head>\n    <meta charset="utf-8" />\n    <link rel="stylesheet" href="styles.css" />\n  </head>\n  <body>\n    <div id="sync-status">Loading…</div>\n    <button id="sync-now">Sync now</button>\n    <script src="widget.js"></script>\n  </body>\n</html>\n')
    set(f, 'extensions/ticket-sync/widget/app/widget.js', "const statusEl = document.getElementById('sync-status')\nconst button = document.getElementById('sync-now')\n\nasync function sync() {\n  statusEl.textContent = 'Syncing…'\n  const res = await App.request('/sync', { method: 'POST' })\n  statusEl.textContent = res.ok ? 'Up to date' : 'Sync failed'\n}\n\nbutton.addEventListener('click', sync)\nsync()\n")
    set(f, 'extensions/ticket-sync/widget/app/styles.css', 'body {\n  font-family: system-ui, sans-serif;\n  padding: 12px;\n}\n')
    set(f, 'extensions/ticket-sync/docs/README.md', '# Ticket Sync\n\nKeeps helpdesk tickets in sync with the external tracker.\n\n## Setup\n\n1. Install the extension\n2. Add the tracker URL in settings\n')
    set(f, 'extensions/ticket-sync/deluge-callback/on_request_update.dg', 'void onRequestUpdate(map request)\n{\n\tinfo "Request updated: " + request.get("id");\n\tresponse = invokeurl\n\t[\n\t\turl :"https://tracker.example.com/sync"\n\t\ttype :POST\n\t\tparameters:request.toString()\n\t];\n}\n')
  })
  head = addCommit(ext, head, 'feat(asset-tracker): add asset tracker extension', 'Priya Raman', daysAgo(21), (f) => {
    set(f, 'extensions/asset-tracker/widget/plugin-manifest.json', manifest('asset-tracker', '0.9.0', ['asset.rightpanel']))
    set(f, 'extensions/asset-tracker/widget/app/panel.html', '<!doctype html>\n<html>\n  <body>\n    <h3>Asset history</h3>\n    <ul id="history"></ul>\n    <script src="panel.js"></script>\n  </body>\n</html>\n')
    set(f, 'extensions/asset-tracker/widget/app/panel.js', "async function load() {\n  const list = document.getElementById('history')\n  const items = await App.request('/assets/history')\n  list.innerHTML = items.map((i) => `<li>${i.date} — ${i.event}</li>`).join('')\n}\n\nload()\n")
    set(f, 'extensions/asset-tracker/docs/README.md', '# Asset Tracker\n\nShows the history of an asset in the right panel.\n')
    set(f, 'extensions/asset-tracker/deluge-callback/on_asset_update.dg', 'void onAssetUpdate(map asset)\n{\n\tinfo "Asset updated: " + asset.get("id");\n}\n')
  })
  head = addCommit(ext, head, 'fix(ticket-sync): handle sync failures gracefully', 'Arjun Mehta', daysAgo(12), (f) => {
    set(f, 'extensions/ticket-sync/widget/app/widget.js', "const statusEl = document.getElementById('sync-status')\nconst button = document.getElementById('sync-now')\n\nasync function sync() {\n  statusEl.textContent = 'Syncing…'\n  try {\n    const res = await App.request('/sync', { method: 'POST' })\n    statusEl.textContent = res.ok ? 'Up to date' : 'Sync failed'\n  } catch (err) {\n    statusEl.textContent = 'Sync failed — retry in a moment'\n  }\n}\n\nbutton.addEventListener('click', sync)\nsync()\n")
  })
  ext.branches.set('main', head)
  ext.branches.set('release', head)

  // A feature branch already in review, to show the review workflow
  let fb = addCommit(ext, head, 'feat(asset-tracker): add CSV export to history panel', DEMO_USER.login, daysAgo(3, 4), (f) => {
    set(f, 'extensions/asset-tracker/widget/app/export.js', "export function toCsv(items) {\n  const rows = [['date', 'event'], ...items.map((i) => [i.date, i.event])]\n  return rows.map((r) => r.join(',')).join('\\n')\n}\n")
  })
  fb = addCommit(ext, fb, 'docs(asset-tracker): document CSV export', DEMO_USER.login, daysAgo(2, 2), (f) => {
    set(f, 'extensions/asset-tracker/docs/README.md', '# Asset Tracker\n\nShows the history of an asset in the right panel.\n\n## CSV export\n\nClick **Export** to download the history as CSV.\n')
  })
  ext.branches.set('feature-asset-tracker-export', fb)
  ext.pulls.push({
    number: 14,
    title: 'Asset tracker: CSV export',
    body: 'Adds CSV export to the asset history panel and documents it.',
    state: 'open',
    merged: false,
    draft: false,
    htmlUrl: '#',
    head: 'feature-asset-tracker-export',
    base: 'release',
    createdAt: daysAgo(2, 1),
    updatedAt: daysAgo(1),
    author: DEMO_USER.login,
    mergeable: true,
    reviews: [{ user: 'priya-raman', avatarUrl: null, state: 'CHANGES_REQUESTED', submittedAt: daysAgo(1) }],
    requestedReviewers: ['arjun-mehta'],
    comments: 3,
    commits: 2,
    changedFiles: 2,
  })

  // A teammate's branch, so "All branches" has something in it
  const tb = addCommit(ext, head, 'feat(sla-timer): first version of the SLA timer widget', 'Lena Ortiz', daysAgo(1, 3), (f) => {
    set(f, 'extensions/sla-timer/widget/plugin-manifest.json', manifest('sla-timer', '0.1.0', ['request.rightpanel']))
    set(f, 'extensions/sla-timer/docs/README.md', '# SLA timer\n\nWork in progress.\n')
  })
  ext.branches.set('feature-sla-timer', tb)

  // More teammates' branches, in both "feature-" and "feature/" spellings, so lists need more than one page
  const more: [string, string, string, number][] = [
    ['feature/clickup-update', 'Update ClickUp widget and help documentation', 'Priya Raman', 2],
    ['feature/redmine-update', 'Update Redmine widget and help documentation', 'Priya Raman', 4],
    ['feature-newrelic', 'Uploading New-Relic widget files', 'Arjun Mehta', 6],
    ['feature/datadog-callback-update', 'Add updated Datadog callback function', 'Sam Kim', 9],
    ['feature-trello', 'Add Trello extension', DEMO_USER.login, 11],
    ['feature-snowflake-extension', 'Uploading the snowflake codes version 1', 'Lena Ortiz', 14],
    ['feature-freshservice-extension', 'Uploading the widget and helpdoc', 'Arjun Mehta', 17],
    ['feature-splunk-extension', 'Uploading the latest callback version 2', 'Sam Kim', 20],
    ['feature/asana-extension', 'Update Asana extension and help documentation', 'Priya Raman', 23],
    ['backup-before-revert', 'Updated README', 'Arjun Mehta', 40],
  ]
  for (const [name, message, author, days] of more) {
    const slug = name.replace(/^feature[-/]/, '')
    const sha = addCommit(ext, head, message, author, daysAgo(days, 2), (f) => {
      set(f, `extensions/${slug}/docs/README.md`, `# ${slug}\n\n${message}\n`)
    })
    ext.branches.set(name, sha)
  }
  // One finished feature whose branch was never deleted
  ext.pulls.push({
    number: 9,
    title: 'Asana extension',
    body: 'Adds the Asana extension.',
    state: 'closed',
    merged: true,
    draft: false,
    htmlUrl: '#',
    head: 'feature/asana-extension',
    base: 'release',
    createdAt: daysAgo(25),
    updatedAt: daysAgo(22),
    author: 'priya-raman',
    mergeable: null,
    reviews: [],
    requestedReviewers: [],
    comments: 0,
    commits: 1,
    changedFiles: 1,
  })

  ext.people = [
    { login: DEMO_USER.login, name: DEMO_USER.name, avatarUrl: DEMO_USER.avatarUrl, role: 'write' },
    { login: 'priya-raman', name: 'Priya Raman', avatarUrl: null, role: 'admin' },
    { login: 'arjun-mehta', name: 'Arjun Mehta', avatarUrl: null, role: 'maintain' },
    { login: 'lena-ortiz', name: 'Lena Ortiz', avatarUrl: null, role: 'write' },
    { login: 'sam-kim', name: 'Sam Kim', avatarUrl: null, role: 'write' },
  ]

  // ---- acme/customer-portal: no folder structure yet (shows the set-up step) --
  const portal = createRepo('acme', 'customer-portal', 'Self-service customer portal (React)', true, 5)
  const ph = addCommit(portal, null, 'chore: bootstrap portal', 'Lena Ortiz', daysAgo(60), (f) => {
    set(f, 'README.md', '# Customer Portal\n')
    set(f, 'src/App.tsx', 'export default function App() {\n  return <h1>Customer Portal</h1>\n}\n')
    set(f, 'package.json', '{\n  "name": "customer-portal",\n  "private": true\n}\n')
  })
  portal.branches.set('main', ph)
  portal.branches.set('release', ph)
  portal.people = ext.people.slice(0, 4)

  const tpl = createRepo('demo-developer', 'extension-templates', 'Starter templates for new extensions', false, 18)
  const th = addCommit(tpl, null, 'docs: add template index', DEMO_USER.login, daysAgo(90), (f) => {
    set(f, 'README.md', '# Extension templates\n\n- right-panel\n- admin-widget\n- callback\n')
    set(f, 'right-panel/plugin-manifest.json', '{\n  "name": "right-panel-template",\n  "version": "0.1.0"\n}\n')
  })
  tpl.branches.set('main', th)
  tpl.branches.set('release', th)
  tpl.people = [ext.people[0]]

  // Past activity for the demo user
  log({ actor: DEMO_USER.login, action: 'pr.merge', repo: 'acme/customer-portal', branch: 'feature-sso-banner', detail: '#9 SSO banner on the login page', at: daysAgo(6, 3) })
  log({ actor: DEMO_USER.login, action: 'commit.push', repo: 'acme/customer-portal', branch: 'feature-sso-banner', detail: 'fix(sso-banner): spacing on small screens', at: daysAgo(7, 2) })
  log({ actor: DEMO_USER.login, action: 'pr.open', repo: 'acme/customer-portal', branch: 'feature-sso-banner', detail: '#9 SSO banner on the login page', at: daysAgo(9, 5) })
  log({ actor: DEMO_USER.login, action: 'commit.push', repo: 'acme/customer-portal', branch: 'feature-sso-banner', detail: 'feat(sso-banner): first version', at: daysAgo(10, 1) })
  log({ actor: DEMO_USER.login, action: 'branch.create', repo: 'acme/customer-portal', branch: 'feature-sso-banner', detail: 'Created branch feature-sso-banner', at: daysAgo(10, 3) })
  log({ actor: DEMO_USER.login, action: 'pr.review', repo: 'acme/sdp-extensions', branch: 'feature-sla-timer', detail: 'Reviewed #12 — commented', at: daysAgo(12, 6) })
  log({ actor: DEMO_USER.login, action: 'branch.delete', repo: 'acme/sdp-extensions', branch: 'feature-ticket-sync', detail: 'Deleted branch feature-ticket-sync', at: daysAgo(13, 2) })
  log({ actor: DEMO_USER.login, action: 'pr.merge', repo: 'acme/sdp-extensions', branch: 'feature-ticket-sync', detail: '#11 Ticket sync: retry failed syncs', at: daysAgo(13, 3) })
  log({ actor: DEMO_USER.login, action: 'commit.push', repo: 'acme/sdp-extensions', branch: 'feature-ticket-sync', detail: 'fix(ticket-sync): handle sync failures gracefully', at: daysAgo(15, 4) })
  log({ actor: DEMO_USER.login, action: 'commit.push', repo: 'demo-developer/extension-templates', branch: 'main', detail: 'docs: add template index', at: daysAgo(21, 2) })
  log({ actor: DEMO_USER.login, action: 'pr.open', repo: 'acme/sdp-extensions', branch: 'feature-asset-tracker-export', detail: '#14 Asset tracker: CSV export', at: daysAgo(2, 1) })
  log({ actor: DEMO_USER.login, action: 'commit.push', repo: 'acme/sdp-extensions', branch: 'feature-asset-tracker-export', detail: 'docs(asset-tracker): document CSV export', at: daysAgo(2, 2) })
  log({ actor: DEMO_USER.login, action: 'commit.push', repo: 'acme/sdp-extensions', branch: 'feature-asset-tracker-export', detail: 'feat(asset-tracker): add CSV export to history panel', at: daysAgo(3, 4) })
  log({ actor: DEMO_USER.login, action: 'branch.create', repo: 'acme/sdp-extensions', branch: 'feature-asset-tracker-export', detail: 'Created branch feature-asset-tracker-export', at: daysAgo(3, 5) })
}

seed()

function getRepoOrThrow(owner: string, name: string): MockRepo {
  const r = repos.get(key(owner, name))
  if (!r) throw new ProviderError(404, 'Not found, or you do not have access to it.', 'NOT_FOUND')
  return r
}

function branchHead(r: MockRepo, branch: string): string {
  const sha = r.branches.get(branch)
  if (!sha) throw new ProviderError(404, `Branch "${branch}" was not found.`, 'BRANCH_NOT_FOUND')
  return sha
}

function toSummary(c: MockCommit): CommitSummary {
  return {
    sha: c.sha,
    message: c.message,
    authorName: c.author,
    authorLogin: c.author.includes(' ') ? null : c.author,
    authorAvatar: c.author === DEMO_USER.login ? DEMO_USER.avatarUrl : null,
    date: c.date,
    htmlUrl: '#',
  }
}

function ancestors(r: MockRepo, sha: string): string[] {
  const out: string[] = []
  for (let cur: string | undefined = sha; cur; cur = r.commits.get(cur)?.parents[0]) out.push(cur)
  return out
}

function countLines(buf: Buffer | undefined): number {
  if (!buf || buf.includes(0)) return 0
  const s = buf.toString('utf8')
  return s ? s.split('\n').length - (s.endsWith('\n') ? 1 : 0) : 0
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Number of paths that differ between the tips of two branches. */
function changedFileCount(r: MockRepo, base: string, head: string): number {
  const a = r.commits.get(branchHead(r, base))!.files
  const b = r.commits.get(branchHead(r, head))!.files
  let n = 0
  for (const [p, s] of b) if (a.get(p) !== s) n++
  for (const p of a.keys()) if (!b.has(p)) n++
  return n
}

export class MockProvider implements GitProvider {
  async getUser(): Promise<User> {
    return DEMO_USER
  }

  async listRepos(query: string): Promise<Repo[]> {
    await sleep(150)
    const q = query.trim().toLowerCase()
    return [...repos.values()]
      .map((r) => r.meta)
      .filter((m) => !q || m.fullName.toLowerCase().includes(q) || m.description?.toLowerCase().includes(q))
  }

  async getRepo(owner: string, repo: string): Promise<Repo> {
    return getRepoOrThrow(owner, repo).meta
  }

  async listBranches(owner: string, repo: string): Promise<Branch[]> {
    const r = getRepoOrThrow(owner, repo)
    return [...r.branches.entries()].map(([name, sha]) => ({ name, sha, protected: r.protectedBranches.has(name) }))
  }

  async getBranch(owner: string, repo: string, branch: string): Promise<Branch | null> {
    const r = getRepoOrThrow(owner, repo)
    const sha = r.branches.get(branch)
    return sha ? { name: branch, sha, protected: r.protectedBranches.has(branch) } : null
  }

  async createBranch(owner: string, repo: string, name: string, base: string): Promise<Branch> {
    await sleep(300)
    const r = getRepoOrThrow(owner, repo)
    const sha = branchHead(r, base)
    if (r.branches.has(name)) throw new ProviderError(409, `Branch "${name}" already exists.`, 'BRANCH_EXISTS')
    r.branches.set(name, sha)
    log({ actor: DEMO_USER.login, action: 'branch.create', repo: r.meta.fullName, branch: name, detail: `Created branch ${name} from ${base}` })
    return { name, sha, protected: false }
  }

  async getTree(owner: string, repo: string, branch: string): Promise<RepoTree> {
    const r = getRepoOrThrow(owner, repo)
    const sha = branchHead(r, branch)
    const files = r.commits.get(sha)!.files
    const dirs = new Set<string>()
    const entries: TreeEntry[] = []
    for (const [path, blobSha] of files) {
      const parts = path.split('/')
      for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'))
      entries.push({ path, type: 'blob', sha: blobSha, size: blobs.get(blobSha)?.length ?? 0 })
    }
    for (const d of dirs) entries.push({ path: d, type: 'tree', sha: createHash('sha1').update(d).digest('hex') })
    return { sha, truncated: false, entries }
  }

  async getBlob(_owner: string, _repo: string, sha: string): Promise<FileContent> {
    const buf = blobs.get(sha)
    if (!buf) throw new ProviderError(404, 'File content not found.', 'NOT_FOUND')
    return { path: '', sha, size: buf.length, encoding: 'base64', content: buf.toString('base64') }
  }

  async commitChanges(
    owner: string,
    repo: string,
    branch: string,
    message: string,
    changes: FileChange[],
    expectedHeadSha?: string,
  ): Promise<CommitResult> {
    await sleep(600)
    const r = getRepoOrThrow(owner, repo)
    const head = branchHead(r, branch)
    if (expectedHeadSha && expectedHeadSha !== head) {
      throw new ProviderError(409, `"${branch}" has new commits since you loaded it. Refresh and commit again.`, 'HEAD_MOVED')
    }
    const before = r.commits.get(head)!.files
    let additions = 0
    let deletions = 0
    let changed = 0
    const sha = addCommit(r, head, message, DEMO_USER.login, new Date().toISOString(), (files) => {
      for (const c of changes) {
        const prev = files.get(c.path)
        if (c.action === 'delete') {
          if (prev) {
            deletions += countLines(blobs.get(prev))
            files.delete(c.path)
            changed++
          }
        } else {
          const blobSha = putBlob(c.content!)
          if (prev === blobSha) continue
          additions += countLines(c.content)
          deletions += countLines(prev ? blobs.get(prev) : undefined)
          files.set(c.path, blobSha)
          changed++
        }
      }
    })
    const after = r.commits.get(sha)!.files
    if (changed === 0 || (before.size === after.size && [...after].every(([p, s]) => before.get(p) === s))) {
      r.commits.delete(sha)
      throw new ProviderError(400, 'Nothing to commit — the files are identical to the branch.', 'NO_CHANGES')
    }
    r.branches.set(branch, sha)
    r.meta.updatedAt = new Date().toISOString()
    log({ actor: DEMO_USER.login, action: 'commit.push', repo: r.meta.fullName, branch, detail: `${message.split('\n')[0]} (${changed} file${changed === 1 ? '' : 's'})` })
    return { sha, htmlUrl: '#', branch, filesChanged: changed, additions, deletions }
  }

  async listCommits(owner: string, repo: string, branch: string): Promise<CommitSummary[]> {
    const r = getRepoOrThrow(owner, repo)
    return ancestors(r, branchHead(r, branch))
      .slice(0, 30)
      .map((s) => toSummary(r.commits.get(s)!))
  }

  async compare(owner: string, repo: string, base: string, head: string): Promise<Comparison> {
    const r = getRepoOrThrow(owner, repo)
    const baseAnc = ancestors(r, branchHead(r, base))
    const headAnc = ancestors(r, branchHead(r, head))
    const baseSet = new Set(baseAnc)
    const headSet = new Set(headAnc)
    const ahead = headAnc.filter((s) => !baseSet.has(s))
    const behind = baseAnc.filter((s) => !headSet.has(s))
    const a = r.commits.get(branchHead(r, base))!.files
    const b = r.commits.get(branchHead(r, head))!.files
    const files = [...new Set([...a.keys(), ...b.keys()])].filter((p) => a.get(p) !== b.get(p))
    return {
      aheadBy: ahead.length,
      behindBy: behind.length,
      commits: ahead.map((s) => toSummary(r.commits.get(s)!)),
      files,
      htmlUrl: '#',
    }
  }

  async findPullForBranch(owner: string, repo: string, head: string): Promise<PullRequest | null> {
    const r = getRepoOrThrow(owner, repo)
    const pr = r.pulls.find((p) => p.head === head && p.state === 'open') ?? r.pulls.find((p) => p.head === head)
    if (!pr) return null
    const cmp = await this.compare(owner, repo, pr.base, pr.head)
    return { ...pr, commits: cmp.aheadBy, changedFiles: changedFileCount(r, pr.base, pr.head) }
  }

  async createPull(owner: string, repo: string, input: CreatePullInput): Promise<PullRequest> {
    await sleep(400)
    const r = getRepoOrThrow(owner, repo)
    branchHead(r, input.base)
    branchHead(r, input.head)
    if (r.pulls.some((p) => p.head === input.head && p.state === 'open')) {
      throw new ProviderError(409, 'A pull request for this branch already exists.', 'PR_EXISTS')
    }
    const cmp = await this.compare(owner, repo, input.base, input.head)
    if (cmp.aheadBy === 0) {
      throw new ProviderError(422, 'There are no commits between the branches yet. Commit some changes first.', 'NO_COMMITS')
    }
    const now = new Date().toISOString()
    const pr: PullRequest = {
      number: 15 + r.pulls.length,
      title: input.title,
      body: input.body,
      state: 'open',
      merged: false,
      draft: input.draft,
      htmlUrl: '#',
      head: input.head,
      base: input.base,
      createdAt: now,
      updatedAt: now,
      author: DEMO_USER.login,
      mergeable: true,
      reviews: [],
      requestedReviewers: [],
      comments: 0,
      commits: cmp.aheadBy,
      changedFiles: changedFileCount(r, input.base, input.head),
    }
    r.pulls.push(pr)
    log({ actor: DEMO_USER.login, action: 'pr.open', repo: r.meta.fullName, branch: input.head, detail: `#${pr.number} ${pr.title}` })
    return pr
  }

  async getCommit(owner: string, repo: string, sha: string): Promise<CommitSummary> {
    const c = getRepoOrThrow(owner, repo).commits.get(sha)
    if (!c) throw new ProviderError(404, 'Commit not found.', 'NOT_FOUND')
    return toSummary(c)
  }

  async listPulls(owner: string, repo: string): Promise<PullSummary[]> {
    return getRepoOrThrow(owner, repo)
      .pulls.map((p) => ({
        number: p.number,
        title: p.title,
        state: p.state,
        merged: p.merged,
        draft: p.draft,
        head: p.head,
        base: p.base,
        author: p.author,
        updatedAt: p.updatedAt,
        htmlUrl: p.htmlUrl,
      }))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  async listPeople(owner: string, repo: string): Promise<Person[]> {
    await sleep(120)
    return getRepoOrThrow(owner, repo).people
  }

  async requestReviewers(owner: string, repo: string, number: number, logins: string[]): Promise<PullRequest> {
    const r = getRepoOrThrow(owner, repo)
    const pr = r.pulls.find((p) => p.number === number)
    if (!pr) throw new ProviderError(404, 'Pull request not found.', 'NOT_FOUND')
    const known = new Set(r.people.map((p) => p.login))
    const bad = logins.find((l) => !known.has(l) || l === pr.author)
    if (bad) {
      throw new ProviderError(
        422,
        'GitHub could not add those reviewers. Reviewers must be collaborators, and you cannot review your own pull request.',
        'REVIEWERS',
      )
    }
    pr.requestedReviewers = [...new Set([...pr.requestedReviewers, ...logins])]
    pr.updatedAt = new Date().toISOString()
    log({ actor: DEMO_USER.login, action: 'pr.reviewers', repo: r.meta.fullName, branch: pr.head, detail: `Asked ${logins.join(', ')} to review #${number}` })
    return (await this.findPullForBranch(owner, repo, pr.head))!
  }

  async listActivity(login: string): Promise<ActivityEntry[]> {
    return events.filter((e) => e.actor === login).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 300)
  }

  async contributionCalendar(login: string): Promise<ContributionDay[] | null> {
    // A believable, repeatable year: busier on weekdays, with quiet spells
    let seed = [...login].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
    const rand = () => {
      seed = (seed + 0x6d2b79f5) >>> 0
      let t = seed
      t = Math.imul(t ^ (t >>> 15), t | 1)
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    const own = new Map<string, number>()
    for (const e of events) if (e.actor === login) own.set(e.at.slice(0, 10), (own.get(e.at.slice(0, 10)) ?? 0) + 1)
    const days: ContributionDay[] = []
    const today = new Date()
    for (let i = 364; i >= 0; i--) {
      const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i))
      const date = d.toISOString().slice(0, 10)
      const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6
      const quiet = Math.floor(i / 23) % 5 === 3
      const r = rand()
      const base = quiet || r < (weekend ? 0.8 : 0.3) ? 0 : Math.floor(rand() ** 2 * 9) + 1
      days.push({ date, count: base + (own.get(date) ?? 0) })
    }
    return days
  }
}
