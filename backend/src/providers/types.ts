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
  User,
} from '@shared/types'

export interface FileChange {
  path: string
  action: 'upsert' | 'delete'
  content?: Buffer
}

export interface CreatePullInput {
  title: string
  body: string
  head: string
  base: string
  draft: boolean
}

/**
 * Abstraction over a Git hosting provider. GitHub is the first implementation;
 * GitLab / Bitbucket can be added later by implementing this interface
 * (Release plan v2.5 — "Provider abstraction").
 */
export interface GitProvider {
  getUser(): Promise<User>
  listRepos(query: string): Promise<Repo[]>
  getRepo(owner: string, repo: string): Promise<Repo>
  listBranches(owner: string, repo: string): Promise<Branch[]>
  getBranch(owner: string, repo: string, branch: string): Promise<Branch | null>
  createBranch(owner: string, repo: string, name: string, base: string): Promise<Branch>
  /** Full recursive tree of a branch */
  getTree(owner: string, repo: string, branch: string): Promise<RepoTree>
  getBlob(owner: string, repo: string, sha: string): Promise<FileContent>
  commitChanges(
    owner: string,
    repo: string,
    branch: string,
    message: string,
    changes: FileChange[],
    expectedHeadSha?: string,
  ): Promise<CommitResult>
  listCommits(owner: string, repo: string, branch: string): Promise<CommitSummary[]>
  getCommit(owner: string, repo: string, sha: string): Promise<CommitSummary>
  compare(owner: string, repo: string, base: string, head: string): Promise<Comparison>
  findPullForBranch(owner: string, repo: string, head: string): Promise<PullRequest | null>
  createPull(owner: string, repo: string, input: CreatePullInput): Promise<PullRequest>
  /** Recently updated pull requests (open and closed) */
  listPulls(owner: string, repo: string): Promise<PullSummary[]>
  /** People who can review: repository collaborators */
  listPeople(owner: string, repo: string): Promise<Person[]>
  requestReviewers(owner: string, repo: string, number: number, logins: string[]): Promise<PullRequest>
  /** Recent Git activity of a user, read from the provider (nothing is stored by this app) */
  listActivity(login: string): Promise<ActivityEntry[]>
  /** Daily contribution counts for the last year, as on the user's profile; null when unavailable */
  contributionCalendar(login: string): Promise<ContributionDay[] | null>
}

export class ProviderError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message)
    this.name = 'ProviderError'
  }
}
