import { CircleDot, GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft, type LucideIcon } from 'lucide-react'
import type { FeatureSummary, PullSummary } from '@shared/types'
import { cn } from './utils'

export type FeatureStage = 'progress' | 'review' | 'done'

export interface StatusInfo {
  stage: FeatureStage
  label: string
  icon: LucideIcon
  /** text colour */
  cls: string
  /** small dot colour */
  dot: string
}

/** Where a branch stands, worked out from its review (pull request). */
export function featureStatus(pull: PullSummary | null | undefined): StatusInfo {
  if (!pull) return { stage: 'progress', label: 'In progress', icon: CircleDot, cls: 'text-accent', dot: 'bg-accent' }
  if (pull.merged) return { stage: 'done', label: 'Merged', icon: GitMerge, cls: 'text-[#8250df]', dot: 'bg-[#8250df]' }
  if (pull.state === 'closed') return { stage: 'done', label: 'Closed', icon: GitPullRequestClosed, cls: 'text-deleted', dot: 'bg-deleted' }
  if (pull.draft) return { stage: 'review', label: 'Draft review', icon: GitPullRequestDraft, cls: 'text-muted', dot: 'bg-subtle' }
  return { stage: 'review', label: 'In review', icon: GitPullRequest, cls: 'text-added', dot: 'bg-added' }
}

export function StatusText({ pull, className }: { pull: PullSummary | null | undefined; className?: string }) {
  const s = featureStatus(pull)
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-medium', s.cls, className)}>
      <s.icon className="h-3.5 w-3.5" />
      {s.label}
      {pull && <span className="font-normal text-subtle">#{pull.number}</span>}
    </span>
  )
}

/** First line of a commit message. */
export const firstLine = (msg: string) => msg.split('\n')[0]

/** Newest work first */
export const byLatest = (a: FeatureSummary, b: FeatureSummary) =>
  (b.lastCommit?.date ?? '').localeCompare(a.lastCommit?.date ?? '')

export const BOARD_COLUMNS: { stage: FeatureStage; title: string; hint: string; bar: string }[] = [
  { stage: 'progress', title: 'In progress', hint: 'Being built', bar: 'bg-accent' },
  { stage: 'review', title: 'In review', hint: 'Waiting for a teammate', bar: 'bg-added' },
  { stage: 'done', title: 'Done', hint: 'Merged or closed', bar: 'bg-[#8250df]' },
]

