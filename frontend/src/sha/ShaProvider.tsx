import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowUp, ChevronDown, ListChecks, RotateCcw, Search, X } from 'lucide-react'
import type { BranchOverview, CommitSummary, FeatureSummary, PullSummary } from '@shared/types'
import {
  SHA_ACTION_LABELS,
  SHA_CATEGORIES,
  SHA_CONFIDENT,
  SHA_TOPIC_BY_ID,
  matchSha,
  shaSuggestions,
  type ShaAction,
  type ShaPage,
} from '@shared/sha'
import { api } from '@/lib/api'
import { openRepoPicker } from '@/lib/links'
import { qk, repoApi, useMe } from '@/lib/queries'
import { featureStatus, firstLine } from '@/lib/status'
import { cn, timeAgo } from '@/lib/utils'
import { ShaAvatar } from './ShaAvatar'
import { ShaText } from './ShaText'

// ---- Where the user is -------------------------------------------------------------------

interface Where {
  page: ShaPage
  owner?: string
  repo?: string
  branch?: string
}

function whereFrom(pathname: string, search: string): Where {
  if (pathname.startsWith('/login')) return { page: 'login' }
  if (pathname.startsWith('/activity')) return { page: 'activity' }
  if (pathname.startsWith('/guide') || pathname.startsWith('/help')) return { page: 'guide' }
  const m = pathname.match(/^\/repo\/([^/]+)\/([^/]+)(?:\/(.*))?$/)
  if (!m) return { page: 'home' }
  const [, owner, repo, rest = ''] = m
  const base = { owner, repo }
  if (rest === '' || rest === 'features') return { ...base, page: 'overview' }
  if (rest === 'guide' || rest === 'help') return { ...base, page: 'guide' }
  if (rest === 'new') return { ...base, page: 'new' }
  if (rest === 'upload' || rest === 'update') return { ...base, page: 'upload-picker' }
  if (rest === 'reviews') return { ...base, page: 'reviews' }
  if (rest === 'branches') return { ...base, page: 'branches' }
  if (rest.startsWith('branches/')) return { ...base, page: 'branch', branch: decodeURIComponent(rest.slice(9)) }
  if (rest.startsWith('feature/')) {
    const tab = new URLSearchParams(search).get('tab') ?? 'upload'
    const page = (({ review: 'feature-review', pr: 'feature-pr', history: 'feature-history' }) as Record<string, ShaPage>)[tab] ?? 'feature-upload'
    return { ...base, page, branch: decodeURIComponent(rest.slice(8)) }
  }
  return { ...base, page: 'overview' }
}

// ---- Conversation --------------------------------------------------------------------------

interface Msg {
  id: number
  from: 'sha' | 'user'
  text: string
  actions?: ShaAction[]
  /** follow-up topic ids */
  chips?: string[]
  source?: 'guide' | 'live'
  /** show a "browse all questions" button under this answer */
  browse?: boolean
}

interface ShaCtx {
  open: boolean
  setOpen: (o: boolean) => void
  ask: (question: string) => void
  /** A page with the left menu shows Riyu there; call this while it is on screen (returns the undo) */
  dock: () => () => void
}

const Ctx = createContext<ShaCtx | null>(null)
export const useSha = () => {
  const c = useContext(Ctx)
  if (!c) throw new Error('useSha outside ShaProvider')
  return c
}

const STORE = 'giteasy.sha.chat'
const OPEN = 'giteasy.sha.open'
let nextId = Date.now()

const load = (): Msg[] => {
  try {
    return JSON.parse(sessionStorage.getItem(STORE) ?? '[]') as Msg[]
  } catch {
    return []
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function ShaProvider({ children }: { children: ReactNode }) {
  const location = useLocation()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const me = useMe()
  const where = useMemo(() => whereFrom(location.pathname, location.search), [location.pathname, location.search])
  const [open, setOpenState] = useState(() => localStorage.getItem(OPEN) === '1')
  const [msgs, setMsgs] = useState<Msg[]>(load)
  const [typing, setTyping] = useState(false)
  const signedIn = Boolean(me.data)
  const firstName = (me.data?.user.name ?? me.data?.user.login ?? '').split(' ')[0]

  useEffect(() => {
    sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-60)))
  }, [msgs])

  const setOpen = useCallback((o: boolean) => {
    setOpenState(o)
    localStorage.setItem(OPEN, o ? '1' : '0')
  }, [])

  const push = (m: Omit<Msg, 'id'>) => setMsgs((ms) => [...ms, { ...m, id: nextId++ }])

  /** Questions about the user's own live data, answered from GitHub. */
  const live = useCallback(
    async (q: string): Promise<Omit<Msg, 'id'> | null> => {
      const text = q.toLowerCase()
      const { owner, repo, branch } = where
      const wantsLast = /(last|latest|recent|newest)\s+(change|commit|save|update|edit)|who\s+(changed|made|did|saved|committed|edited)|when\s+was.*(changed|updated|saved)/.test(text)
      const wantsMine = /(my|our)\s+(features?|branches|work|progress)|status of my|how is my|what am i working/.test(text)
      const wantsReviews = /(open|pending|waiting|any)\s+(reviews?|pull\s*requests?|prs?)|who.*review|reviews?\s+(open|pending|waiting)/.test(text)
      if (!wantsLast && !wantsMine && !wantsReviews) return null
      if (!signedIn) return null
      if (!owner || !repo) {
        return {
          from: 'sha',
          text: 'I can check that live, but first **open a repository**. Then ask me again.',
          actions: ['home'],
          source: 'live',
        }
      }
      const rApi = repoApi(owner, repo)
      try {
        if (wantsLast) {
          if (branch) {
            const commits = await qc.fetchQuery({
              queryKey: qk.commits(owner, repo, branch),
              queryFn: () => api<{ commits: CommitSummary[] }>(`${rApi}/commits?branch=${encodeURIComponent(branch)}`).then((r) => r.commits),
            })
            const c = commits[0]
            if (!c) return { from: 'sha', text: `\`${branch}\` has no saves yet.`, source: 'live' }
            return {
              from: 'sha',
              text: `The last save on \`${branch}\` was by **${c.authorLogin ?? c.authorName}**, ${timeAgo(c.date)}:\n\n*“${firstLine(c.message)}”*\n\nThere are ${commits.length}${commits.length >= 30 ? '+' : ''} saves on this branch in total.`,
              actions: ['branches'],
              source: 'live',
            }
          }
          const ov = await qc.fetchQuery({
            queryKey: qk.branchOverview(owner, repo),
            queryFn: () => api<{ branches: BranchOverview[] }>(`${rApi}/branches/overview`),
            staleTime: 30_000,
          })
          const top = ov.branches.filter((b) => b.lastCommit).slice(0, 3)
          if (top.length === 0) return { from: 'sha', text: 'I couldn’t find any saves in this repository yet.', source: 'live' }
          const [a, ...rest] = top
          const lines = rest.map((b) => `- \`${b.name}\`: ${b.lastCommit!.authorLogin ?? b.lastCommit!.authorName}, ${timeAgo(b.lastCommit!.date)}`)
          return {
            from: 'sha',
            text: `The latest save in **${repo}** was by **${a.lastCommit!.authorLogin ?? a.lastCommit!.authorName}**, ${timeAgo(a.lastCommit!.date)}, on \`${a.name}\`:\n\n*“${firstLine(a.lastCommit!.message)}”*${lines.length ? `\n\nBefore that:\n${lines.join('\n')}` : ''}`,
            actions: ['branches'],
            source: 'live',
          }
        }
        if (wantsMine) {
          const features = await qc.fetchQuery({
            queryKey: qk.features(owner, repo),
            queryFn: () => api<{ features: FeatureSummary[] }>(`${rApi}/features`).then((r) => r.features),
          })
          const mine = features.filter((f) => f.mine)
          if (mine.length === 0)
            return { from: 'sha', text: `You don’t have any features in **${repo}** yet. Want to start one?`, actions: ['new'], source: 'live' }
          const by = (s: string) => mine.filter((f) => featureStatus(f.pull).stage === s)
          const fmt = (list: FeatureSummary[]) => list.slice(0, 4).map((f) => `\`${f.branch}\``).join(', ')
          const parts = [
            by('progress').length && `- **In progress (${by('progress').length}):** ${fmt(by('progress'))}`,
            by('review').length && `- **In review (${by('review').length}):** ${fmt(by('review'))}`,
            by('done').length && `- **Done (${by('done').length}):** ${fmt(by('done'))}`,
          ].filter(Boolean)
          return { from: 'sha', text: `Here’s your work in **${repo}**:\n${parts.join('\n')}`, actions: ['overview'], source: 'live' }
        }
        const pulls = await qc.fetchQuery({
          queryKey: qk.pulls(owner, repo),
          queryFn: () => api<{ pulls: PullSummary[] }>(`${rApi}/pulls`).then((r) => r.pulls),
        })
        const openPulls = pulls.filter((p) => p.state === 'open')
        if (openPulls.length === 0) return { from: 'sha', text: `No reviews are waiting in **${repo}** right now. 🎉`, actions: ['reviews'], source: 'live' }
        return {
          from: 'sha',
          text: `**${openPulls.length}** review${openPulls.length > 1 ? 's are' : ' is'} open in **${repo}**:\n${openPulls
            .slice(0, 5)
            .map((p) => `- #${p.number} ${p.title} (by ${p.author}${p.draft ? ', draft' : ''})`)
            .join('\n')}`,
          actions: ['reviews'],
          source: 'live',
        }
      } catch (e) {
        return { from: 'sha', text: `I tried to check GitHub but it didn’t answer: ${(e as Error).message}`, source: 'live' }
      }
    },
    [where, qc, signedIn],
  )

  const answerTopic = (id: string): Omit<Msg, 'id'> | null => {
    const t = SHA_TOPIC_BY_ID.get(id)
    if (!t) return null
    return { from: 'sha', text: t.answer, actions: t.actions, chips: t.next, source: 'guide' }
  }

  const respond = useCallback(
    async (question: string, topicId?: string) => {
      setTyping(true)
      const started = Date.now()
      let reply: Omit<Msg, 'id'> | null = topicId ? answerTopic(topicId) : await live(question)

      if (!reply) {
        const matches = matchSha(question)
        const top = matches[0]
        if (top && top.score >= SHA_CONFIDENT) {
          reply = answerTopic(top.topic.id)!
          const related = matches.slice(1).filter((m) => m.score >= SHA_CONFIDENT && !reply!.chips?.includes(m.topic.id))
          if (related.length) reply.chips = [...related.map((m) => m.topic.id), ...(reply.chips ?? [])].slice(0, 4)
        }
        if (!reply) {
          const guesses = matches.map((m) => m.topic.id)
          const fill = shaSuggestions(where.page).map((t) => t.id)
          reply = {
            from: 'sha',
            text: guesses.length
              ? 'I’m not 100% sure what you mean. Is it one of these?'
              : 'Hmm, I don’t know that one yet. 🤔 Try asking in a different way, pick one of these, or browse every question I can answer.',
            chips: [...new Set([...guesses, ...fill])].slice(0, 4),
            source: 'guide',
            browse: true,
          }
        }
      }
      // A short, natural pause so answers don't feel robotic.
      const min = Math.min(450 + reply.text.length * 1.2, 1100)
      await sleep(Math.max(0, min - (Date.now() - started)))
      setTyping(false)
      push(reply)
    },
    [live, where],
  )

  const ask = useCallback(
    (question: string, topicId?: string) => {
      const q = question.trim()
      if (!q) return
      setOpen(true)
      setMsgs((ms) => [...ms, { id: nextId++, from: 'user', text: q }])
      void respond(q, topicId)
    },
    [respond, setOpen],
  )

  const go = (a: ShaAction) => {
    const needsRepo = ['overview', 'new', 'upload', 'update', 'branches', 'reviews'].includes(a)
    if (needsRepo && !where.repo) {
      navigate('/', { state: { pickRepo: true } })
      push({ from: 'sha', text: 'First, **pick a repository** at the top of the left menu. Then I can take you there.', source: 'guide' })
      return
    }
    // Choosing a repository happens in the picker at the top of the left menu
    if (a === 'home') {
      if (where.repo) openRepoPicker()
      else navigate('/', { state: { pickRepo: true } })
      return
    }
    const base = `/repo/${where.owner}/${where.repo}`
    const to: Record<ShaAction, string> = {
      home: '/',
      overview: base,
      new: `${base}/new`,
      upload: `${base}/upload`,
      update: `${base}/update`,
      branches: where.branch && a === 'branches' ? `${base}/branches/${encodeURIComponent(where.branch)}` : `${base}/branches`,
      reviews: `${base}/reviews`,
      activity: '/activity',
      guide: where.owner ? `${base}/guide` : '/guide',
    }
    navigate(to[a])
  }

  // How many left menus are showing Riyu right now
  const [docks, setDocks] = useState(0)
  const dock = useCallback(() => {
    setDocks((n) => n + 1)
    return () => setDocks((n) => n - 1)
  }, [])

  const value = useMemo(() => ({ open, setOpen, ask: (q: string) => ask(q), dock }), [open, setOpen, ask, dock])

  return (
    <Ctx.Provider value={value}>
      {children}
      <ShaPanel
        open={open}
        setOpen={setOpen}
        msgs={msgs}
        typing={typing}
        page={where.page}
        firstName={firstName}
        onAsk={ask}
        onAction={go}
        onReset={() => setMsgs([])}
        docked={docks > 0}
      />
    </Ctx.Provider>
  )
}

// ---- Panel ----------------------------------------------------------------------------------------

const PAGE_HELLO: Partial<Record<ShaPage, string>> = {
  login: 'Signing in is one click with your GitHub account. Ask me if anything is unclear.',
  home: 'Pick the repository you work in. That’s step one!',
  overview: 'This is your project board. Start something new, or continue on a branch you already have.',
  new: 'Just answer one question at a time. I can explain any of them.',
  'upload-picker': 'Choose the branch you want to continue working on.',
  branches: 'Every branch, with who saved last and when. Click one to see its full history.',
  branch: 'This is the timeline of every save on this branch.',
  reviews: 'Here you can follow every review and its status.',
  'feature-upload': 'Choose a folder for each row, then click **Review & save**.',
  'feature-review': 'Check the changes, write one line about them, and save.',
  'feature-pr': 'Pick a teammate to check your work.',
  'feature-history': 'These are all the saves made in this feature.',
}

function ShaPanel({
  open,
  setOpen,
  msgs,
  typing,
  page,
  firstName,
  onAsk,
  onAction,
  onReset,
  docked,
}: {
  open: boolean
  setOpen: (o: boolean) => void
  msgs: Msg[]
  typing: boolean
  page: ShaPage
  firstName: string
  onAsk: (q: string, topicId?: string) => void
  onAction: (a: ShaAction) => void
  onReset: () => void
  docked?: boolean
}) {
  const [input, setInput] = useState('')
  const [browsing, setBrowsing] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const suggestions = shaSuggestions(page)

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [msgs.length, typing, open])
  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 150)
  }, [open])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (browsing) setBrowsing(false)
      else setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, setOpen, browsing])

  const pick = (id: string) => {
    setBrowsing(false)
    onAsk(SHA_TOPIC_BY_ID.get(id)!.title, id)
  }

  const send = () => {
    if (!input.trim() || typing) return
    onAsk(input)
    setInput('')
  }

  // The question box grows with the text (up to a few lines) instead of scrolling inside.
  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`
    el.style.overflowY = el.scrollHeight > 128 ? 'auto' : 'hidden'
  }, [input, open])

  const [hover, setHover] = useState(false)

  return (
    <>
      {/* Launcher */}
      {!open && (
        <div className={cn('fixed bottom-5 right-5 z-50 flex items-end gap-3', docked && 'md:hidden')} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
          {hover && (
            <button
              onClick={() => setOpen(true)}
              className="mb-2 max-w-[220px] animate-slide-up rounded-2xl rounded-br-md border border-border bg-surface px-4 py-3 text-left text-sm shadow-pop"
            >
              <span className="font-semibold">Hi{firstName ? ` ${firstName}` : ''}! I’m Riyu 👋</span>
              <span className="mt-0.5 block text-muted">New here? I’ll walk you through it.</span>
            </button>
          )}
          <button
            onClick={() => setOpen(true)}
            className="group relative rounded-full shadow-pop transition hover:scale-105 active:scale-95"
            aria-label="Ask Riyu, your guide"
            title="Ask Riyu"
          >
            <span className="absolute inset-0 animate-ping rounded-full bg-accent/30 [animation-duration:2.5s]" />
            <ShaAvatar size={56} blink />
          </button>
        </div>
      )}

      {/* Side panel */}
      <aside
        className={cn(
          'fixed inset-y-0 right-0 z-50 flex w-full flex-col border-l border-border bg-surface shadow-2xl transition-transform duration-300 sm:w-[400px]',
          open ? 'translate-x-0' : 'pointer-events-none translate-x-full',
        )}
        aria-label="Riyu, your guide"
        aria-hidden={!open}
      >
        <header className="flex items-center gap-3 border-b border-border px-4 py-3">
          <ShaAvatar size={40} blink />
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-tight">Riyu</p>
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-added" /> Your Git-easy guide
            </p>
          </div>
          <button
            onClick={() => setBrowsing((b) => !b)}
            className={cn('rounded-lg p-2 hover:bg-surface-2 hover:text-fg', browsing ? 'bg-accent-soft text-accent' : 'text-subtle')}
            title="Browse all questions"
            aria-label="Browse all questions"
            aria-pressed={browsing}
          >
            <ListChecks className="h-4 w-4" />
          </button>
          {msgs.length > 0 && (
            <button onClick={onReset} className="rounded-lg p-2 text-subtle hover:bg-surface-2 hover:text-fg" title="Start over" aria-label="Start over">
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
          <button onClick={() => setOpen(false)} className="rounded-lg p-2 text-subtle hover:bg-surface-2 hover:text-fg" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </header>

        {browsing && <QuestionBrowser onPick={pick} onBack={() => setBrowsing(false)} />}

        <div ref={scroller} className={cn('flex-1 space-y-4 overflow-y-auto px-4 py-5', browsing && 'hidden')}>
          {/* Welcome */}
          <Bubble from="sha">
            <ShaText
              text={`Hi${firstName ? ` ${firstName}` : ''}! I’m **Riyu** 👋 Ask me anything about Git-easy, in your own words. There are no silly questions.${PAGE_HELLO[page] ? `\n\n${PAGE_HELLO[page]}` : ''}`}
            />
          </Bubble>
          {msgs.length === 0 && (
            <>
              <Chips ids={suggestions.map((s) => s.id)} onPick={pick} />
              <BrowseLink onClick={() => setBrowsing(true)} />
            </>
          )}

          {msgs.map((m, i) => (
            <div key={m.id} className="space-y-2 animate-slide-up">
              <Bubble from={m.from}>{m.from === 'sha' ? <ShaText text={m.text} /> : m.text}</Bubble>
              {m.from === 'sha' && m.actions && m.actions.length > 0 && (
                <div className="flex flex-wrap gap-2 pl-11">
                  {m.actions.map((a) => (
                    <button
                      key={a}
                      onClick={() => onAction(a)}
                      className="rounded-full bg-accent px-3 py-1.5 text-xs font-medium text-accent-fg shadow-sm transition hover:brightness-110"
                    >
                      {SHA_ACTION_LABELS[a]} →
                    </button>
                  ))}
                </div>
              )}
              {m.from === 'sha' && i === msgs.length - 1 && !typing && m.chips && m.chips.length > 0 && (
                <Chips ids={m.chips} onPick={pick} />
              )}
              {m.from === 'sha' && i === msgs.length - 1 && !typing && m.browse && <BrowseLink onClick={() => setBrowsing(true)} />}
            </div>
          ))}

          {typing && (
            <Bubble from="sha">
              <span className="flex items-center gap-1 py-1" aria-label="Riyu is typing">
                {[0, 150, 300].map((d) => (
                  <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-subtle" style={{ animationDelay: `${d}ms` }} />
                ))}
              </span>
            </Bubble>
          )}
        </div>

        <footer className={cn('border-t border-border p-3', browsing && 'hidden')}>
          {msgs.length > 0 && (
            <div className="-mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
              {suggestions.slice(0, 3).map((t) => (
                <button
                  key={t.id}
                  onClick={() => pick(t.id)}
                  className="shrink-0 rounded-full border border-border px-2.5 py-1 text-[11.5px] text-muted hover:border-accent hover:text-accent"
                >
                  {t.title}
                </button>
              ))}
            </div>
          )}
          <div className="flex items-end gap-2 rounded-2xl border border-border bg-surface-2/50 p-1.5 focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/10">
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              maxLength={1000}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  send()
                }
              }}
              placeholder="Ask Riyu a question…"
              className="max-h-32 min-h-[40px] flex-1 resize-none overflow-hidden bg-transparent px-2.5 py-2.5 text-sm leading-5 outline-none placeholder:text-subtle"
              aria-label="Your question for Riyu"
            />
            <button
              onClick={send}
              disabled={!input.trim() || typing}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-fg transition hover:brightness-110 disabled:opacity-40"
              aria-label="Send"
            >
              <ArrowUp className="h-5 w-5" />
            </button>
          </div>
        </footer>
      </aside>
    </>
  )
}

function Bubble({ from, children }: { from: 'sha' | 'user'; children: ReactNode }) {
  if (from === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent px-3.5 py-2.5 text-sm text-accent-fg">{children}</div>
      </div>
    )
  }
  return (
    <div className="flex items-start gap-2.5">
      <ShaAvatar size={32} />
      <div className="min-w-0 max-w-[88%] rounded-2xl rounded-tl-md bg-surface-2 px-3.5 py-2.5 text-sm leading-relaxed text-muted">{children}</div>
    </div>
  )
}

function Chips({ ids, onPick }: { ids: string[]; onPick: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2 pl-11">
      {ids
        .map((id) => SHA_TOPIC_BY_ID.get(id))
        .filter(Boolean)
        .map((t) => (
          <button
            key={t!.id}
            onClick={() => onPick(t!.id)}
            className="rounded-full border border-accent/30 bg-accent-soft/40 px-3 py-1.5 text-left text-xs font-medium text-accent transition hover:bg-accent-soft"
          >
            {t!.title}
          </button>
        ))}
    </div>
  )
}

function BrowseLink({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="ml-11 inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline">
      <ListChecks className="h-3.5 w-3.5" /> Browse all questions
    </button>
  )
}

/** Every question Riyu knows, grouped by subject, with a quick filter. */
function QuestionBrowser({ onPick, onBack }: { onPick: (id: string) => void; onBack: () => void }) {
  const [filter, setFilter] = useState('')
  const [openGroup, setOpenGroup] = useState<string | null>(SHA_CATEGORIES[0].title)
  const f = filter.trim().toLowerCase()
  const groups = SHA_CATEGORIES.map((c) => ({
    title: c.title,
    topics: c.ids
      .map((id) => SHA_TOPIC_BY_ID.get(id)!)
      .filter((t) => !f || t.title.toLowerCase().includes(f) || t.keywords.some((k) => k.includes(f))),
  })).filter((g) => g.topics.length > 0)
  const total = SHA_CATEGORIES.reduce((n, c) => n + c.ids.length, 0)

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b border-border px-4 py-3">
        <button onClick={onBack} className="mb-2 inline-flex items-center gap-1 text-xs text-muted hover:text-fg">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to chat
        </button>
        <p className="text-sm font-semibold">All questions ({total})</p>
        <p className="text-xs text-muted">Tap a question and Riyu answers it.</p>
        <label className="mt-2.5 flex items-center gap-2 rounded-lg border border-border bg-surface-2/50 px-2.5 focus-within:border-accent">
          <Search className="h-4 w-4 text-subtle" />
          <input
            autoFocus
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter, e.g. upload, review, undo"
            className="h-9 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle"
            aria-label="Filter questions"
          />
        </label>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-2">
        {groups.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted">No question matches “{filter}”.</p>}
        {groups.map((g) => {
          const expanded = Boolean(f) || openGroup === g.title
          return (
            <section key={g.title} className="mb-1">
              <button
                onClick={() => setOpenGroup(expanded && !f ? null : g.title)}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-surface-2"
                aria-expanded={expanded}
              >
                <span>
                  {g.title} <span className="font-normal text-subtle">· {g.topics.length}</span>
                </span>
                <ChevronDown className={cn('h-4 w-4 text-subtle transition-transform', expanded && 'rotate-180')} />
              </button>
              {expanded && (
                <ul className="pb-2 pl-3 pr-1">
                  {g.topics.map((t) => (
                    <li key={t.id}>
                      <button
                        onClick={() => onPick(t.id)}
                        className="w-full rounded-lg px-3 py-2 text-left text-[13px] text-muted transition hover:bg-accent-soft/50 hover:text-accent"
                      >
                        {t.title}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
