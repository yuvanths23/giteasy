import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowUp, RotateCcw, Sparkles, X } from 'lucide-react'
import type { BranchOverview, CommitSummary, FeatureSummary, PullSummary } from '@shared/types'
import {
  SHA_ACTION_LABELS,
  SHA_CONFIDENT,
  SHA_TOPIC_BY_ID,
  matchSha,
  shaSuggestions,
  type ShaAction,
  type ShaPage,
} from '@shared/sha'
import { api } from '@/lib/api'
import { qk, repoApi, useConfig, useMe } from '@/lib/queries'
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
  if (pathname.startsWith('/guide')) return { page: 'guide' }
  const m = pathname.match(/^\/repo\/([^/]+)\/([^/]+)(?:\/(.*))?$/)
  if (!m) return { page: 'home' }
  const [, owner, repo, rest = ''] = m
  const base = { owner, repo }
  if (rest === '') return { ...base, page: 'overview' }
  if (rest === 'new') return { ...base, page: 'new' }
  if (rest === 'upload') return { ...base, page: 'upload-picker' }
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
  source?: 'guide' | 'live' | 'ai'
}

interface ShaCtx {
  open: boolean
  setOpen: (o: boolean) => void
  ask: (question: string) => void
}

const Ctx = createContext<ShaCtx | null>(null)
export const useSha = () => {
  const c = useContext(Ctx)
  if (!c) throw new Error('useSha outside ShaProvider')
  return c
}

const STORE = 'giteasy.sha.chat'
const OPEN = 'giteasy.sha.open'
const SEEN = 'giteasy.sha.seen'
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
  const config = useConfig()
  const where = useMemo(() => whereFrom(location.pathname, location.search), [location.pathname, location.search])
  const [open, setOpenState] = useState(() => localStorage.getItem(OPEN) === '1')
  const [msgs, setMsgs] = useState<Msg[]>(load)
  const [typing, setTyping] = useState(false)
  const [nudge, setNudge] = useState(false)
  const signedIn = Boolean(me.data)
  const smart = Boolean(config.data?.shaAi && signedIn)
  const firstName = (me.data?.user.name ?? me.data?.user.login ?? '').split(' ')[0]

  const msgsRef = useRef(msgs)
  useEffect(() => {
    msgsRef.current = msgs
    sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-60)))
  }, [msgs])

  // A gentle hello the first time someone visits.
  useEffect(() => {
    if (localStorage.getItem(SEEN)) return
    const t = setTimeout(() => setNudge(true), 2500)
    return () => clearTimeout(t)
  }, [])

  const setOpen = useCallback((o: boolean) => {
    setOpenState(o)
    setNudge(false)
    localStorage.setItem(OPEN, o ? '1' : '0')
    localStorage.setItem(SEEN, '1')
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
    async (question: string, history: Msg[], topicId?: string) => {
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
        } else if (smart) {
          try {
            const convo = [...history, { from: 'user', text: question } as Msg]
              .filter((m) => m.text)
              .slice(-10)
            while (convo.length && convo[0].from !== 'user') convo.shift()
            const r = await api<{ reply: string; actions: ShaAction[] }>('/sha/chat', {
              method: 'POST',
              body: {
                messages: convo.map((m) => ({ role: m.from === 'user' ? 'user' : 'assistant', content: m.text.slice(0, 2000) })),
                context: { page: where.page, repo: where.owner ? `${where.owner}/${where.repo}` : undefined, branch: where.branch },
              },
            })
            reply = { from: 'sha', text: r.reply, actions: r.actions, source: 'ai' }
          } catch {
            reply = null
          }
        }
        if (!reply) {
          const guesses = matches.map((m) => m.topic.id)
          const fill = shaSuggestions(where.page).map((t) => t.id)
          reply = {
            from: 'sha',
            text: guesses.length
              ? 'I’m not 100% sure what you mean. Is it one of these?'
              : 'Hmm, I don’t know that one yet. 🤔 Try asking in a different way, or pick one of these:',
            chips: [...new Set([...guesses, ...fill])].slice(0, 4),
            source: 'guide',
          }
        }
      }
      // A short, natural pause so answers don't feel robotic.
      const min = reply.source === 'ai' ? 0 : Math.min(450 + reply.text.length * 1.2, 1100)
      await sleep(Math.max(0, min - (Date.now() - started)))
      setTyping(false)
      push(reply)
    },
    [live, smart, where],
  )

  const ask = useCallback(
    (question: string, topicId?: string) => {
      const q = question.trim()
      if (!q) return
      setOpen(true)
      const history = msgsRef.current
      setMsgs((ms) => [...ms, { id: nextId++, from: 'user', text: q }])
      void respond(q, history, topicId)
    },
    [respond, setOpen],
  )

  const go = (a: ShaAction) => {
    const needsRepo = ['overview', 'new', 'upload', 'branches', 'reviews'].includes(a)
    if (needsRepo && !where.repo) {
      navigate('/')
      push({ from: 'sha', text: 'First, **pick a repository** from the list. Then I can take you there.', source: 'guide' })
      return
    }
    const base = `/repo/${where.owner}/${where.repo}`
    const to: Record<ShaAction, string> = {
      home: '/',
      overview: base,
      new: `${base}/new`,
      upload: `${base}/upload`,
      branches: where.branch && a === 'branches' ? `${base}/branches/${encodeURIComponent(where.branch)}` : `${base}/branches`,
      reviews: `${base}/reviews`,
      activity: '/activity',
      guide: '/guide',
    }
    navigate(to[a])
  }

  const value = useMemo(() => ({ open, setOpen, ask: (q: string) => ask(q) }), [open, setOpen, ask])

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
        smart={smart}
        nudge={nudge}
        onAsk={ask}
        onAction={go}
        onReset={() => setMsgs([])}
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
  smart,
  nudge,
  onAsk,
  onAction,
  onReset,
}: {
  open: boolean
  setOpen: (o: boolean) => void
  msgs: Msg[]
  typing: boolean
  page: ShaPage
  firstName: string
  smart: boolean
  nudge: boolean
  onAsk: (q: string, topicId?: string) => void
  onAction: (a: ShaAction) => void
  onReset: () => void
}) {
  const [input, setInput] = useState('')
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
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, setOpen])

  const send = () => {
    if (!input.trim() || typing) return
    onAsk(input)
    setInput('')
  }

  return (
    <>
      {/* Launcher */}
      {!open && (
        <div className="fixed bottom-5 right-5 z-50 flex items-end gap-3">
          {nudge && (
            <button
              onClick={() => setOpen(true)}
              className="mb-2 max-w-[220px] animate-slide-up rounded-2xl rounded-br-md border border-border bg-surface px-4 py-3 text-left text-sm shadow-pop"
            >
              <span className="font-semibold">Hi{firstName ? ` ${firstName}` : ''}! I’m Sha 👋</span>
              <span className="mt-0.5 block text-muted">New here? I’ll walk you through it.</span>
            </button>
          )}
          <button
            onClick={() => setOpen(true)}
            className="group relative rounded-full shadow-pop transition hover:scale-105 active:scale-95"
            aria-label="Ask Sha, your guide"
            title="Ask Sha"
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
        aria-label="Sha, your guide"
        aria-hidden={!open}
      >
        <header className="flex items-center gap-3 border-b border-border px-4 py-3">
          <ShaAvatar size={40} blink />
          <div className="min-w-0 flex-1">
            <p className="font-semibold leading-tight">Sha</p>
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-added" /> Your Git-easy guide
              {smart && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft px-1.5 text-[10px] font-medium text-accent">
                  <Sparkles className="h-2.5 w-2.5" /> smart
                </span>
              )}
            </p>
          </div>
          {msgs.length > 0 && (
            <button onClick={onReset} className="rounded-lg p-2 text-subtle hover:bg-surface-2 hover:text-fg" title="Start over" aria-label="Start over">
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
          <button onClick={() => setOpen(false)} className="rounded-lg p-2 text-subtle hover:bg-surface-2 hover:text-fg" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div ref={scroller} className="flex-1 space-y-4 overflow-y-auto px-4 py-5">
          {/* Welcome */}
          <Bubble from="sha">
            <ShaText
              text={`Hi${firstName ? ` ${firstName}` : ''}! I’m **Sha** 👋 Ask me anything about Git-easy, in your own words. There are no silly questions.${PAGE_HELLO[page] ? `\n\n${PAGE_HELLO[page]}` : ''}`}
            />
          </Bubble>
          {msgs.length === 0 && (
            <Chips ids={suggestions.map((s) => s.id)} onPick={(id) => onAsk(SHA_TOPIC_BY_ID.get(id)!.title, id)} />
          )}

          {msgs.map((m, i) => (
            <div key={m.id} className="space-y-2 animate-slide-up">
              <Bubble from={m.from}>{m.from === 'sha' ? <ShaText text={m.text} /> : m.text}</Bubble>
              {m.from === 'sha' && m.source === 'ai' && <p className="pl-11 text-[10.5px] text-subtle">Smart answer · may not be perfect</p>}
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
                <Chips ids={m.chips} onPick={(id) => onAsk(SHA_TOPIC_BY_ID.get(id)!.title, id)} />
              )}
            </div>
          ))}

          {typing && (
            <Bubble from="sha">
              <span className="flex items-center gap-1 py-1" aria-label="Sha is typing">
                {[0, 150, 300].map((d) => (
                  <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-subtle" style={{ animationDelay: `${d}ms` }} />
                ))}
              </span>
            </Bubble>
          )}
        </div>

        <footer className="border-t border-border p-3">
          {msgs.length > 0 && (
            <div className="-mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
              {suggestions.slice(0, 3).map((t) => (
                <button
                  key={t.id}
                  onClick={() => onAsk(t.title, t.id)}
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
              placeholder="Ask anything… e.g. “how do I upload my folder?”"
              className="max-h-32 min-h-[40px] flex-1 resize-none bg-transparent px-2.5 py-2 text-sm outline-none placeholder:text-subtle"
              aria-label="Your question for Sha"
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
