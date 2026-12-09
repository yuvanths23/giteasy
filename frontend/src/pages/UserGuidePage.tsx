import { useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { BookOpen, Expand, Lightbulb, LifeBuoy, X } from 'lucide-react'
import { Button } from '@/components/ui'
import { useConfig } from '@/lib/queries'
import { cn } from '@/lib/utils'

interface Step {
  id: string
  title: string
  body: ReactNode
  points?: ReactNode[]
  tip?: ReactNode
  shots: { src: string; alt: string }[]
}

/** A screenshot that opens full size when clicked. */
function Shot({ src, alt, onOpen }: { src: string; alt: string; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="group relative block w-full overflow-hidden rounded-xl border border-border bg-surface-2 text-left shadow-card transition hover:border-accent/50"
      aria-label={`Enlarge: ${alt}`}
    >
      <img src={src} alt={alt} loading="lazy" className="block w-full" />
      <span className="absolute right-2 top-2 flex items-center gap-1 rounded-md bg-black/60 px-2 py-1 text-[11px] text-white opacity-0 transition group-hover:opacity-100">
        <Expand className="h-3 w-3" /> Enlarge
      </span>
    </button>
  )
}

/**
 * The user guide: how to upload an extension, step by step, with screenshots.
 * The screenshots live in frontend/public/guide and are also used by docs/USER_GUIDE.md.
 */
export function UserGuidePage() {
  const { owner, repo } = useParams()
  const config = useConfig()
  const [big, setBig] = useState<{ src: string; alt: string } | null>(null)
  const base = config.data?.defaultBaseBranch ?? 'release'
  const prefix = config.data?.branchPrefix ?? 'feature-'
  const inRepo = owner && repo ? `/repo/${owner}/${repo}` : null

  const steps: Step[] = [
    {
      id: 'sign-in',
      title: 'Sign in with GitHub',
      body: 'Open the site and click Continue with GitHub. GitHub asks you once to allow access; click Authorize. You are then brought back here.',
      tip: 'There is no separate password. You use your normal GitHub account.',
      shots: [{ src: '/guide/01-sign-in.webp', alt: 'The sign-in page with the Continue with GitHub button' }],
    },
    {
      id: 'repository',
      title: 'Choose your repository',
      body: 'Repositories is the first section of the left menu. It lists every repository your GitHub account can use, and the one you are in is highlighted. Click the one your team keeps its extensions in. If the list is long, type part of a name in the box above it, or click Show all. Click the star next to a repository to pin it to the top. Click the Repositories title to fold the list away; the repository you are in stays visible. Next time, Git-easy opens your last repository straight away.',
      shots: [{ src: '/guide/02-repositories.webp', alt: 'The Repositories section at the top of the left menu' }],
    },
    {
      id: 'start',
      title: 'Start a new feature',
      body: (
        <>
          On the repository’s <b>Overview</b>, click <b>Start a new feature</b>. A feature is your own private copy of the code
          (a branch), so nothing you do affects anyone else until it is reviewed.
        </>
      ),
      points: [
        <>New extension or new work → <b>Start a new feature</b>.</>,
        <>Continuing earlier work, or fixing review comments → <b>Upload new files</b> or <b>Update existing files</b> (see “Coming back later” below).</>,
      ],
      shots: [{ src: '/guide/03-overview.webp', alt: 'The repository overview with the Start a new feature tile' }],
    },
    {
      id: 'base',
      title: 'Keep the starting branch',
      body: (
        <>
          Your feature starts as an exact copy of the starting branch. Keep the recommended one (<b>{base}</b>) unless your
          lead told you otherwise. It’s the first row of the <b>New feature</b> form.
        </>
      ),
      shots: [{ src: '/guide/04-starting-branch.webp', alt: 'Choosing the starting branch' }],
    },
    {
      id: 'folders',
      title: 'First time only: choose the folders',
      body: 'If nobody has set up this repository yet, you are asked which folders every extension has. For SDP extensions, pick “SDP extension” (Extension widget, Docs and Deluge callback), keep “Save it in the repository” so the whole team shares it, then click Use this structure. Each folder gets its own upload box later.',
      tip: 'Once it is set up, this row just shows the folders, so you will usually skip straight past it.',
      shots: [{ src: '/guide/14-folder-structure.webp', alt: 'Choosing the folder structure for a repository' }],
    },
    {
      id: 'project',
      title: 'Choose the extension (project)',
      body: 'Under Project, keep “Existing project” and pick the extension you are working on. For a brand-new extension, choose “New project” and type its name.',
      shots: [{ src: '/guide/05-project.webp', alt: 'Choosing or creating a project' }],
    },
    {
      id: 'name',
      title: 'Name your feature',
      body: (
        <>
          Write a short name for the work, like “SLA timer widget”. The app turns it into the branch name (
          <code className="mono text-[12px]">{prefix}…</code>). Click <b>Create feature</b>.
        </>
      ),
      shots: [{ src: '/guide/06-name.webp', alt: 'Naming the feature' }],
    },
    {
      id: 'upload',
      title: 'Upload each folder into its box',
      body: 'Your feature opens with one box per folder. For each box, click Choose folder and pick that folder on your computer, or drag it onto the box.',
      points: [
        'Picking your widget folder fills the Extension widget box, the docs folder fills Docs, and so on.',
        '.zip files are unpacked for you.',
        'Secrets, keys and .env files are blocked; node_modules is skipped.',
        'Use Replace the whole folder if you also want to remove files that are no longer in your upload.',
      ],
      shots: [
        { src: '/guide/07-upload-boxes.webp', alt: 'The upload boxes, one per folder' },
        { src: '/guide/08-uploaded.webp', alt: 'Files added to the boxes' },
      ],
    },
    {
      id: 'save',
      title: 'Review and save to GitHub',
      body: 'Click Review & save. You see every new, updated and removed file; click a file to compare it line by line, and untick anything you don’t want. Write one line about what you changed, then click Save to GitHub.',
      tip: 'You can save as often as you like. Every save is kept in the history, so nothing is lost.',
      shots: [
        { src: '/guide/09-review.webp', alt: 'Checking the changes before saving' },
        { src: '/guide/10-saved.webp', alt: 'Saved to GitHub' },
      ],
    },
    {
      id: 'review',
      title: 'Ask a teammate to review',
      body: (
        <>
          Click <b>Ask for review</b>, pick one or more reviewers and click <b>Send</b>. Once they approve, your work is merged
          into <b>{base}</b>. You can follow the status on the Overview board and under <b>Reviews</b>.
        </>
      ),
      shots: [
        { src: '/guide/11-ask-review.webp', alt: 'Choosing reviewers' },
        { src: '/guide/12-in-review.webp', alt: 'The feature waiting for review' },
      ],
    },
    {
      id: 'later',
      title: 'Coming back later, or fixing review comments',
      body: (
        <>
          Go to <b>Update existing files</b> in the left menu (or click your feature under <b>My features</b>) and
          choose your feature. Open the folder that holds the files, then drop your corrected folder or click <b>Replace</b>{' '}
          next to a single file. Each file shows <b>Will be updated</b>, so you can check before saving. The save is added to
          the same review automatically. There is no need to send it again. To add brand-new files instead, use{' '}
          <b>Upload new files</b>.
        </>
      ),
      shots: [{ src: '/guide/13-upload-to-branch.webp', alt: 'Choosing an existing branch to upload to' }],
    },
  ]

  return (
    <div className="w-full px-4 pb-20 pt-8 sm:px-8">
      <div className="lg:grid lg:grid-cols-[1fr_220px] lg:gap-10">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-medium text-accent">
            <BookOpen className="h-4 w-4" /> User guide
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">How to upload an extension</h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted">
            Eleven short steps, from signing in to getting your work reviewed. No Git commands and nothing to install. Click
            any picture to see it bigger.
          </p>

          <ol className="mt-10 space-y-14">
            {steps.map((s, i) => (
              <li key={s.id} id={s.id} className="scroll-mt-6">
                <div className="flex items-start gap-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-fg">
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="pt-1 text-xl font-semibold">{s.title}</h2>
                    <p className="mt-2 text-[15px] leading-relaxed text-muted">{s.body}</p>
                    {s.points && (
                      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted marker:text-accent">
                        {s.points.map((p, j) => (
                          <li key={j}>{p}</li>
                        ))}
                      </ul>
                    )}
                    {s.tip && (
                      <p className="mt-3 flex gap-2 rounded-lg border border-warn/25 bg-warn-soft/50 px-3 py-2 text-sm text-muted">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
                        <span>{s.tip}</span>
                      </p>
                    )}
                    <div className={cn('mt-4 grid gap-3', s.shots.length > 1 && 'md:grid-cols-2')}>
                      {s.shots.map((sh) => (
                        <Shot key={sh.src} {...sh} onOpen={() => setBig(sh)} />
                      ))}
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-14 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-5">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Ready?</p>
              <p className="text-sm text-muted">Still unsure about something? Ask Riyu (bottom right) or read Help.</p>
            </div>
            <Link to={inRepo ? `${inRepo}/help` : '/help'}>
              <Button variant="secondary" icon={<LifeBuoy className="h-4 w-4" />}>
                Help & questions
              </Button>
            </Link>
            <Link to={inRepo ? `${inRepo}/new` : '/'} state={inRepo ? undefined : { pickRepo: true }}>
              <Button variant="primary">
                {inRepo ? 'Start a new feature' : 'Choose a repository'}
              </Button>
            </Link>
          </div>
        </div>

        {/* Contents */}
        <nav className="hidden lg:block">
          <div className="sticky top-6">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-subtle">Steps</p>
            <ol className="mt-2 space-y-0.5 border-l border-border">
              {steps.map((s, i) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    onClick={(e) => {
                      e.preventDefault()
                      document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth' })
                    }}
                    className="-ml-px block border-l border-transparent py-1 pl-3 text-[13px] text-muted hover:border-accent hover:text-fg"
                  >
                    {i + 1}. {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </nav>
      </div>

      {big && (
        <div
          className="fixed inset-0 z-[90] flex animate-fade-in items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setBig(null)}
          role="dialog"
          aria-label={big.alt}
        >
          <button className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
          <img src={big.src} alt={big.alt} className="max-h-full max-w-full rounded-lg shadow-2xl" />
        </div>
      )}
    </div>
  )
}
