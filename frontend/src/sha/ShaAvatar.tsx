import { cn } from '@/lib/utils'

/** Sha's face: a friendly gradient bubble. */
export function ShaAvatar({ size = 32, className, blink }: { size?: number; className?: string; blink?: boolean }) {
  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center rounded-full shadow-sm', className)}
      style={{ width: size, height: size, background: 'linear-gradient(135deg, rgb(var(--accent)) 0%, #9b5cf6 55%, #ec4899 100%)' }}
      aria-hidden
    >
      <svg viewBox="0 0 32 32" width={size * 0.72} height={size * 0.72} fill="none">
        <g style={{ transformBox: 'fill-box', transformOrigin: 'center' }} className={blink ? 'animate-[sha-blink_4s_infinite]' : undefined}>
          <ellipse cx="11.5" cy="13.5" rx="2.1" ry="2.6" fill="white" />
          <ellipse cx="20.5" cy="13.5" rx="2.1" ry="2.6" fill="white" />
        </g>
        <path d="M10.5 19.5c1.6 2.2 3.4 3.2 5.5 3.2s3.9-1 5.5-3.2" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="8" cy="18.5" r="1.4" fill="white" opacity=".35" />
        <circle cx="24" cy="18.5" r="1.4" fill="white" opacity=".35" />
      </svg>
    </span>
  )
}
