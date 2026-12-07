import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileDiff,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  GitPullRequestDraft,
  MessageSquare,
  RefreshCw,
  Send,
  Upload,
  UserPlus,
  XCircle,
} from 'lucide-react'
import type { PullRequest, ReviewState } from '@shared/types'
import { Select } from '@/components/Select'
import { Avatar, BranchPill, Button, Callout, EmptyState, Modal, Skeleton, Term } from '@/components/ui'
import { useToast } from '@/components/Toaster'
import { api } from '@/lib/api'
import { GLOSSARY } from '@/lib/glossary'
import { qk, useBranches, useHistory, useMe, usePull, type FeatureCtx } from '@/lib/queries'
import { cn, timeAgo } from '@/lib/utils'
import { ReviewerPicker } from './ReviewerPicker'

const pullKey = (f: FeatureCtx) => [...qk.feature(f.owner, f.repo, f.branch), 'pull']

function AddReviewers({ feature, pr }: { feature: FeatureCtx; pr: PullRequest }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const add = useMutation({
    mutationFn: () => api<{ pull: PullRequest }>(`${feature.api}/pull/reviewers`, { method: 'POST', body: { reviewers: picked } }),
    onSuccess: ({ pull }) => {
      qc.setQueryData(pullKey(feature), pull)
      qc.invalidateQueries({ queryKey: qk.activity })
      toast({ kind: 'success', title: 'Reviewers asked', description: picked.join(', ') })
      setOpen(false)
      setPicked([])
    },
    onError: (e) => toast({ kind: 'error', title: 'Could not add reviewers', description: (e as Error).message }),
  })
  return (
    <>
      <Button size="sm" icon={<UserPlus className="h-3.5 w-3.5" />} onClick={() => setOpen(true)}>
        Add reviewers
      </Button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Who should review this?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={picked.length === 0} loading={add.isPending} onClick={() => add.mutate()}>
              Ask {picked.length || ''} to review
            </Button>
          </>
        }
      >
        <ReviewerPicker
          owner={feature.owner}
          repo={feature.repo}
          value={picked}
          onChange={setPicked}
          exclude={[pr.author]}
          alreadyRequested={[...pr.requestedReviewers, ...pr.reviews.map((r) => r.user)]}
        />
      </Modal>
    </>
  )
}

function prState(pr: PullRequest) {
  if (pr.merged) return { label: 'Merged', icon: GitMerge, cls: 'bg-[#8250df] text-white' }
  if (pr.state === 'closed') return { label: 'Closed', icon: GitPullRequestClosed, cls: 'bg-deleted text-white' }
  if (pr.draft) return { label: 'Draft', icon: GitPullRequestDraft, cls: 'bg-subtle text-white' }
  return { label: 'Open', icon: GitPullRequest, cls: 'bg-added text-white' }
}

const reviewMeta: Record<ReviewState, { label: string; icon: typeof CheckCircle2; cls: string }> = {
  APPROVED: { label: 'Approved', icon: CheckCircle2, cls: 'text-added' },
  CHANGES_REQUESTED: { label: 'Changes requested', icon: XCircle, cls: 'text-deleted' },
  COMMENTED: { label: 'Commented', icon: MessageSquare, cls: 'text-muted' },
  PENDING: { label: 'Pending', icon: Clock, cls: 'text-warn' },
  DISMISSED: { label: 'Dismissed', icon: XCircle, cls: 'text-subtle' },
}

function PullCard({ feature, pr, onGoToFiles, onRefresh, refreshing }: { feature: FeatureCtx; pr: PullRequest; onGoToFiles: () => void; onRefresh: () => void; refreshing: boolean }) {
  const s = prState(pr)
  const changesRequested = pr.reviews.some((r) => r.state === 'CHANGES_REQUESTED')
  const approved = pr.reviews.length > 0 && pr.reviews.every((r) => r.state === 'APPROVED' || r.state === 'COMMENTED') && pr.reviews.some((r) => r.state === 'APPROVED')
  const external = pr.htmlUrl !== '#'

  return (
    <div className="space-y-4">
      <div className="card p-5">
        <div className="flex flex-wrap items-start gap-3">
          <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', s.cls)}>
            <s.icon className="h-3.5 w-3.5" /> {s.label}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold leading-snug">
              {pr.title} <span className="font-normal text-subtle">#{pr.number}</span>
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted">
              {pr.author} wants to merge into <BranchPill name={pr.base} /> from <BranchPill name={pr.head} tone="accent" /> ·
              opened {timeAgo(pr.createdAt)}
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" icon={<RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />} onClick={onRefresh}>
              Refresh
            </Button>
            {external && (
              <a href={pr.htmlUrl} target="_blank" rel="noreferrer">
                <Button size="sm" icon={<ExternalLink className="h-3.5 w-3.5" />}>
                  Open on GitHub
                </Button>
              </a>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-3 border-t border-border pt-4 text-center">
          {[
            { icon: GitCommitHorizontal, n: pr.commits, l: 'commits' },
            { icon: FileDiff, n: pr.changedFiles, l: 'files changed' },
            { icon: MessageSquare, n: pr.comments, l: 'comments' },
          ].map(({ icon: Icon, n, l }) => (
            <div key={l}>
              <p className="flex items-center justify-center gap-1.5 text-lg font-semibold tabular-nums">
                <Icon className="h-4 w-4 text-subtle" />
                {n}
              </p>
              <p className="text-xs text-muted">{l}</p>
            </div>
          ))}
        </div>
      </div>

      {pr.state === 'open' && changesRequested && (
        <Callout tone="deleted" icon={<AlertTriangle />} title="A reviewer requested changes">
          Fix them on this same feature: upload the corrected files and save. The review updates automatically. No new branch needed.
          <div className="mt-2.5">
            <Button size="sm" variant="primary" icon={<Upload className="h-3.5 w-3.5" />} onClick={onGoToFiles}>
              Upload fixes
            </Button>
          </div>
        </Callout>
      )}
      {pr.state === 'open' && approved && !changesRequested && (
        <Callout tone="added" icon={<CheckCircle2 />} title="Approved">
          Ready to be merged in your team&apos;s release process.
        </Callout>
      )}
      {pr.state === 'open' && pr.mergeable === false && (
        <Callout tone="warn" icon={<AlertTriangle />} title="Merge conflicts">
          This branch conflicts with {pr.base}. Ask a reviewer or resolve on GitHub.
        </Callout>
      )}
      {pr.merged && (
        <Callout tone="added" icon={<GitMerge />} title="Merged">
          This feature is now in {pr.base}. Start a new feature for your next piece of work.
        </Callout>
      )}

      <div className="card">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
          <h3 className="text-sm font-semibold">Reviewers</h3>
          {pr.state === 'open' && <AddReviewers feature={feature} pr={pr} />}
        </div>
        {pr.reviews.length === 0 && pr.requestedReviewers.length === 0 ? (
          <p className="px-5 py-6 text-center text-sm text-muted">Nobody has been asked yet. Use “Add reviewers” to pick teammates.</p>
        ) : (
          <ul className="divide-y divide-border">
            {pr.reviews.map((r) => {
              const m = reviewMeta[r.state]
              return (
                <li key={r.user} className="flex items-center gap-3 px-5 py-3">
                  <Avatar src={r.avatarUrl} name={r.user} size={26} />
                  <span className="flex-1 text-sm font-medium">{r.user}</span>
                  <span className={cn('flex items-center gap-1.5 text-xs font-medium', m.cls)}>
                    <m.icon className="h-4 w-4" /> {m.label}
                  </span>
                  <span className="hidden w-24 text-right text-xs text-subtle sm:block">{timeAgo(r.submittedAt)}</span>
                </li>
              )
            })}
            {pr.requestedReviewers
              .filter((u) => !pr.reviews.some((r) => r.user === u))
              .map((u) => (
                <li key={u} className="flex items-center gap-3 px-5 py-3">
                  <Avatar name={u} size={26} />
                  <span className="flex-1 text-sm font-medium">{u}</span>
                  <span className="flex items-center gap-1.5 text-xs text-warn">
                    <Clock className="h-4 w-4" /> Awaiting review
                  </span>
                </li>
              ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function CreatePullForm({ feature: workspace, onBack }: { feature: FeatureCtx; onBack?: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const me = useMe()
  const history = useHistory(workspace)
  const branches = useBranches(workspace.owner, workspace.repo)
  const [title, setTitle] = useState(workspace.featureName)
  const [base, setBase] = useState(workspace.baseBranch)
  const [draft, setDraft] = useState(false)
  const [reviewers, setReviewers] = useState<string[]>([])
  const [showBody, setShowBody] = useState(false)
  const commits = history.data?.comparison?.commits ?? []
  const defaultBody = useMemo(
    () =>
      `## Summary\n\n${workspace.featureName}\n\n## Changes\n\n${commits.map((c) => `- ${c.message.split('\n')[0]}`).join('\n') || '- '}\n\n## Testing\n\n- [ ] Tested in the extension project\n`,
    [commits, workspace.featureName],
  )
  const [body, setBody] = useState('')
  const [bodyTouched, setBodyTouched] = useState(false)
  useEffect(() => {
    if (!bodyTouched) setBody(defaultBody)
  }, [defaultBody, bodyTouched])

  const create = useMutation({
    mutationFn: () =>
      api<{ pull: PullRequest; reviewerError: string | null }>(`${workspace.api}/pull`, {
        method: 'POST',
        body: { title, body, base, draft, reviewers },
      }),
    onSuccess: ({ pull, reviewerError }) => {
      qc.setQueryData(pullKey(workspace), pull)
      qc.invalidateQueries({ queryKey: qk.activity })
      qc.invalidateQueries({ queryKey: qk.features(workspace.owner, workspace.repo) })
      toast({
        kind: 'success',
        title: `Sent for review (#${pull.number})`,
        description: pull.requestedReviewers.length ? `Asked ${pull.requestedReviewers.join(', ')}` : `${pull.head} → ${pull.base}`,
      })
      if (reviewerError) toast({ kind: 'error', title: 'Some reviewers could not be added', description: reviewerError })
    },
    onError: (e) => toast({ kind: 'error', title: 'Could not send for review', description: (e as Error).message }),
  })

  const ahead = history.data?.comparison?.aheadBy ?? 0
  const noCommits = !history.isLoading && ahead === 0

  return (
    <div className="card overflow-hidden">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-lg font-semibold">Ask for review</h2>
        <p className="mt-0.5 text-sm text-muted">
          This opens a <Term tip={GLOSSARY.review}>pull request</Term>: your teammates check the changes, and once they
          approve, your feature is merged into <code className="mono">{base}</code>. This app never merges by itself.
        </p>
      </div>
      <div className="space-y-4 px-5 py-5">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Merge</span>
          <BranchPill name={workspace.branch} tone="accent" />
          <span className="text-muted">into</span>
          <div className="w-60">
            <Select
              size="sm"
              value={base}
              onChange={setBase}
              aria-label="Target branch"
              options={(branches.data?.branches ?? [{ name: workspace.baseBranch }])
                .filter((b) => b.name !== workspace.branch)
                .map((b) => ({ value: b.name, label: b.name, hint: b.name === workspace.baseBranch ? 'your team’s' : undefined }))}
            />
          </div>
          {!history.isLoading && (
            <span className="text-xs text-muted">
              · {ahead} commit{ahead === 1 ? '' : 's'}
            </span>
          )}
        </div>
        {base !== workspace.baseBranch && (
          <Callout tone="warn" icon={<AlertTriangle />}>
            Your team&apos;s process targets <code className="mono">{workspace.baseBranch}</code>.
          </Callout>
        )}
        {noCommits && (
          <Callout tone="warn" icon={<AlertTriangle />} title="Nothing to review yet">
            Upload files and save them to GitHub first. A review needs at least one save.
          </Callout>
        )}
        <div>
          <label className="label" htmlFor="pr-title">
            Title
          </label>
          <input id="pr-title" className="input h-10" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={256} />
        </div>
        <div>
          <p className="label">Reviewers</p>
          <ReviewerPicker
            owner={workspace.owner}
            repo={workspace.repo}
            value={reviewers}
            onChange={setReviewers}
            exclude={me.data ? [me.data.user.login] : []}
          />
        </div>
        <div>
          <button className="label flex items-center gap-1 hover:text-fg" onClick={() => setShowBody((v) => !v)}>
            Description {showBody ? '▾' : '▸ (filled in for you, click to edit)'}
          </button>
          {showBody && <textarea
            id="pr-body"
            className="input mono min-h-[200px] resize-y py-2 text-[12.5px]"
            value={body}
            onChange={(e) => {
              setBody(e.target.value)
              setBodyTouched(true)
            }}
          />}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} className="accent-[rgb(var(--accent))]" />
            Draft (not ready for review yet)
          </label>
          <div className="flex items-center gap-2">
          {onBack && (
            <Button variant="secondary" size="lg" icon={<ArrowLeft className="h-4 w-4" />} onClick={onBack}>
              Back
            </Button>
          )}
          <Button
            variant="success"
            size="lg"
            icon={<Send className="h-[18px] w-[18px]" />}
            loading={create.isPending}
            disabled={noCommits || title.trim().length < 3}
            onClick={() => create.mutate()}
          >
            {draft ? 'Save as draft' : reviewers.length ? `Send to ${reviewers.length} reviewer${reviewers.length > 1 ? 's' : ''}` : 'Send for review'}
          </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export function PullRequestView({ feature, onGoToFiles, onBack }: { feature: FeatureCtx; onGoToFiles: () => void; onBack?: () => void }) {
  const pull = usePull(feature)

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
        {pull.isLoading ? (
          <Skeleton className="h-72" />
        ) : pull.isError ? (
          <div className="card">
            <EmptyState title="Could not load the review status" description={(pull.error as Error).message} />
          </div>
        ) : pull.data && (pull.data.state === 'open' || pull.data.merged) ? (
          <PullCard feature={feature} pr={pull.data} onGoToFiles={onGoToFiles} onRefresh={() => pull.refetch()} refreshing={pull.isFetching} />
        ) : (
          <>
            {pull.data && (
              <Callout className="mb-4" icon={<GitPullRequestClosed />} title={`The previous review (#${pull.data.number}) was closed`}>
                You can send it for review again below.
              </Callout>
            )}
            <CreatePullForm feature={feature} onBack={onBack} />
          </>
        )}
      </div>
    </div>
  )
}
