import { forwardRef, useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Info, Loader2, X } from 'lucide-react'
import { cn } from '@/lib/utils'

// ---- Button ----------------------------------------------------------------

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'
type Size = 'sm' | 'md' | 'lg'

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-accent-fg hover:bg-accent/90 shadow-sm',
  secondary: 'bg-surface text-fg border border-border hover:bg-surface-2 hover:border-border-strong shadow-sm',
  ghost: 'text-muted hover:text-fg hover:bg-surface-2',
  danger: 'bg-deleted text-white hover:bg-deleted/90 shadow-sm',
  success: 'bg-added text-white hover:bg-added/90 shadow-sm',
}
const sizes: Record<Size, string> = {
  sm: 'h-8 px-2.5 text-[13px] gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
  lg: 'h-11 px-5 text-[15px] gap-2',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  loading?: boolean
  icon?: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', loading, icon, className, children, disabled, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-lg font-medium transition-all',
        'active:scale-[.98] disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  )
})

// ---- Badge -------------------------------------------------------------------

type Tone = 'neutral' | 'accent' | 'added' | 'modified' | 'deleted' | 'warn'
const tones: Record<Tone, string> = {
  neutral: 'bg-surface-2 text-muted border-border',
  accent: 'bg-accent-soft text-accent border-accent/20',
  added: 'bg-added-soft text-added border-added/20',
  modified: 'bg-modified-soft text-modified border-modified/20',
  deleted: 'bg-deleted-soft text-deleted border-deleted/20',
  warn: 'bg-warn-soft text-warn border-warn/25',
}

export function Badge({
  tone = 'neutral',
  className,
  children,
  title,
}: {
  tone?: Tone
  className?: string
  children: ReactNode
  title?: string
}) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-none',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export function BranchPill({ name, className, tone = 'neutral' }: { name: string; className?: string; tone?: Tone }) {
  return (
    <span
      className={cn(
        'mono inline-flex max-w-full items-center gap-1 truncate rounded-md border px-1.5 py-0.5 text-xs',
        tones[tone],
        className,
      )}
      title={name}
    >
      <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0 fill-current" aria-hidden>
        <path d="M9.5 3.25a2.25 2.25 0 1 1 3 2.122V6A2.5 2.5 0 0 1 10 8.5H6a1 1 0 0 0-1 1v1.128a2.251 2.251 0 1 1-1.5 0V5.372a2.25 2.25 0 1 1 1.5 0v1.836A2.493 2.493 0 0 1 6 7h4a1 1 0 0 0 1-1v-.628A2.25 2.25 0 0 1 9.5 3.25Zm-6 0a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Zm8.25-.75a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5ZM4.25 12a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Z" />
      </svg>
      <span className="truncate">{name}</span>
    </span>
  )
}

// ---- Misc ----------------------------------------------------------------------

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn('h-4 w-4 animate-spin text-subtle', className)} />
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-md bg-surface-2', className)} />
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode
  title: string
  description?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      {icon && (
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-surface-2 text-muted">
          {icon}
        </div>
      )}
      <h3 className="text-[15px] font-semibold">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Callout({
  tone = 'accent',
  icon,
  title,
  children,
  className,
}: {
  tone?: 'accent' | 'warn' | 'deleted' | 'added'
  icon?: ReactNode
  title?: ReactNode
  children?: ReactNode
  className?: string
}) {
  const t = {
    accent: 'border-accent/25 bg-accent-soft/60 [&_.ic]:text-accent',
    warn: 'border-warn/30 bg-warn-soft [&_.ic]:text-warn',
    deleted: 'border-deleted/30 bg-deleted-soft [&_.ic]:text-deleted',
    added: 'border-added/30 bg-added-soft [&_.ic]:text-added',
  }[tone]
  return (
    <div className={cn('flex gap-2.5 rounded-lg border px-3 py-2.5 text-sm', t, className)}>
      {icon && <span className="ic mt-0.5 shrink-0 [&>svg]:h-4 [&>svg]:w-4">{icon}</span>}
      <div className="min-w-0 flex-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className={cn('text-muted', title && 'mt-0.5')}>{children}</div>}
      </div>
    </div>
  )
}

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  className,
}: {
  open: boolean
  onClose: () => void
  title?: ReactNode
  children: ReactNode
  footer?: ReactNode
  className?: string
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center" role="dialog" aria-modal>
      <div className="absolute inset-0 animate-fade-in bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cn('card relative w-full max-w-lg animate-scale-in shadow-pop', className)}>
        {title && (
          <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
            <h2 className="text-[15px] font-semibold">{title}</h2>
            <button onClick={onClose} className="rounded-md p-1 text-subtle hover:bg-surface-2 hover:text-fg" aria-label="Close">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-border px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function Avatar({ src, name, size = 28 }: { src?: string | null; name: string; size?: number }) {
  if (src) {
    return <img src={src} alt="" width={size} height={size} className="shrink-0 rounded-full bg-surface-2" />
  }
  const initials = name
    .split(/[\s._-]+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  return (
    <span
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className="inline-flex shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent"
    >
      {initials}
    </span>
  )
}

export function Checkbox({
  checked,
  indeterminate,
  onChange,
  disabled,
  label,
}: {
  checked: boolean
  indeterminate?: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
  label: string
}) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      ref={(el) => {
        if (el) el.indeterminate = Boolean(indeterminate)
      }}
      onChange={(e) => onChange(e.target.checked)}
      onClick={(e) => e.stopPropagation()}
      className="h-4 w-4 shrink-0 cursor-pointer rounded border-border-strong accent-[rgb(var(--accent))] disabled:cursor-not-allowed disabled:opacity-40"
    />
  )
}

// ---- Plain-language explanations ---------------------------------------------------

/**
 * A word followed by a small info icon. Hovering, focusing or tapping the icon explains the word.
 * Used to keep Git terms understandable for people who don't use Git daily.
 */
export function Term({ children, tip, className }: { children: ReactNode; tip: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; below: boolean; arrow: number } | null>(null)
  const anchor = useRef<HTMLSpanElement>(null)
  const bubble = useRef<HTMLSpanElement>(null)

  // Shown in a layer above everything, so it is never cut off by the header or a scroll area.
  // It sits above the word, or below it when there is no room above, and always stays on screen.
  useLayoutEffect(() => {
    if (!open) return setPos(null)
    const place = () => {
      const a = anchor.current?.getBoundingClientRect()
      const b = bubble.current?.getBoundingClientRect()
      if (!a || !b) return
      const gap = 8
      const header = 64
      const below = a.top - b.height - gap < header && a.bottom + b.height + gap < window.innerHeight
      const center = a.left + a.width / 2
      const left = Math.min(Math.max(12, center - b.width / 2), window.innerWidth - b.width - 12)
      setPos({ top: below ? a.bottom + gap : a.top - b.height - gap, left, below, arrow: center - left })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open])

  return (
    <span className={cn('inline', className)}>
      {children}
      {/* Keeps the icon on the same line as the last word */}
      <span className="whitespace-nowrap">
        &#8288;
        <span
          ref={anchor}
          tabIndex={0}
          role="button"
          aria-label="What does this mean?"
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => setOpen(false)}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setOpen((o) => !o)
          }}
          className="ml-[0.25em] inline-flex cursor-help items-center align-[-0.1em] text-subtle outline-none transition-colors hover:text-accent focus-visible:text-accent"
        >
          <Info className="h-[0.85em] min-h-[12px] w-[0.85em] min-w-[12px]" strokeWidth={2.25} />
        </span>
      </span>
      {open &&
        createPortal(
          <span
            ref={bubble}
            role="tooltip"
            style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
            className={cn(
              'pointer-events-none fixed z-[80] block w-72 max-w-[calc(100vw-24px)] rounded-xl border border-border bg-surface px-3.5 py-3 text-left text-[13px] font-normal normal-case leading-relaxed tracking-normal text-fg shadow-pop transition-opacity',
              pos ? 'opacity-100' : 'opacity-0',
            )}
          >
            {pos && (
              <span
                className={cn(
                  'absolute h-2.5 w-2.5 rotate-45 border-border bg-surface',
                  pos.below ? '-top-[6px] border-l border-t' : '-bottom-[6px] border-b border-r',
                )}
                style={{ left: Math.min(Math.max(pos.arrow - 5, 12), 288 - 22) }}
              />
            )}
            {tip}
          </span>,
          document.body,
        )}
    </span>
  )
}

/** Numbered circle used by the guided steps. */
export function StepDot({ n, done, active }: { n: number; done?: boolean; active?: boolean }) {
  return (
    <span
      className={cn(
        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors',
        done ? 'bg-added text-white' : active ? 'bg-accent text-accent-fg shadow-[0_0_0_4px_rgb(var(--accent)/0.15)]' : 'bg-surface-2 text-subtle',
      )}
    >
      {done ? (
        <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3.5 8.5l3 3 6-7" />
        </svg>
      ) : (
        n
      )}
    </span>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
  className?: string
}) {
  return (
    <div className={cn('inline-flex rounded-xl border border-border bg-surface-2 p-1', className)} role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'rounded-lg px-3 py-1.5 text-sm transition-colors',
            value === o.value ? 'bg-surface font-medium text-fg shadow-sm' : 'text-muted hover:text-fg',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
