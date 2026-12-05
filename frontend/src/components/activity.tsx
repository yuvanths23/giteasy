import { Eye, GitBranchPlus, GitMerge, GitPullRequest, GitPullRequestClosed, Trash2, UploadCloud, UserPlus } from 'lucide-react'
import type { ActivityAction } from '@shared/types'
import { cn } from '@/lib/utils'

export const activityLabel: Record<ActivityAction, string> = {
  'branch.create': 'Started a feature branch',
  'branch.delete': 'Deleted a branch',
  'commit.push': 'Saved changes to GitHub',
  'pr.open': 'Asked for review',
  'pr.merge': 'Pull request merged',
  'pr.close': 'Pull request closed',
  'pr.review': 'Reviewed a pull request',
  'pr.reviewers': 'Added reviewers',
}

const icons: Record<ActivityAction, { icon: typeof GitMerge; cls: string }> = {
  'branch.create': { icon: GitBranchPlus, cls: 'text-accent bg-accent-soft' },
  'branch.delete': { icon: Trash2, cls: 'text-muted bg-surface-2' },
  'commit.push': { icon: UploadCloud, cls: 'text-added bg-added-soft' },
  'pr.open': { icon: GitPullRequest, cls: 'text-[#8250df] bg-[#8250df]/10' },
  'pr.merge': { icon: GitMerge, cls: 'text-[#8250df] bg-[#8250df]/10' },
  'pr.close': { icon: GitPullRequestClosed, cls: 'text-deleted bg-deleted-soft' },
  'pr.review': { icon: Eye, cls: 'text-modified bg-modified-soft' },
  'pr.reviewers': { icon: UserPlus, cls: 'text-accent bg-accent-soft' },
}

export function ActivityIcon({ action, className }: { action: ActivityAction; className?: string }) {
  const { icon: Icon, cls } = icons[action] ?? icons['commit.push']
  return (
    <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-xl', cls, className)}>
      <Icon className="h-4 w-4" />
    </span>
  )
}
