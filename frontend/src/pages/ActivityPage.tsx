import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  CalendarDays,
  ExternalLink,
  Flame,
  FolderGit2,
  GitBranchPlus,
  GitPullRequest,
  History,
  PieChart,
  Trophy,
  UploadCloud,
  X,
} from 'lucide-react'
import type { ActivityAction, ActivityEntry, ContributionDay } from '@shared/types'
import { ActivityIcon, activityLabel } from '@/components/activity'
import { Avatar, BranchPill, Callout, EmptyState, Skeleton } from '@/components/ui'
import { featureHref, repoHref } from '@/lib/links'
import { useActivity, useMe } from '@/lib/queries'
import { cn, timeAgo } from '@/lib/utils'

type Kind = 'saves' | 'features' | 'reviews'

const KIND_OF: Record<ActivityAction, Kind> = {
  'commit.push': 'saves',
  'branch.create': 'features',
  'branch.delete': 'features',
  'pr.open': 'reviews',
  'pr.merge': 'reviews',
  'pr.close': 'reviews',
  'pr.review': 'reviews',
  'pr.reviewers': 'reviews',
}

const KINDS: { kind: Kind; label: string; bar: string }[] = [
  { kind: 'saves', label: 'Saves', bar: 'bg-added' },
  { kind: 'features', label: 'Features', bar: 'bg-accent' },
  { kind: 'reviews', label: 'Reviews', bar: 'bg-[#8250df]' },
]

const LEVELS = ['bg-fg/[0.07]', 'bg-accent/25', 'bg-accent/50', 'bg-accent/75', 'bg-accent']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const PAGE = 25

/** Small screens show the most recent weeks first */
const scrollToEnd = (el: HTMLDivElement | null) => {
  if (el) el.scrollLeft = el.scrollWidth
}

/** Local calendar day as YYYY-MM-DD */
const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parseKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const fmtDay = (k: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) =>
  parseKey(k).toLocaleDateString(undefined, opts)
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

function dayHeading(k: string) {
  const today = dayKey(new Date())
  const yesterday = dayKey(new Date(Date.now() - 86400000))
  if (k === today) return 'Today'
  if (k === yesterday) return 'Yesterday'
  return fmtDay(k, { weekday: 'long', day: 'numeric', month: 'long' })
}

/**
 * One count per day for the last year. GitHub's calendar only counts saves once they reach
 * the main branch, so each day takes the larger of that and what the activity list shows.
 */
function buildYear(calendar: ContributionDay[] | null, activity: ActivityEntry[]) {
  const counts = new Map<string, number>()
  for (const d of calendar ?? []) counts.set(d.date, d.count)
  const fromFeed = new Map<string, number>()
  for (const a of activity) {
    const k = dayKey(new Date(a.at))
    fromFeed.set(k, (fromFeed.get(k) ?? 0) + 1)
  }
  for (const [k, n] of fromFeed) counts.set(k, Math.max(counts.get(k) ?? 0, n))

  // 53 columns of Sunday-to-Saturday weeks, ending with the current week
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const start = new Date(today)
  start.setDate(start.getDate() - start.getDay() - 52 * 7)
  const todayKey = dayKey(today)
  const weeks: { key: string; count: number; future: boolean }[][] = []
  for (let w = 0; w < 53; w++) {
    const col = []
    for (let d = 0; d < 7; d++) {
      const date = new Date(start)
      date.setDate(start.getDate() + w * 7 + d)
      const key = dayKey(date)
      col.push({ key, count: counts.get(key) ?? 0, future: key > todayKey })
    }
    weeks.push(col)
  }
  const days = weeks.flat().filter((d) => !d.future).slice(-365)
  const max = Math.max(0, ...days.map((d) => d.count))
  const level = (n: number) => (n === 0 || max === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil((n / max) * 4))))

  // Streaks: today doesn't break the current one until it's over
  let current = 0
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i].count > 0) current++
    else if (i === days.length - 1) continue
    else break
  }
  let longest = 0
  let run = 0
  for (const d of days) {
    run = d.count > 0 ? run + 1 : 0
    longest = Math.max(longest, run)
  }

  const byWeekday = [0, 0, 0, 0, 0, 0, 0]
  for (const d of days) byWeekday[parseKey(d.key).getDay()] += d.count
  // Recent totals for the summary strip
  const sum = (from: number) => days.slice(from).reduce((s, d) => s + d.count, 0)
  const weekStart = days.length - 1 - today.getDay()
  const monthStart = days.length - today.getDate()
  let bestWeek = 0
  for (const col of weeks) bestWeek = Math.max(bestWeek, col.reduce((s, d) => s + (d.future ? 0 : d.count), 0))
  const busiest = days.reduce<(typeof days)[number] | null>((b, d) => (d.count > (b?.count ?? 0) ? d : b), null)

  // Month labels sit over the first week that starts in that month
  const months: { col: number; label: string }[] = []
  weeks.forEach((col, i) => {
    const first = parseKey(col[0].key)
    const prev = i > 0 ? parseKey(weeks[i - 1][0].key) : null
    if (!prev || prev.getMonth() !== first.getMonth()) {
      if (i < 51) months.push({ col: i, label: first.toLocaleDateString(undefined, { month: 'short' }) })
    }
  })

  return {
    weeks,
    months,
    level,
    total: days.reduce((s, d) => s + d.count, 0),
    activeDays: days.filter((d) => d.count > 0).length,
    totalDays: days.length,
    current,
    longest,
    byWeekday,
    busiest,
    fromGitHub: !!calendar,
    thisWeek: sum(Math.max(0, weekStart)),
    thisMonth: sum(Math.max(0, monthStart)),
    bestWeek,
  }
}

export function ActivityPage() {
  const me = useMe()
  const query = useActivity()
  const [kind, setKind] = useState<Kind | null>(null)
  const [day, setDay] = useState<string | null>(null)
  const [hover, setHover] = useState<{ key: string; count: number } | null>(null)
  const [shown, setShown] = useState(PAGE)

  const activity = useMemo(() => query.data?.activity ?? [], [query.data])
  const year = useMemo(() => buildYear(query.data?.calendar ?? null, activity), [query.data, activity])
  const source = me.data?.provider === 'demo' ? 'the demo repositories' : 'GitHub'

  const counts = useMemo(() => {
    const c: Record<Kind, number> = { saves: 0, features: 0, reviews: 0 }
    for (const a of activity) c[KIND_OF[a.action]]++
    return c
  }, [activity])
  const started = activity.filter((a) => a.action === 'branch.create').length
  const merged = activity.filter((a) => a.action === 'pr.merge').length
  const since = activity.length ? activity[activity.length - 1].at : null

  const repos = useMemo(() => {
    const m = new Map<string, number>()
    for (const a of activity) if (a.repo) m.set(a.repo, (m.get(a.repo) ?? 0) + 1)
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
  }, [activity])

  const rows = useMemo(
    () => activity.filter((a) => (!kind || KIND_OF[a.action] === kind) && (!day || dayKey(new Date(a.at)) === day)),
    [activity, kind, day],
  )

  const pickDay = (k: string) => {
    setDay((d) => (d === k ? null : k))
    setShown(PAGE)
  }

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          {me.data && <Avatar src={me.data.user.avatarUrl} name={me.data.user.login} size={56} />}
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">My activity</h1>
            <p className="mt-1 text-[15px] text-muted">
              Your Git work, read live from {source}. This app doesn’t keep its own records.
            </p>
          </div>
        </div>
        {since && (
          <p className="flex items-center gap-1.5 text-[13px] text-subtle">
            <CalendarDays className="h-4 w-4" />
            Activity list since {new Date(since).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}
          </p>
        )}
      </div>

      {query.isLoading ? (
        <div className="mt-8 space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      ) : query.isError ? (
        <Callout tone="deleted" title="Could not load activity" className="mt-8">
          {(query.error as Error).message}
        </Callout>
      ) : (
        <>
          {/* Stat cards */}
          <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat icon={<UploadCloud />} tone="text-added bg-added-soft" label="Saves" value={counts.saves} note="Changes saved to GitHub" />
            <Stat
              icon={<GitBranchPlus />}
              tone="text-accent bg-accent-soft"
              label="Features started"
              value={started}
              note={merged ? `${plural(merged, 'review')} merged` : 'New feature branches'}
            />
            <Stat
              icon={<GitPullRequest />}
              tone="text-[#8250df] bg-[#8250df]/10"
              label="Review activity"
              value={counts.reviews}
              note="Asked for, given or merged"
            />
            <Stat
              icon={<Flame />}
              tone="text-warn bg-warn-soft"
              label="Current streak"
              value={year.current}
              unit={year.current === 1 ? 'day' : 'days'}
              note={`Longest: ${plural(year.longest, 'day')}`}
            />
          </div>

          {/* Calendar + highlights */}
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
            <section className="card flex flex-col p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[15px] font-semibold">
                  {plural(year.total, 'contribution')} <span className="font-normal text-muted">in the last year</span>
                </h2>
                <p className="min-h-[20px] text-[13px] text-muted" aria-live="polite">
                  {hover
                    ? `${plural(hover.count, 'contribution')} on ${fmtDay(hover.key)}`
                    : 'Click a day to see what you did'}
                </p>
              </div>

              <div className="mt-4 overflow-x-auto pb-1" ref={scrollToEnd}>
                <div className="min-w-[640px]">
                  <div className="grid grid-cols-[28px_minmax(0,1fr)] gap-x-2">
                    <div />
                    <div className="relative mb-1.5 h-4 text-[11px] text-subtle">
                      {year.months.map((m) => (
                        <span key={m.col} className="absolute" style={{ left: `${(m.col / 53) * 100}%` }}>
                          {m.label}
                        </span>
                      ))}
                    </div>
                    <div className="grid grid-rows-7 gap-[3px] text-[10px] leading-none text-subtle">
                      {WEEKDAYS.map((w, i) => (
                        <span key={w} className="flex items-center">
                          {i % 2 === 1 ? w : ''}
                        </span>
                      ))}
                    </div>
                    <div className="grid grid-cols-[repeat(53,minmax(0,1fr))] gap-[3px]" onMouseLeave={() => setHover(null)}>
                      {year.weeks.map((col, w) => (
                        <div key={w} className="grid grid-rows-7 gap-[3px]">
                          {col.map((d) =>
                            d.future ? (
                              <span key={d.key} className="aspect-square" />
                            ) : (
                              <button
                                key={d.key}
                                onMouseEnter={() => setHover(d)}
                                onFocus={() => setHover(d)}
                                onClick={() => pickDay(d.key)}
                                aria-label={`${plural(d.count, 'contribution')} on ${fmtDay(d.key)}`}
                                className={cn(
                                  'aspect-square w-full rounded-[3px] transition hover:ring-2 hover:ring-fg/30',
                                  LEVELS[year.level(d.count)],
                                  day === d.key && 'ring-2 ring-fg',
                                )}
                              />
                            ),
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mb-4 mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px] text-subtle">
                <span>
                  {year.fromGitHub
                    ? 'Counts from your GitHub profile, plus anything in your activity list. Saves on feature branches count once merged.'
                    : 'Counts from your activity list.'}
                </span>
                <span className="flex items-center gap-1">
                  Less
                  {LEVELS.map((c) => (
                    <span key={c} className={cn('h-[11px] w-[11px] rounded-[3px]', c)} />
                  ))}
                  More
                </span>
              </div>

              <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-border pt-4 sm:grid-cols-4">
                {[
                  ['This week', year.thisWeek],
                  ['This month', year.thisMonth],
                  ['Best week', year.bestWeek],
                  ['Daily average', Math.round((year.total / Math.max(1, year.totalDays)) * 10) / 10],
                ].map(([label, n]) => (
                  <div key={label}>
                    <dt className="text-[12px] text-subtle">{label}</dt>
                    <dd className="mt-0.5 text-lg font-semibold tracking-tight">{n.toLocaleString()}</dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="card flex flex-col gap-5 p-5">
              <h2 className="flex items-center gap-2 text-[15px] font-semibold">
                <Trophy className="h-4 w-4 text-warn" /> Highlights
              </h2>
              <div>
                <div className="flex items-baseline justify-between text-[13px]">
                  <span className="text-muted">Active days</span>
                  <span className="font-medium">
                    {year.activeDays} <span className="text-subtle">/ {year.totalDays}</span>
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-fg/[0.07]">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${(year.activeDays / Math.max(1, year.totalDays)) * 100}%` }} />
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-[13px]">
                <div className="rounded-xl bg-surface-2 p-3">
                  <dt className="text-subtle">Busiest day</dt>
                  <dd className="mt-0.5 font-medium">
                    {year.busiest ? (
                      <button className="text-left hover:text-accent" onClick={() => pickDay(year.busiest!.key)}>
                        {fmtDay(year.busiest.key, { day: 'numeric', month: 'short' })}
                        <span className="block text-[12px] font-normal text-muted">{plural(year.busiest.count, 'contribution')}</span>
                      </button>
                    ) : (
                      '—'
                    )}
                  </dd>
                </div>
                <div className="rounded-xl bg-surface-2 p-3">
                  <dt className="text-subtle">Last active</dt>
                  <dd className="mt-0.5 font-medium">
                    {activity[0] ? timeAgo(activity[0].at) : '—'}
                    {activity[0] && <span className="block text-[12px] font-normal text-muted">{activityLabel[activity[0].action]}</span>}
                  </dd>
                </div>
              </dl>
              <div>
                <p className="text-[13px] text-muted">Busiest days of the week</p>
                <div className="mt-2 flex h-16 items-end gap-1.5">
                  {year.byWeekday.map((n, i) => {
                    const top = Math.max(1, ...year.byWeekday)
                    return (
                      <div key={i} className="flex flex-1 flex-col items-center gap-1" title={`${WEEKDAYS[i]}: ${plural(n, 'contribution')}`}>
                        <div className="flex h-12 w-full items-end">
                          <div
                            className={cn('w-full rounded-t-[4px]', n === top ? 'bg-accent' : 'bg-accent/35')}
                            style={{ height: `${Math.max(4, (n / top) * 100)}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-subtle">{WEEKDAYS[i][0]}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            </section>
          </div>

          {/* Table + side panels */}
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
            <section className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3.5">
                <h2 className="text-[15px] font-semibold">Activity</h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  {day && (
                    <button
                      onClick={() => setDay(null)}
                      className="flex items-center gap-1 rounded-full border border-fg/40 bg-surface-2 px-3 py-1 text-[12px] font-medium"
                    >
                      {fmtDay(day, { day: 'numeric', month: 'short' })} <X className="h-3 w-3" />
                    </button>
                  )}
                  {[{ kind: null, label: 'Everything', n: activity.length }, ...KINDS.map((k) => ({ ...k, n: counts[k.kind] }))].map((f) => (
                    <button
                      key={f.label}
                      onClick={() => {
                        setKind(f.kind)
                        setShown(PAGE)
                      }}
                      className={cn(
                        'whitespace-nowrap rounded-full border px-3 py-1 text-[12px] transition-colors',
                        kind === f.kind ? 'border-accent bg-accent-soft font-medium text-accent' : 'border-border bg-surface text-muted hover:text-fg',
                      )}
                    >
                      {f.label} <span className="opacity-70">{f.n}</span>
                    </button>
                  ))}
                </div>
              </div>

              {rows.length === 0 ? (
                <EmptyState
                  icon={<History className="h-6 w-6" />}
                  title={activity.length ? 'Nothing matches' : 'Nothing here yet'}
                  description={
                    activity.length
                      ? 'Try another filter or day.'
                      : 'Start a feature and save some files. Your work shows up here.'
                  }
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead className="bg-surface-2/60 text-[11px] uppercase tracking-wider text-subtle">
                      <tr>
                        <th className="px-5 py-2.5 font-semibold">What</th>
                        <th className="px-3 py-2.5 font-semibold">Where</th>
                        <th className="hidden px-3 py-2.5 font-semibold xl:table-cell">Details</th>
                        <th className="px-5 py-2.5 text-right font-semibold">When</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(0, shown).map((a, i, list) => {
                        const k = dayKey(new Date(a.at))
                        const newDay = i === 0 || dayKey(new Date(list[i - 1].at)) !== k
                        return (
                          <ActivityRow key={a.id} a={a} heading={newDay ? dayHeading(k) : null} />
                        )
                      })}
                    </tbody>
                  </table>
                  {rows.length > shown && (
                    <button
                      onClick={() => setShown((n) => n + PAGE)}
                      className="w-full border-t border-border py-3 text-[13px] font-medium text-accent hover:bg-surface-2"
                    >
                      Show {Math.min(PAGE, rows.length - shown)} more of {rows.length - shown}
                    </button>
                  )}
                </div>
              )}
            </section>

            <div className="flex flex-col gap-4 lg:sticky lg:top-4 lg:self-start">
              <section className="card p-5">
                <h2 className="flex items-center gap-2 text-[15px] font-semibold">
                  <FolderGit2 className="h-4 w-4 text-accent" /> Top repositories
                </h2>
                {repos.length === 0 ? (
                  <p className="mt-3 text-[13px] text-muted">No repository activity yet.</p>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {repos.map(([full, n]) => {
                      const [owner, name] = full.split('/')
                      return (
                        <li key={full}>
                          <div className="flex items-baseline justify-between gap-2 text-[13px]">
                            <Link to={repoHref(owner, name)} className="min-w-0 truncate font-medium hover:text-accent" title={full}>
                              {name} <span className="font-normal text-subtle">{owner}</span>
                            </Link>
                            <span className="shrink-0 text-subtle">{n}</span>
                          </div>
                          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-fg/[0.07]">
                            <div className="h-full rounded-full bg-accent" style={{ width: `${(n / repos[0][1]) * 100}%` }} />
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>

              <section className="card p-5">
                <h2 className="flex items-center gap-2 text-[15px] font-semibold">
                  <PieChart className="h-4 w-4 text-[#8250df]" /> What you did
                </h2>
                <div className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-fg/[0.07]">
                  {KINDS.map((k) =>
                    counts[k.kind] ? (
                      <div key={k.kind} className={k.bar} style={{ width: `${(counts[k.kind] / Math.max(1, activity.length)) * 100}%` }} />
                    ) : null,
                  )}
                </div>
                <ul className="mt-3 space-y-1.5 text-[13px]">
                  {KINDS.map((k) => (
                    <li key={k.kind}>
                      <button
                        onClick={() => setKind((c) => (c === k.kind ? null : k.kind))}
                        className="flex w-full items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-surface-2"
                      >
                        <span className={cn('h-2.5 w-2.5 rounded-full', k.bar)} />
                        <span className="flex-1 text-left">{k.label}</span>
                        <span className="text-subtle">
                          {counts[k.kind]}
                          {activity.length > 0 && ` · ${Math.round((counts[k.kind] / activity.length) * 100)}%`}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

function Stat({
  icon,
  tone,
  label,
  value,
  unit,
  note,
}: {
  icon: ReactNode
  tone: string
  label: string
  value: number
  unit?: string
  note: string
}) {
  return (
    <div className="card flex items-start gap-3.5 p-4 sm:p-5">
      <span className={cn('hidden h-10 w-10 shrink-0 items-center sm:flex justify-center rounded-xl [&>svg]:h-5 [&>svg]:w-5', tone)}>{icon}</span>
      <div className="min-w-0">
        <p className="text-[13px] text-muted">{label}</p>
        <p className="mt-0.5 text-2xl font-semibold tracking-tight">
          {value.toLocaleString()}
          {unit && <span className="ml-1 text-sm font-normal text-muted">{unit}</span>}
        </p>
        <p className="mt-0.5 text-[12px] leading-snug text-subtle">{note}</p>
      </div>
    </div>
  )
}

const PROTECTED = /^(main|master|release|develop|production)$/

function ActivityRow({ a, heading }: { a: ActivityEntry; heading: string | null }) {
  const [owner, name] = (a.repo ?? '').split('/')
  const branchLink = a.repo && a.branch && a.action !== 'branch.delete' && !PROTECTED.test(a.branch)
  return (
    <>
      {heading && (
        <tr className="border-t border-border bg-surface-2/40">
          <td colSpan={4} className="px-5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-subtle">
            {heading}
          </td>
        </tr>
      )}
      <tr className="border-t border-border/70 align-top transition-colors hover:bg-surface-2/50">
        <td className="px-5 py-3">
          <div className="flex items-center gap-2.5">
            <ActivityIcon action={a.action} className="h-7 w-7 rounded-lg [&>svg]:h-3.5 [&>svg]:w-3.5" />
            <span className="whitespace-nowrap font-medium">{activityLabel[a.action]}</span>
          </div>
        </td>
        <td className="px-3 py-3">
          {a.repo && (
            <Link to={repoHref(owner, name)} className="block whitespace-nowrap hover:text-accent" title={a.repo}>
              {name} <span className="text-subtle">{owner}</span>
            </Link>
          )}
          {a.branch &&
            (branchLink ? (
              <Link to={featureHref(owner, name, a.branch)} className="mt-1 inline-block" title="Open this feature">
                <BranchPill name={a.branch} />
              </Link>
            ) : (
              <BranchPill name={a.branch} className="mt-1" />
            ))}
        </td>
        <td className="hidden max-w-[320px] px-3 py-3 text-muted xl:table-cell">
          <span className="line-clamp-2 break-words" title={a.detail}>
            {a.detail}
          </span>
        </td>
        <td className="whitespace-nowrap px-5 py-3 text-right">
          <div className="flex items-center justify-end gap-2">
            <time className="text-subtle" dateTime={a.at} title={new Date(a.at).toLocaleString()}>
              {new Date(a.at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
            </time>
            {a.url ? (
              <a href={a.url} target="_blank" rel="noreferrer" className="text-subtle hover:text-accent" aria-label="Open on GitHub">
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <span className="w-3.5" />
            )}
          </div>
          <span className="block text-[11px] text-subtle xl:hidden">{timeAgo(a.at)}</span>
        </td>
      </tr>
    </>
  )
}
