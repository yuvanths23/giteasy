import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface SelectOption {
  value: string
  label: string
  /** small text after the label, e.g. "recommended" */
  hint?: string
  icon?: ReactNode
}

/**
 * A dropdown that always opens directly below its box (never on top of it, unlike the
 * browser's own list), with a search box when there are many options.
 */
export function Select({
  value,
  options,
  onChange,
  size = 'md',
  className,
  placeholder = 'Choose…',
  'aria-label': ariaLabel,
}: {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  size?: 'sm' | 'md' | 'lg'
  className?: string
  placeholder?: string
  'aria-label'?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const id = useId()
  const searchable = options.length > 8

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options
  }, [options, query])
  const current = options.find((o) => o.value === value)

  const place = () => {
    const r = trigger.current?.getBoundingClientRect()
    if (!r) return
    const room = window.innerHeight - r.bottom - 12
    setPos({ top: r.bottom + 6, left: r.left, width: Math.max(r.width, 220), maxHeight: Math.max(160, Math.min(360, room)) })
  }

  useLayoutEffect(() => {
    if (!open) return
    place()
    const onMove = () => place()
    window.addEventListener('resize', onMove)
    window.addEventListener('scroll', onMove, true)
    return () => {
      window.removeEventListener('resize', onMove)
      window.removeEventListener('scroll', onMove, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (!panel.current?.contains(t) && !trigger.current?.contains(t)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  const choose = (o: SelectOption) => {
    onChange(o.value)
    setOpen(false)
    trigger.current?.focus()
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault()
        setOpen(true)
      }
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(i + 1, shown.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (shown[active]) choose(shown[active])
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      setOpen(false)
    }
  }

  const height = size === 'lg' ? 'h-14 rounded-2xl px-4 text-base' : size === 'sm' ? 'h-8 rounded-lg px-2.5 text-[13px]' : 'h-10 rounded-lg px-3 text-sm'

  return (
    <>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={id}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onKey}
        className={cn(
          'flex w-full items-center gap-2 border bg-surface text-left transition-colors hover:border-border-strong',
          open ? 'border-accent ring-4 ring-accent/10' : 'border-border',
          height,
          className,
        )}
      >
        {current?.icon}
        <span className={cn('min-w-0 flex-1 truncate', !current && 'text-subtle')}>
          {current ? current.label : placeholder}
          {current?.hint && <span className="ml-2 text-subtle">({current.hint})</span>}
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-subtle transition-transform', open && 'rotate-180')} />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={panel}
            className="fixed z-[70] flex animate-fade-in flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-pop"
            style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight }}
          >
            {searchable && (
              <label className="flex shrink-0 items-center gap-2 border-b border-border px-3">
                <Search className="h-4 w-4 text-subtle" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setActive(0)
                  }}
                  onKeyDown={onKey}
                  placeholder="Search…"
                  className="h-10 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle"
                  aria-label="Search the list"
                />
              </label>
            )}
            <ul ref={list} id={id} role="listbox" className="min-h-0 flex-1 overflow-y-auto p-1">
              {shown.length === 0 && <li className="px-3 py-3 text-sm text-muted">Nothing matches “{query}”.</li>}
              {shown.map((o, i) => {
                const selected = o.value === value
                return (
                  <li
                    key={o.value}
                    data-i={i}
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(o)}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm',
                      i === active ? 'bg-accent-soft text-fg' : 'text-muted',
                      selected && 'font-medium text-fg',
                    )}
                  >
                    {o.icon}
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                    {o.hint && <span className="shrink-0 rounded-full bg-accent/10 px-2 py-0.5 text-[11px] font-medium text-accent">{o.hint}</span>}
                    {selected && <Check className="h-4 w-4 shrink-0 text-accent" />}
                  </li>
                )
              })}
            </ul>
          </div>,
          document.body,
        )}
    </>
  )
}
