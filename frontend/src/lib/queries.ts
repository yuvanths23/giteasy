import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  ActivityEntry,
  ContributionDay,
  AppConfig,
  Branch,
  BranchOverview,
  CommitSummary,
  Comparison,
  FeatureInfo,
  FeatureSummary,
  FileContent,
  Person,
  PullRequest,
  PullSummary,
  Repo,
  RepoTree,
  User,
} from '@shared/types'
import { api } from './api'

/**
 * Everything a feature page needs to address the API. There is no workspace
 * id: a feature is simply repository + branch.
 */
export interface FeatureCtx {
  owner: string
  repo: string
  branch: string
  baseBranch: string
  /** readable name, derived from the branch ("feature-ticket-sync" -> "ticket sync") */
  featureName: string
  /** /repos/:owner/:repo */
  repoApi: string
  /** /repos/:owner/:repo/features/:branch */
  api: string
}

export const repoApi = (owner: string, repo: string) => `/repos/${owner}/${repo}`
export const featureApi = (owner: string, repo: string, branch: string) =>
  `${repoApi(owner, repo)}/features/${encodeURIComponent(branch)}`

export const qk = {
  config: ['config'] as const,
  me: ['me'] as const,
  repos: (q: string) => ['repos', q] as const,
  branches: (owner: string, repo: string) => ['branches', owner, repo] as const,
  repoTree: (owner: string, repo: string, ref: string) => ['repo-tree', owner, repo, ref] as const,
  people: (owner: string, repo: string) => ['people', owner, repo] as const,
  features: (owner: string, repo: string) => ['features', owner, repo] as const,
  feature: (owner: string, repo: string, branch: string) => ['feature', owner, repo, branch] as const,
  activity: ['activity'] as const,
  branchOverview: (owner: string, repo: string) => ['branch-overview', owner, repo] as const,
  commits: (owner: string, repo: string, branch: string) => ['commits', owner, repo, branch] as const,
  pulls: (owner: string, repo: string) => ['pulls', owner, repo] as const,
}

export const useConfig = () =>
  useQuery({ queryKey: qk.config, queryFn: () => api<AppConfig>('/config'), staleTime: Infinity })

export const useMe = () =>
  useQuery({
    queryKey: qk.me,
    queryFn: () => api<{ user: User; provider: 'github' | 'demo' }>('/auth/me'),
    retry: false,
    staleTime: 5 * 60_000,
  })

export const useRepos = (q: string) =>
  useQuery({
    queryKey: qk.repos(q),
    queryFn: () => api<{ repos: Repo[] }>(`/repos?q=${encodeURIComponent(q)}`).then((r) => r.repos),
    placeholderData: (prev) => prev,
  })

export const useBranches = (owner?: string, repo?: string) =>
  useQuery({
    queryKey: qk.branches(owner ?? '', repo ?? ''),
    queryFn: () => api<{ repo: Repo; branches: Branch[] }>(`${repoApi(owner!, repo!)}/branches`),
    enabled: Boolean(owner && repo),
  })

/** Tree of any branch, e.g. the base branch before a feature branch exists. */
export const useRepoTree = (owner: string, repo: string, ref: string | undefined) =>
  useQuery({
    queryKey: qk.repoTree(owner, repo, ref ?? ''),
    queryFn: () => api<RepoTree>(`${repoApi(owner, repo)}/tree?ref=${encodeURIComponent(ref!)}`),
    enabled: Boolean(ref),
  })

export const usePeople = (owner: string, repo: string, enabled = true) =>
  useQuery({
    queryKey: qk.people(owner, repo),
    queryFn: () => api<{ people: Person[] }>(`${repoApi(owner, repo)}/people`).then((r) => r.people),
    staleTime: 5 * 60_000,
    enabled,
  })

export const useFeatures = (owner: string, repo: string) =>
  useQuery({
    queryKey: qk.features(owner, repo),
    queryFn: () => api<{ features: FeatureSummary[] }>(`${repoApi(owner, repo)}/features`).then((r) => r.features),
  })

export const useFeatureInfo = (owner: string, repo: string, branch: string, base?: string | null) =>
  useQuery({
    queryKey: [...qk.feature(owner, repo, branch), 'info'],
    queryFn: () =>
      api<FeatureInfo>(`${featureApi(owner, repo, branch)}${base ? `?base=${encodeURIComponent(base)}` : ''}`),
    retry: false,
  })

export const useTree = (f: Pick<FeatureCtx, 'owner' | 'repo' | 'branch' | 'api'>, enabled = true) =>
  useQuery({
    queryKey: [...qk.feature(f.owner, f.repo, f.branch), 'tree'],
    queryFn: () => api<RepoTree>(`${f.api}/tree`),
    enabled,
  })

export const fetchBlob = (repoApiPath: string, sha: string) => api<FileContent>(`${repoApiPath}/blob/${sha}`)

export const useHistory = (f: FeatureCtx) =>
  useQuery({
    queryKey: [...qk.feature(f.owner, f.repo, f.branch), 'history', f.baseBranch],
    queryFn: () =>
      api<{ comparison: Comparison | null; recent: CommitSummary[] }>(
        `${f.api}/history?base=${encodeURIComponent(f.baseBranch)}`,
      ),
    enabled: Boolean(f.baseBranch),
  })

export const usePull = (f: FeatureCtx) =>
  useQuery({
    queryKey: [...qk.feature(f.owner, f.repo, f.branch), 'pull'],
    queryFn: () => api<{ pull: PullRequest | null }>(`${f.api}/pull`).then((r) => r.pull),
    refetchInterval: 60_000,
  })

export const useActivity = () =>
  useQuery({
    queryKey: qk.activity,
    queryFn: () => api<{ activity: ActivityEntry[]; calendar: ContributionDay[] | null }>('/activity'),
  })

export function useLogout() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => api('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      qc.clear()
      window.location.assign('/login')
    },
  })
}

export const useBranchOverview = (owner: string, repo: string) =>
  useQuery({
    queryKey: qk.branchOverview(owner, repo),
    queryFn: () => api<{ repo: Repo; branches: BranchOverview[]; truncated: boolean }>(`${repoApi(owner, repo)}/branches/overview`),
    staleTime: 30_000,
  })

export const useCommits = (owner: string, repo: string, branch: string) =>
  useQuery({
    queryKey: qk.commits(owner, repo, branch),
    queryFn: () =>
      api<{ commits: CommitSummary[] }>(`${repoApi(owner, repo)}/commits?branch=${encodeURIComponent(branch)}`).then((r) => r.commits),
    enabled: Boolean(branch),
  })

export const usePulls = (owner: string, repo: string) =>
  useQuery({
    queryKey: qk.pulls(owner, repo),
    queryFn: () => api<{ pulls: PullSummary[] }>(`${repoApi(owner, repo)}/pulls`).then((r) => r.pulls),
    staleTime: 30_000,
  })
