/** API types shared between backend and frontend. */

export interface User {
  id: string
  login: string
  name: string | null
  avatarUrl: string
  profileUrl: string
}

export interface AppConfig {
  provider: 'github' | 'demo'
  demoMode: boolean
  githubConfigured: boolean
  branchPrefix: string
  defaultBaseBranch: string
  protectedBranches: string[]
  limits: { maxFileBytes: number; maxCommitBytes: number; maxFilesPerCommit: number }
}

export interface Repo {
  id: string
  owner: string
  name: string
  fullName: string
  private: boolean
  description: string | null
  defaultBranch: string
  updatedAt: string | null
  htmlUrl: string
  permissions: { push: boolean; admin: boolean }
}

export interface Branch {
  name: string
  sha: string
  protected: boolean
}

export interface TreeEntry {
  path: string
  type: 'blob' | 'tree'
  sha: string
  size?: number
}

export interface RepoTree {
  sha: string
  entries: TreeEntry[]
  truncated: boolean
}

export interface FileContent {
  path: string
  sha: string
  size: number
  encoding: 'base64'
  content: string
}

export interface CommitSummary {
  sha: string
  message: string
  authorName: string
  authorLogin: string | null
  authorAvatar: string | null
  date: string
  htmlUrl: string
}

export interface Comparison {
  aheadBy: number
  behindBy: number
  commits: CommitSummary[]
  /** Paths that differ between base and head (used to work out the project). */
  files: string[]
  htmlUrl: string
}

export interface CommitResult {
  sha: string
  htmlUrl: string
  branch: string
  filesChanged: number
  additions: number
  deletions: number
}

export type ReviewState = 'APPROVED' | 'CHANGES_REQUESTED' | 'COMMENTED' | 'PENDING' | 'DISMISSED'

export interface PullRequest {
  number: number
  title: string
  body: string | null
  state: 'open' | 'closed'
  merged: boolean
  draft: boolean
  htmlUrl: string
  head: string
  base: string
  createdAt: string
  updatedAt: string
  author: string
  mergeable: boolean | null
  reviews: { user: string; avatarUrl: string | null; state: ReviewState; submittedAt: string | null }[]
  requestedReviewers: string[]
  comments: number
  commits: number
  changedFiles: number
}

/** Lightweight pull request info used in lists. */
export interface PullSummary {
  number: number
  title: string
  state: 'open' | 'closed'
  merged: boolean
  draft: boolean
  head: string
  base: string
  author: string
  updatedAt: string
  htmlUrl: string
}

/** Someone with access to a repository: candidates for pull request review. */
export interface Person {
  login: string
  name: string | null
  avatarUrl: string | null
  /** e.g. admin, maintain, write — when the provider reports it */
  role: string | null
}

/**
 * A feature branch as listed on a repository's home page. There is no
 * database: everything here is read live from the Git provider.
 */
export interface FeatureSummary {
  branch: string
  sha: string
  lastCommit: CommitSummary | null
  pull: PullSummary | null
  /** last commit or pull request is by the signed-in user */
  mine: boolean
}

/** Any branch with its latest save, for the branches & history page. */
export interface BranchOverview {
  name: string
  sha: string
  protected: boolean
  isDefault: boolean
  lastCommit: CommitSummary | null
  pull: PullSummary | null
}

/** Live state of one feature branch (the "workspace"). */
export interface FeatureInfo {
  repo: Repo
  branch: string
  branchExists: boolean
  headSha: string | null
  baseBranch: string
  /** where baseBranch came from: the request, the branch's pull request, or the team default */
  baseSource: 'request' | 'pull' | 'default'
}

// ---- Extension folder structure ------------------------------------------------

export interface StructureFolder {
  /** stable id, e.g. "widget" */
  id: string
  /** shown to the user, e.g. "Extension widget" */
  label: string
  /** folder inside the project, e.g. "widget" */
  path: string
  /** optional help text shown on the upload card */
  hint?: string
}

/**
 * Describes how extension projects are laid out in a repository. Stored in the
 * repository itself (.extflow.json) so the whole team shares it — no database.
 */
export interface ExtensionStructure {
  version: 1
  /** e.g. "SDP extension" */
  name: string
  /**
   * "projects": the repository holds many projects, each in projectsRoot/<project>/
   * "single":   the whole repository is one project; folders sit under projectsRoot
   */
  layout: 'projects' | 'single'
  /** folder that holds the projects ("" = repository root) */
  projectsRoot: string
  folders: StructureFolder[]
}

// ---- Activity (derived from the Git provider, not stored) ----------------------

export type ActivityAction =
  | 'branch.create'
  | 'branch.delete'
  | 'commit.push'
  | 'pr.open'
  | 'pr.merge'
  | 'pr.close'
  | 'pr.review'
  | 'pr.reviewers'

export interface ActivityEntry {
  id: string
  actor: string
  action: ActivityAction
  repo: string | null
  branch: string | null
  detail: string
  at: string
  url: string | null
}

/** One day of the contribution calendar (date is YYYY-MM-DD). */
export interface ContributionDay {
  date: string
  count: number
}

/** Item in the commit manifest sent alongside multipart file uploads. */
export interface CommitManifestItem {
  path: string
  action: 'upsert' | 'delete'
  /** multipart field name holding the file bytes (upsert only) */
  field?: string
}

export interface CommitRequestManifest {
  branch: string
  message: string
  expectedHeadSha?: string
  changes: CommitManifestItem[]
}

export interface ApiErrorBody {
  error: string
  code?: string
  details?: unknown
}
