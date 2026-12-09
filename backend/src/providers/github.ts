import type {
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
  ReviewState,
  User,
} from '@shared/types'
import { type CreatePullInput, type FileChange, type GitProvider, ProviderError } from './types.js'

const API = 'https://api.github.com'
const USER_AGENT = 'git-extension-workflow-manager'

/** Encode a ref for use in a URL path while keeping "/" separators. */
const encRef = (ref: string) => ref.split('/').map(encodeURIComponent).join('/')


// Small per-token cache for the repository list (search is done server-side
// across the user's accessible repos, so we avoid refetching on every keypress).
const repoCache = new Map<string, { at: number; repos: Repo[] }>()
const REPO_CACHE_MS = 60_000

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any

function mapRepo(r: Json): Repo {
  return {
    id: String(r.id),
    owner: r.owner.login,
    name: r.name,
    fullName: r.full_name,
    private: Boolean(r.private),
    description: r.description ?? null,
    defaultBranch: r.default_branch,
    updatedAt: r.pushed_at ?? r.updated_at ?? null,
    htmlUrl: r.html_url,
    permissions: { push: Boolean(r.permissions?.push), admin: Boolean(r.permissions?.admin) },
  }
}

function mapCommit(c: Json): CommitSummary {
  return {
    sha: c.sha,
    message: c.commit?.message ?? '',
    authorName: c.commit?.author?.name ?? c.author?.login ?? 'unknown',
    authorLogin: c.author?.login ?? null,
    authorAvatar: c.author?.avatar_url ?? null,
    date: c.commit?.author?.date ?? c.commit?.committer?.date ?? '',
    htmlUrl: c.html_url,
  }
}

function mapPullSummary(p: Json): PullSummary {
  return {
    number: p.number,
    title: p.title,
    state: p.state,
    merged: Boolean(p.merged_at),
    draft: Boolean(p.draft),
    head: p.head?.ref,
    base: p.base?.ref,
    author: p.user?.login ?? 'unknown',
    updatedAt: p.updated_at,
    htmlUrl: p.html_url,
  }
}

/** Map a GitHub event to an activity entry; null for events we do not show. */
function mapEvent(e: Json): ActivityEntry | null {
  const repo: string = e.repo?.name ?? null
  const base = { id: String(e.id), actor: e.actor?.login ?? 'unknown', repo, at: e.created_at }
  const web = repo ? `https://github.com/${repo}` : null
  const p = e.payload ?? {}
  switch (e.type) {
    case 'CreateEvent':
    case 'DeleteEvent':
      if (p.ref_type !== 'branch') return null
      return {
        ...base,
        action: e.type === 'CreateEvent' ? 'branch.create' : 'branch.delete',
        branch: p.ref,
        detail: `${e.type === 'CreateEvent' ? 'Created' : 'Deleted'} branch ${p.ref}`,
        url: e.type === 'CreateEvent' && web ? `${web}/tree/${p.ref}` : null,
      }
    case 'PushEvent': {
      const branch = String(p.ref ?? '').replace(/^refs\/heads\//, '')
      const commits: Json[] = p.commits ?? []
      const last = commits[commits.length - 1]
      const n = p.size ?? p.distinct_size ?? commits.length
      return {
        ...base,
        action: 'commit.push',
        branch,
        detail: last?.message
          ? `${String(last.message).split('\n')[0]}${n > 1 ? ` (+${n - 1} more)` : ''}`
          : `Pushed to ${branch}`,
        url: web && p.head ? `${web}/commit/${p.head}` : null,
      }
    }
    case 'PullRequestEvent': {
      const pr = p.pull_request ?? {}
      const num = p.number ?? pr.number
      const title = pr.title ? ` ${pr.title}` : ''
      const action =
        p.action === 'opened' || p.action === 'reopened'
          ? 'pr.open'
          : p.action === 'closed'
            ? pr.merged || pr.merged_at
              ? 'pr.merge'
              : 'pr.close'
            : p.action === 'review_requested'
              ? 'pr.reviewers'
              : null
      if (!action) return null
      return {
        ...base,
        action,
        branch: pr.head?.ref ?? null,
        detail:
          action === 'pr.reviewers'
            ? `Asked ${p.requested_reviewer?.login ?? 'a reviewer'} to review #${num}`
            : `#${num}${title}`,
        url: web ? `${web}/pull/${num}` : null,
      }
    }
    case 'PullRequestReviewEvent': {
      const pr = p.pull_request ?? {}
      const state = String(p.review?.state ?? '').toLowerCase().replace('_', ' ')
      return {
        ...base,
        action: 'pr.review',
        branch: pr.head?.ref ?? null,
        detail: `Reviewed #${pr.number}${state ? ` — ${state}` : ''}`,
        url: p.review?.html_url ?? (web ? `${web}/pull/${pr.number}` : null),
      }
    }
    default:
      return null
  }
}

export class GitHubProvider implements GitProvider {
  constructor(private token: string) {}

  private async request<T = Json>(
    method: string,
    path: string,
    body?: unknown,
    opts: { allow404?: boolean } = {},
  ): Promise<T> {
    let res: Response
    try {
      res = await fetch(`${API}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': USER_AGENT,
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      })
    } catch {
      throw new ProviderError(502, 'Could not reach GitHub. Check your network connection and try again.')
    }

    if (res.status === 404 && opts.allow404) return null as T
    if (res.status === 204) return null as T

    const text = await res.text()
    const data = text ? safeJson(text) : null

    if (!res.ok) {
      throw this.toError(res, data)
    }
    return data as T
  }

  private toError(res: Response, data: Json): ProviderError {
    const ghMessage: string = data?.message ?? ''
    const firstError: string = data?.errors?.[0]?.message ?? ''
    switch (res.status) {
      case 401:
        return new ProviderError(401, 'Your GitHub session has expired. Please sign in again.', 'REAUTH')
      case 403:
        if (res.headers.get('x-ratelimit-remaining') === '0') {
          const reset = Number(res.headers.get('x-ratelimit-reset') ?? 0) * 1000
          const mins = Math.max(1, Math.ceil((reset - Date.now()) / 60000))
          return new ProviderError(429, `GitHub API rate limit reached. Try again in about ${mins} minute(s).`, 'RATE_LIMIT')
        }
        return new ProviderError(
          403,
          'GitHub denied this action. You may not have write access, or the branch is protected.',
          'FORBIDDEN',
        )
      case 404:
        return new ProviderError(404, 'Not found on GitHub, or you do not have access to it.', 'NOT_FOUND')
      case 409:
        return new ProviderError(409, 'GitHub reported a conflict. The repository may be empty or changed.', 'CONFLICT')
      case 422:
        return new ProviderError(422, firstError || ghMessage || 'GitHub rejected the request.', 'UNPROCESSABLE')
      default:
        return new ProviderError(502, `GitHub returned an unexpected error (${res.status}).`, 'UPSTREAM')
    }
  }

  async getUser(): Promise<User> {
    const u = await this.request('GET', '/user')
    return {
      id: `github:${u.id}`,
      login: u.login,
      name: u.name ?? null,
      avatarUrl: u.avatar_url,
      profileUrl: u.html_url,
    }
  }

  async listRepos(query: string): Promise<Repo[]> {
    const cached = repoCache.get(this.token)
    let repos: Repo[]
    if (cached && Date.now() - cached.at < REPO_CACHE_MS) {
      repos = cached.repos
    } else {
      repos = []
      for (let page = 1; page <= 5; page++) {
        const batch: Json[] = await this.request(
          'GET',
          `/user/repos?per_page=100&page=${page}&sort=pushed&affiliation=owner,collaborator,organization_member`,
        )
        repos.push(...batch.map(mapRepo))
        if (batch.length < 100) break
      }
      repoCache.set(this.token, { at: Date.now(), repos })
      if (repoCache.size > 500) repoCache.delete(repoCache.keys().next().value!)
    }
    const q = query.trim().toLowerCase()
    return q ? repos.filter((r) => r.fullName.toLowerCase().includes(q) || r.description?.toLowerCase().includes(q)) : repos
  }

  async getRepo(owner: string, repo: string): Promise<Repo> {
    return mapRepo(await this.request('GET', `/repos/${owner}/${repo}`))
  }

  async listBranches(owner: string, repo: string): Promise<Branch[]> {
    const branches: Branch[] = []
    for (let page = 1; page <= 10; page++) {
      const batch: Json[] = await this.request('GET', `/repos/${owner}/${repo}/branches?per_page=100&page=${page}`)
      branches.push(...batch.map((b) => ({ name: b.name, sha: b.commit.sha, protected: Boolean(b.protected) })))
      if (batch.length < 100) break
    }
    return branches
  }

  async getBranch(owner: string, repo: string, branch: string): Promise<Branch | null> {
    const b = await this.request('GET', `/repos/${owner}/${repo}/branches/${encRef(branch)}`, undefined, {
      allow404: true,
    })
    return b ? { name: b.name, sha: b.commit.sha, protected: Boolean(b.protected) } : null
  }

  private async headSha(owner: string, repo: string, branch: string): Promise<string> {
    const ref = await this.request('GET', `/repos/${owner}/${repo}/git/ref/heads/${encRef(branch)}`, undefined, {
      allow404: true,
    })
    if (!ref) throw new ProviderError(404, `Branch "${branch}" was not found.`, 'BRANCH_NOT_FOUND')
    return ref.object.sha
  }

  async createBranch(owner: string, repo: string, name: string, base: string): Promise<Branch> {
    const sha = await this.headSha(owner, repo, base)
    try {
      await this.request('POST', `/repos/${owner}/${repo}/git/refs`, { ref: `refs/heads/${name}`, sha })
    } catch (err) {
      if (err instanceof ProviderError && err.status === 422) {
        throw new ProviderError(409, `Branch "${name}" already exists.`, 'BRANCH_EXISTS')
      }
      throw err
    }
    return { name, sha, protected: false }
  }

  async getTree(owner: string, repo: string, branch: string): Promise<RepoTree> {
    const sha = await this.headSha(owner, repo, branch)
    const tree = await this.request('GET', `/repos/${owner}/${repo}/git/trees/${sha}?recursive=1`)
    return {
      sha,
      truncated: Boolean(tree.truncated),
      entries: (tree.tree as Json[])
        .filter((e) => e.type === 'blob' || e.type === 'tree')
        .map((e) => ({ path: e.path, type: e.type, sha: e.sha, size: e.size })),
    }
  }

  async getBlob(owner: string, repo: string, sha: string): Promise<FileContent> {
    const blob = await this.request('GET', `/repos/${owner}/${repo}/git/blobs/${sha}`)
    return {
      path: '',
      sha: blob.sha,
      size: blob.size,
      encoding: 'base64',
      content: String(blob.content ?? '').replace(/\n/g, ''),
    }
  }

  async commitChanges(
    owner: string,
    repo: string,
    branch: string,
    message: string,
    changes: FileChange[],
    expectedHeadSha?: string,
  ): Promise<CommitResult> {
    const base = `/repos/${owner}/${repo}`
    const headSha = await this.headSha(owner, repo, branch)
    if (expectedHeadSha && expectedHeadSha !== headSha) {
      throw new ProviderError(
        409,
        `"${branch}" has new commits since you loaded it. Refresh the workspace to pick them up, then commit again — your staged files are kept.`,
        'HEAD_MOVED',
      )
    }
    const headCommit = await this.request('GET', `${base}/git/commits/${headSha}`)
    const baseTreeSha: string = headCommit.tree.sha

    // 1. Upload blobs (bounded concurrency)
    const upserts = changes.filter((c) => c.action === 'upsert')
    const blobShas = new Map<string, string>()
    const queue = [...upserts]
    const worker = async () => {
      for (let c = queue.shift(); c; c = queue.shift()) {
        const blob = await this.request('POST', `${base}/git/blobs`, {
          content: c.content!.toString('base64'),
          encoding: 'base64',
        })
        blobShas.set(c.path, blob.sha)
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, upserts.length) }, worker))

    // 2. Create tree on top of the current branch tree
    const treeEntries = changes.map((c) =>
      c.action === 'upsert'
        ? { path: c.path, mode: '100644', type: 'blob', sha: blobShas.get(c.path) }
        : { path: c.path, mode: '100644', type: 'blob', sha: null },
    )
    const newTree = await this.request('POST', `${base}/git/trees`, { base_tree: baseTreeSha, tree: treeEntries })
    if (newTree.sha === baseTreeSha) {
      throw new ProviderError(400, 'Nothing to commit — the files are identical to the branch.', 'NO_CHANGES')
    }

    // 3. Create commit + move the branch ref (this is the "push")
    const commit = await this.request('POST', `${base}/git/commits`, {
      message,
      tree: newTree.sha,
      parents: [headSha],
    })
    try {
      await this.request('PATCH', `${base}/git/refs/heads/${encRef(branch)}`, { sha: commit.sha, force: false })
    } catch (err) {
      if (err instanceof ProviderError && err.status === 422) {
        throw new ProviderError(409, `"${branch}" changed while committing. Refresh and try again.`, 'HEAD_MOVED')
      }
      throw err
    }

    // 4. Stats (best effort)
    let additions = 0
    let deletions = 0
    let filesChanged = changes.length
    try {
      const full = await this.request('GET', `${base}/commits/${commit.sha}`)
      additions = full.stats?.additions ?? 0
      deletions = full.stats?.deletions ?? 0
      filesChanged = full.files?.length ?? filesChanged
    } catch {
      /* stats are optional */
    }

    return { sha: commit.sha, htmlUrl: commit.html_url, branch, filesChanged, additions, deletions }
  }

  async listCommits(owner: string, repo: string, branch: string): Promise<CommitSummary[]> {
    const list: Json[] = await this.request(
      'GET',
      `/repos/${owner}/${repo}/commits?sha=${encodeURIComponent(branch)}&per_page=30`,
    )
    return list.map(mapCommit)
  }

  async getCommit(owner: string, repo: string, sha: string): Promise<CommitSummary> {
    return mapCommit(await this.request('GET', `/repos/${owner}/${repo}/commits/${sha}`))
  }

  async compare(owner: string, repo: string, base: string, head: string): Promise<Comparison> {
    const c = await this.request('GET', `/repos/${owner}/${repo}/compare/${encRef(base)}...${encRef(head)}`)
    return {
      aheadBy: c.ahead_by,
      behindBy: c.behind_by,
      commits: (c.commits as Json[]).map(mapCommit).reverse(),
      files: ((c.files ?? []) as Json[]).map((f) => f.filename),
      htmlUrl: c.html_url,
    }
  }

  private async hydratePull(owner: string, repo: string, number: number): Promise<PullRequest> {
    const base = `/repos/${owner}/${repo}/pulls/${number}`
    const [pr, reviews] = await Promise.all([
      this.request('GET', base),
      this.request('GET', `${base}/reviews?per_page=100`) as Promise<Json[]>,
    ])
    // Keep only each reviewer's latest meaningful review
    const latest = new Map<string, Json>()
    for (const r of reviews) {
      if (r.state === 'COMMENTED' && latest.has(r.user?.login)) continue
      latest.set(r.user?.login, r)
    }
    return {
      number: pr.number,
      title: pr.title,
      body: pr.body,
      state: pr.state,
      merged: Boolean(pr.merged),
      draft: Boolean(pr.draft),
      htmlUrl: pr.html_url,
      head: pr.head.ref,
      base: pr.base.ref,
      createdAt: pr.created_at,
      updatedAt: pr.updated_at,
      author: pr.user?.login ?? 'unknown',
      mergeable: pr.mergeable ?? null,
      reviews: [...latest.values()].map((r) => ({
        user: r.user?.login ?? 'unknown',
        avatarUrl: r.user?.avatar_url ?? null,
        state: r.state as ReviewState,
        submittedAt: r.submitted_at ?? null,
      })),
      requestedReviewers: (pr.requested_reviewers ?? []).map((u: Json) => u.login),
      comments: (pr.comments ?? 0) + (pr.review_comments ?? 0),
      commits: pr.commits ?? 0,
      changedFiles: pr.changed_files ?? 0,
    }
  }

  async findPullForBranch(owner: string, repo: string, head: string): Promise<PullRequest | null> {
    const list: Json[] = await this.request(
      'GET',
      `/repos/${owner}/${repo}/pulls?state=all&per_page=10&head=${encodeURIComponent(`${owner}:${head}`)}`,
    )
    if (!list.length) return null
    // Prefer an open PR, otherwise the most recent one
    const pick = list.find((p) => p.state === 'open') ?? list[0]
    return this.hydratePull(owner, repo, pick.number)
  }

  async createPull(owner: string, repo: string, input: CreatePullInput): Promise<PullRequest> {
    let pr: Json
    try {
      pr = await this.request('POST', `/repos/${owner}/${repo}/pulls`, input)
    } catch (err) {
      if (err instanceof ProviderError && err.status === 422) {
        const msg = err.message.toLowerCase()
        if (msg.includes('already exists')) {
          throw new ProviderError(409, 'A pull request for this branch already exists.', 'PR_EXISTS')
        }
        if (msg.includes('no commits')) {
          throw new ProviderError(422, 'There are no commits between the branches yet. Commit some changes first.', 'NO_COMMITS')
        }
      }
      throw err
    }
    return this.hydratePull(owner, repo, pr.number)
  }

  async listPulls(owner: string, repo: string): Promise<PullSummary[]> {
    const list: Json[] = await this.request(
      'GET',
      `/repos/${owner}/${repo}/pulls?state=all&sort=updated&direction=desc&per_page=100`,
    )
    return list.map(mapPullSummary)
  }

  async listPeople(owner: string, repo: string): Promise<Person[]> {
    // Collaborators (needs push access, which committing requires anyway);
    // fall back to assignable users when the list is not visible to this user.
    let list: Json[]
    try {
      list = await this.request('GET', `/repos/${owner}/${repo}/collaborators?per_page=100&affiliation=all`)
    } catch (err) {
      if (!(err instanceof ProviderError) || ![403, 404].includes(err.status)) throw err
      list = await this.request('GET', `/repos/${owner}/${repo}/assignees?per_page=100`)
    }
    return list.map((u) => ({
      login: u.login,
      name: u.name ?? null,
      avatarUrl: u.avatar_url ?? null,
      role: u.role_name ?? null,
    }))
  }

  async requestReviewers(owner: string, repo: string, number: number, logins: string[]): Promise<PullRequest> {
    try {
      await this.request('POST', `/repos/${owner}/${repo}/pulls/${number}/requested_reviewers`, { reviewers: logins })
    } catch (err) {
      if (err instanceof ProviderError && err.status === 422) {
        throw new ProviderError(
          422,
          'GitHub could not add those reviewers. Reviewers must be collaborators, and you cannot review your own pull request.',
          'REVIEWERS',
        )
      }
      throw err
    }
    return this.hydratePull(owner, repo, number)
  }

  async listActivity(login: string): Promise<ActivityEntry[]> {
    const path = (page: number) => `/users/${encodeURIComponent(login)}/events?per_page=100&page=${page}`
    const first: Json[] = await this.request('GET', path(1))
    // GitHub keeps up to 300 events (90 days). Later pages are best effort.
    const rest: Json[][] =
      first.length === 100
        ? await Promise.all([2, 3].map((p) => this.request<Json[]>('GET', path(p)).catch(() => [] as Json[])))
        : []
    return [first, ...rest]
      .flat()
      .map(mapEvent)
      .filter((e): e is ActivityEntry => e !== null)
  }

  async contributionCalendar(): Promise<ContributionDay[] | null> {
    // The signed-in user's calendar, private contributions included, as on their GitHub profile
    const query =
      'query { viewer { contributionsCollection { contributionCalendar { weeks { contributionDays { date contributionCount } } } } } }'
    try {
      const data: Json = await this.request('POST', '/graphql', { query })
      const weeks: Json[] | undefined = data?.data?.viewer?.contributionsCollection?.contributionCalendar?.weeks
      if (!Array.isArray(weeks)) return null
      return weeks.flatMap((w) =>
        (w.contributionDays ?? []).map((d: Json) => ({ date: String(d.date), count: Number(d.contributionCount) || 0 })),
      )
    } catch {
      return null
    }
  }
}

function safeJson(text: string): Json {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

