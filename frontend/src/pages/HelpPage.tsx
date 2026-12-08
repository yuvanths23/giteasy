import { Link } from 'react-router-dom'
import {
  BookOpen,
  CheckCircle2,
  CloudUpload,
  FileSearch,
  FolderGit2,
  FolderTree,
  LogIn,
  RefreshCcw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react'
import { Button } from '@/components/ui'
import { GLOSSARY } from '@/lib/glossary'
import { useConfig } from '@/lib/queries'

export function HelpPage() {
  const config = useConfig()
  const base = config.data?.defaultBaseBranch ?? 'release'
  const prefix = config.data?.branchPrefix ?? 'feature-'

  const steps = [
    { icon: LogIn, title: 'Sign in with GitHub', text: 'You approve access on GitHub’s own page. This app never sees your password, and it can only do what your GitHub account is allowed to do.', cmd: null },
    { icon: FolderGit2, title: 'Choose a repository', text: 'Pick the repository your team works in. You’ll see your own features and everyone else’s.', cmd: null },
    {
      icon: Sparkles,
      title: 'Start a feature',
      text: `Choose the starting branch (usually ${base}), the project, and a name. The app creates ${prefix}<name> as a fresh copy of ${base}.`,
      cmd: `git checkout ${base} && git pull && git checkout -b ${prefix}<name>`,
    },
    {
      icon: CloudUpload,
      title: 'Upload into the right boxes',
      text: 'Each folder of your project (widget, docs, Deluge callback…) has its own box. Choose the folder on your computer or drag it in. Zips are unpacked automatically.',
      cmd: 'cp -r ~/my-widget/* extensions/<project>/widget/',
    },
    {
      icon: FileSearch,
      title: 'Review & save',
      text: 'Check every new, updated and removed file, with a line-by-line comparison. Then describe the change and save it to GitHub in one click.',
      cmd: 'git add … && git commit -m "…" && git push',
    },
    { icon: RefreshCcw, title: 'Come back any day', text: 'Open the same feature from the repository page and keep uploading and saving. Every save goes to your branch.', cmd: null },
    {
      icon: Send,
      title: 'Ask for review',
      text: `Pick reviewers from the repository’s collaborators. Once they approve, your work is merged into ${base}. Review fixes are just more uploads on the same feature.`,
      cmd: null,
    },
  ]

  const faq = [
    {
      q: 'Why do I choose a starting branch?',
      a: `Your feature branch starts as a copy of it, so you always begin from the latest approved code. When your feature is reviewed it goes back into that same branch. For most work, keep the recommended ${base}.`,
    },
    {
      q: 'Where is my data stored?',
      a: 'Only in Git. The app has no database: your branches, files, saves, reviews and activity are read live from GitHub. Your sign-in is kept in an encrypted cookie in your browser, and the folder structure is a small file (.extflow.json) in the repository.',
    },
    {
      q: 'Is this only for SDP extensions?',
      a: 'No. SDP extensions (widget, docs, Deluge callback) are a ready-made preset, but you can define any folders you like, or skip the boxes and use the file browser to put files anywhere.',
    },
    {
      q: 'Can I push straight to main or release?',
      a: `No, on purpose. ${(config.data?.protectedBranches ?? ['main', 'release']).join(', ')} are protected. Work goes to your feature branch and reaches ${base} through a review, which is your team’s process.`,
    },
  ]

  return (
    <div className="w-full px-4 py-8 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Help: how it works</h1>
      <p className="mt-1.5 text-[15px] text-muted">
        Your team’s workflow (feature branch → review → {base}) without typing a single Git command.
      </p>
      <Link
        to="../guide"
        relative="path"
        className="mt-5 flex items-center gap-3 rounded-xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm transition hover:border-accent"
      >
        <BookOpen className="h-5 w-5 shrink-0 text-accent" />
        <span className="flex-1">
          <span className="font-medium text-fg">New here?</span>{' '}
          <span className="text-muted">The user guide shows how to upload an extension, step by step, with pictures.</span>
        </span>
        <span className="font-medium text-accent">Open →</span>
      </Link>

      <ol className="relative mt-8 space-y-6 before:absolute before:bottom-4 before:left-[19px] before:top-4 before:w-px before:bg-border">
        {steps.map((s, i) => (
          <li key={s.title} className="relative flex gap-4">
            <span className="relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-accent shadow-card">
              <s.icon className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0 flex-1 pt-1.5">
              <h2 className="text-[15px] font-semibold">
                <span className="mr-1.5 text-subtle">{i + 1}.</span>
                {s.title}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-muted">{s.text}</p>
              {s.cmd && (
                <p className="mt-2 text-xs text-subtle">
                  Instead of: <code className="mono rounded bg-surface-2 px-1.5 py-0.5 text-[11.5px]">{s.cmd}</code>
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>

      <section className="mt-12">
        <h2 className="text-lg font-semibold">Common questions</h2>
        <div className="mt-3 space-y-2">
          {faq.map((f) => (
            <details key={f.q} className="card group p-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium">
                {f.q}
                <span className="text-subtle transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <FolderTree className="h-5 w-5 text-accent" /> Git words, in plain language
        </h2>
        <dl className="card mt-3 divide-y divide-border">
          {(
            [
              ['Repository', GLOSSARY.repository],
              ['Branch', GLOSSARY.branch],
              ['Starting (base) branch', GLOSSARY.base],
              ['Feature branch', GLOSSARY.feature],
              ['Project', GLOSSARY.project],
              ['Folder structure', GLOSSARY.structure],
              ['Save (commit & push)', GLOSSARY.save],
              ['Review (pull request)', GLOSSARY.review],
            ] as const
          ).map(([t, d]) => (
            <div key={t} className="grid gap-1 px-5 py-3.5 sm:grid-cols-[180px_1fr] sm:gap-4">
              <dt className="text-sm font-medium">{t}</dt>
              <dd className="text-sm leading-relaxed text-muted">{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="card mt-10 p-5">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold">
          <ShieldCheck className="h-5 w-5 text-added" /> Built-in safety
        </h2>
        <ul className="mt-3 space-y-2 text-sm text-muted">
          {[
            'Secrets, private keys, certificates and .env files are blocked. node_modules is never uploaded.',
            'Build output, logs and temp files are flagged and left unticked unless you include them.',
            'If a teammate saves to the same branch at the same time, nothing is overwritten. You’re asked to check again.',
            'Every action uses your own GitHub permissions. Sign-out also revokes the app’s access token.',
          ].map((t) => (
            <li key={t} className="flex gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-added" />
              {t}
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-8 flex justify-center">
        <Link to="/" state={{ pickRepo: true }}>
          <Button variant="primary" size="lg" icon={<FolderGit2 className="h-[18px] w-[18px]" />}>
            Choose a repository
          </Button>
        </Link>
      </div>
    </div>
  )
}
