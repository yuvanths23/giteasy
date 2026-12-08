import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CloudUpload,
  ExternalLink,
  FilePen,
  Folder,
  FolderTree,
  History,
  RefreshCw,
  Send,
  Settings2,
} from 'lucide-react'
import { isProtectedBranch, joinRepoPath } from '@shared/rules'
import { guessProject, listProjects } from '@shared/structure'
import type { CommitResult, ExtensionStructure } from '@shared/types'
import { Badge, BranchPill, Button, Callout, EmptyState, Modal, Skeleton, Term } from '@/components/ui'
import { useToast } from '@/components/Toaster'
import { api, type ApiError } from '@/lib/api'
import { GLOSSARY } from '@/lib/glossary'
import { rememberFeature, saveLocalStructure } from '@/lib/local'
import {
  featureApi,
  qk,
  repoApi,
  useConfig,
  useFeatureInfo,
  useHistory,
  usePull,
  useTree,
  type FeatureCtx,
} from '@/lib/queries'
import { useStructure } from '@/lib/useStructure'
import { cn, pluralize, shortSha } from '@/lib/utils'
import { humanizeBranch } from '@/lib/links'
import { ChangesView } from './ChangesView'
import { expandArchives, stripSingleRoot, type CollectResult } from './dropfiles'
import { buildTree } from './FileTree'
import { FilesView } from './FilesView'
import { HistoryView } from './HistoryView'
import { ProjectChooser } from './ProjectChooser'
import { PullRequestView } from './PullRequestView'
import { useStaging } from './staging'
import { StructureSetup, type StructureSaveTarget } from './StructureSetup'
import { UpdateView } from './UpdateView'
import { UploadView, type IngestOptions } from './UploadView'

type Tab = 'upload' | 'review' | 'pr' | 'history'

export function FeaturePage() {
  const { owner = '', repo = '', branch = '' } = useParams()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const tab = (params.get('tab') as Tab) || 'upload'
  // "add": put new files into the project's folders. "update": replace files the branch already has.
  const mode: 'add' | 'update' = params.get('mode') === 'update' ? 'update' : 'add'
  const setParam = useCallback(
    (k: string, v: string | null) =>
      setParams(
        (p) => {
          if (v === null) p.delete(k)
          else p.set(k, v)
          return p
        },
        { replace: true },
      ),
    [setParams],
  )
  const setTab = useCallback((t: Tab) => setParam('tab', t), [setParam])

  const qc = useQueryClient()
  const toast = useToast()
  const config = useConfig()
  const prefix = config.data?.branchPrefix ?? 'feature-'
  const info = useFeatureInfo(owner, repo, branch, params.get('base'))

  const feature: FeatureCtx = useMemo(
    () => ({
      owner,
      repo,
      branch,
      baseBranch: info.data?.baseBranch ?? '',
      featureName: humanizeBranch(branch, prefix),
      repoApi: repoApi(owner, repo),
      api: featureApi(owner, repo, branch),
    }),
    [owner, repo, branch, info.data?.baseBranch, prefix],
  )

  const tree = useTree(feature, Boolean(info.data?.branchExists))
  const [localVersion, setLocalVersion] = useState(0)
  const { structure, source, loading: structureLoading } = useStructure(owner, repo, tree.data, localVersion)
  const history = useHistory(feature)
  const pull = usePull(feature)
  const staging = useStaging(tree.data)

  const [advanced, setAdvanced] = useState(false)
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [targetDir, setTargetDir] = useState('')
  const [extraDirs, setExtraDirs] = useState<string[]>([])
  const [busyDir, setBusyDir] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [committed, setCommitted] = useState<CommitResult | null>(null)
  const [choosingProject, setChoosingProject] = useState(false)
  const [editingStructure, setEditingStructure] = useState(false)
  const [savingStructure, setSavingStructure] = useState(false)

  const dirs = useMemo(() => {
    const d = new Set(staging.index.dirs)
    for (const c of staging.list) {
      const segs = c.path.split('/')
      for (let i = 1; i < segs.length; i++) d.add(segs.slice(0, i).join('/'))
    }
    return d
  }, [staging.index.dirs, staging.list])

  // Folders that exist on the branch: lets the structure editor spot the repository's own layout
  const treeDirs = useMemo(() => [...staging.index.dirs], [staging.index.dirs])

  // ---- Which project? URL first, then the files this branch changed, then the branch name.
  const projectParam = params.get('project')
  const project = useMemo<string | null>(() => {
    if (!structure) return null
    if (structure.layout === 'single') return ''
    if (projectParam) return projectParam
    const fromChanges = guessProject(structure, history.data?.comparison?.files ?? [])
    if (fromChanges) return fromChanges
    const slug = branch.startsWith(prefix) ? branch.slice(prefix.length) : branch
    const known = listProjects(structure, dirs)
    return known.find((p) => slug === p || slug.startsWith(`${p}-`)) ?? null
  }, [structure, projectParam, history.data, branch, prefix, dirs])
  const setProject = (p: string) => {
    setParam('project', p)
    rememberFeature({ owner, repo, branch, project: p })
  }

  useEffect(() => {
    if (info.data?.branchExists) rememberFeature({ owner, repo, branch, project: project || null })
  }, [info.data?.branchExists, owner, repo, branch, project])

  const changeCount = staging.list.length

  // Warn before leaving with unsaved uploads
  useEffect(() => {
    if (!changeCount) return
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [changeCount])

  const root = useMemo(() => buildTree(tree.data?.entries ?? [], staging.changes, extraDirs), [tree.data, staging.changes, extraDirs])

  // ---- Bringing files in ---------------------------------------------------------------
  const ingest = useCallback(
    async (res: Promise<CollectResult> | CollectResult, dir: string, opts: IngestOptions) => {
      setBusyDir(dir)
      try {
        const collected = await res
        const { files: expanded, unpacked } = await expandArchives(collected.files)
        // A single zip is treated like a dropped folder: its contents go into the target.
        const strip = opts.strip || (collected.files.length === 1 && unpacked.length === 1)
        const { files, root: stripped } = strip ? stripSingleRoot(expanded) : { files: expanded, root: null }
        if (files.length === 0 && collected.skippedDirs.length === 0) return
        const s = await staging.addFiles(files, dir, collected.skippedDirs)
        const removed = opts.mirror ? staging.mirrorFolder(dir, new Set(files.map((f) => joinRepoPath(dir, f.path)))) : 0
        const staged = s.added + s.modified + removed
        const parts = [
          s.added && `${s.added} new`,
          s.modified && `${s.modified} updated`,
          removed && `${removed} removed`,
          s.unchanged && `${s.unchanged} unchanged`,
          s.flagged && `${s.flagged} need a look`,
        ].filter(Boolean)
        if (staged > 0) {
          toast({
            kind: s.flagged ? 'info' : 'success',
            title: `${opts.label}: ${pluralize(staged, 'change')} ready`,
            description: [
              stripped && `Contents of “${stripped}” placed in ${dir || 'the repository root'}/`,
              unpacked.length && `Unpacked ${unpacked.join(', ')}`,
              parts.join(' · '),
            ]
              .filter(Boolean)
              .join('\n'),
          })
        } else if (s.unchanged > 0) {
          toast({ kind: 'info', title: 'Already up to date', description: 'Those files are identical to what is on your branch.' })
        }
        if (collected.skippedDirs.length) {
          toast({
            kind: 'info',
            title: `Skipped ${pluralize(collected.skippedDirs.length, 'folder')}`,
            description: `${collected.skippedDirs.slice(0, 3).join(', ')}${collected.skippedDirs.length > 3 ? '…' : ''}: dependency and Git folders are never uploaded.`,
          })
        }
        if (s.rejected.length) {
          toast({
            kind: 'error',
            title: `${pluralize(s.rejected.length, 'file')} not added`,
            description: s.rejected
              .slice(0, 3)
              .map((r) => `${r.path}: ${r.reason}`)
              .join('\n'),
          })
        }
      } catch (e) {
        toast({ kind: 'error', title: 'Could not read those files', description: (e as Error).message })
      } finally {
        setBusyDir(null)
      }
    },
    [staging, toast],
  )

  const onDelete = useCallback(
    (path: string, isDir: boolean) => {
      if (isDir) return setConfirmDelete(path)
      staging.markDeleted(path, false)
      toast({ kind: 'info', title: 'Marked for removal', description: `${path} will be removed when you save.` })
    },
    [staging, toast],
  )

  const onRestore = useCallback(
    (path: string, isDir: boolean) => {
      const paths = isDir ? staging.list.filter((c) => c.path.startsWith(`${path}/`)).map((c) => c.path) : [path]
      staging.unstage(paths)
    },
    [staging],
  )

  const openAdvanced = (dir: string) => {
    setAdvanced(true)
    if (dir) {
      setExtraDirs((x) => [...new Set([...x, dir])])
      setTargetDir(dir)
    }
  }

  const saveStructure = async (s: ExtensionStructure, target: StructureSaveTarget) => {
    if (target === 'local') {
      saveLocalStructure(owner, repo, s)
      setLocalVersion((v) => v + 1)
      setEditingStructure(false)
      toast({ kind: 'success', title: 'Folder structure saved on this browser' })
      return
    }
    setSavingStructure(true)
    try {
      await api(`${feature.api}/structure`, { method: 'POST', body: { structure: s, expectedHeadSha: tree.data?.sha } })
      saveLocalStructure(owner, repo, null)
      await qc.invalidateQueries({ queryKey: qk.feature(owner, repo, branch) })
      setEditingStructure(false)
      toast({ kind: 'success', title: 'Folder structure saved to your branch', description: 'Teammates get it once your feature is merged.' })
    } catch (e) {
      toast({ kind: 'error', title: 'Could not save the folder structure', description: (e as Error).message })
    } finally {
      setSavingStructure(false)
    }
  }

  const onCommitted = (result: CommitResult, paths: string[]) => {
    staging.unstage(paths)
    setSelectedPath(null)
    setCommitted(result)
    qc.invalidateQueries({ queryKey: qk.feature(owner, repo, branch) })
    qc.invalidateQueries({ queryKey: qk.features(owner, repo) })
    qc.invalidateQueries({ queryKey: qk.activity })
  }

  const onCommitError = (e: ApiError) => {
    if (e.code === 'HEAD_MOVED') {
      tree.refetch()
      toast({
        kind: 'error',
        title: 'Someone else saved to this branch',
        description: 'We loaded their changes and kept your uploads. Check them and save again.',
      })
    } else if (e.status === 401) {
      window.location.assign('/login?error=session_expired')
    } else {
      toast({ kind: 'error', title: 'Could not save', description: e.message })
    }
  }

  // ---- Render ------------------------------------------------------------------------------

  if (info.isLoading) {
    return (
      <div className="w-full space-y-4 p-6">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-[55vh] rounded-2xl" />
      </div>
    )
  }
  if (info.isError || !info.data) {
    return (
      <EmptyState
        className="flex-1"
        title="Feature not found"
        description={(info.error as Error)?.message ?? 'It may have been removed.'}
        action={
          <Link to={`/repo/${owner}/${repo}`}>
            <Button>Back to {repo}</Button>
          </Link>
        }
      />
    )
  }

  const isProtected = isProtectedBranch(branch, config.data?.protectedBranches ?? [])
  const ahead = history.data?.comparison?.aheadBy ?? 0
  const pr = pull.data
  const prOpen = pr && pr.state === 'open'
  const isGitHub = info.data.repo.htmlUrl !== '#'
  const needsProject = Boolean(structure && structure.layout === 'projects' && project === null)

  const steps: { key: Tab; label: string; done: boolean; badge?: React.ReactNode }[] = [
    { key: 'upload', label: mode === 'update' ? 'Replace files' : 'Upload files', done: changeCount > 0 || ahead > 0 },
    {
      key: 'review',
      label: 'Review & save',
      done: changeCount === 0 && ahead > 0,
      badge: changeCount > 0 ? <Badge tone="modified">{changeCount}</Badge> : null,
    },
    {
      key: 'pr',
      label: 'Ask for review',
      done: Boolean(pr && (prOpen || pr.merged)),
      badge: pr ? <Badge tone={pr.merged ? 'accent' : prOpen ? 'added' : 'neutral'}>#{pr.number}</Badge> : null,
    },
  ]

  return (
    <div className="flex flex-1 flex-col md:min-h-0">
      {/* Header */}
      <div className="border-b border-border bg-surface/80 backdrop-blur">
        <div className="mx-auto w-full max-w-[1600px] px-4 pt-4 sm:px-6">
          <nav className="flex items-center gap-1 text-xs text-muted">
            <Link to={`/repo/${owner}/${repo}`} className="hover:text-fg">
              {owner}/{repo}
            </Link>
          </nav>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex min-w-0 items-center gap-3">
              <button
                onClick={() =>
                  // Back to wherever you came from (Reviews, Overview…); the repository overview if opened directly
                  (window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(`/repo/${owner}/${repo}`)
                }
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-muted transition hover:border-accent hover:text-accent"
                title="Back"
                aria-label="Back"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <h1 className="truncate text-2xl font-semibold tracking-tight">{feature.featureName}</h1>
            </div>
            <div className="ml-auto flex items-center gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                icon={<RefreshCw className={cn('h-3.5 w-3.5', tree.isFetching && 'animate-spin')} />}
                onClick={() => qc.invalidateQueries({ queryKey: qk.feature(owner, repo, branch) })}
                title="Load the latest version from GitHub"
              >
                <span className="hidden sm:inline">Refresh</span>
              </Button>
              {isGitHub && (
                <a href={`${info.data.repo.htmlUrl}/tree/${branch}`} target="_blank" rel="noreferrer">
                  <Button size="sm" icon={<ExternalLink className="h-3.5 w-3.5" />}>
                    <span className="hidden sm:inline">GitHub</span>
                  </Button>
                </a>
              )}
            </div>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
            {structure?.layout === 'projects' && (
              <button
                onClick={() => setChoosingProject(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 hover:border-accent hover:text-accent"
                title="Change project"
              >
                <Folder className="h-3.5 w-3.5" />
                <Term tip={GLOSSARY.project}>Project</Term>:
                <span className="font-semibold text-fg">{project ?? 'not chosen'}</span>
              </button>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1">
              <Term tip={GLOSSARY.branch}>Branch</Term> <BranchPill name={branch} tone="accent" />
              <span className="text-subtle">from</span>
              <Term tip={GLOSSARY.base}>
                <BranchPill name={feature.baseBranch} />
              </Term>
            </span>
            {history.data?.comparison && (
              <span className="rounded-full border border-border bg-surface px-2.5 py-1">
                {pluralize(ahead, 'save')} so far
                {history.data.comparison.behindBy > 0 && ` · ${feature.baseBranch} has ${history.data.comparison.behindBy} newer`}
              </span>
            )}
            {structure && (
              <button
                onClick={() => setEditingStructure(true)}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 hover:text-accent"
                title="Change the folder structure"
              >
                <Settings2 className="h-3.5 w-3.5" /> {structure.name}
                {source === 'local' && ' (this browser)'}
              </button>
            )}
          </div>

          {/* Guided steps */}
          <div className="mt-3 flex items-center gap-1 overflow-x-auto" role="tablist">
            {steps.map((s, i) => (
              <button
                key={s.key}
                role="tab"
                aria-selected={tab === s.key}
                onClick={() => setTab(s.key)}
                className={cn(
                  'relative flex items-center gap-2 whitespace-nowrap px-3 py-3 text-sm transition-colors',
                  tab === s.key ? 'font-semibold text-fg' : 'text-muted hover:text-fg',
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-semibold',
                    s.done ? 'bg-added text-white' : tab === s.key ? 'bg-accent text-accent-fg' : 'bg-surface-2 text-subtle',
                  )}
                >
                  {s.done ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </span>
                {s.label}
                {s.badge}
                {tab === s.key && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent" />}
              </button>
            ))}
            <span className="mx-1 h-5 w-px bg-border" />
            <button
              role="tab"
              aria-selected={tab === 'history'}
              onClick={() => setTab('history')}
              className={cn(
                'relative flex items-center gap-2 whitespace-nowrap px-3 py-3 text-sm transition-colors',
                tab === 'history' ? 'font-semibold text-fg' : 'text-muted hover:text-fg',
              )}
            >
              <History className="h-4 w-4" /> History
              {tab === 'history' && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent" />}
            </button>

            {/* Step 1 has two jobs, kept apart: adding new files, or updating files the branch already has */}
            {tab === 'upload' && (
              <div className="ml-auto flex shrink-0 items-center rounded-xl border border-border bg-surface-2 p-1" role="radiogroup" aria-label="What are you doing?">
                {(
                  [
                    ['add', CloudUpload, 'Add new files', 'Put new files into the project’s folders'],
                    ['update', FilePen, 'Update existing files', 'Replace files that are already on this branch with new versions'],
                  ] as const
                ).map(([m, Icon, label, tip]) => (
                  <button
                    key={m}
                    role="radio"
                    aria-checked={mode === m}
                    title={tip}
                    onClick={() => setParam('mode', m === 'update' ? 'update' : null)}
                    className={cn(
                      'flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-[13px] transition-colors',
                      mode === m ? 'bg-surface font-medium text-fg shadow-sm' : 'text-muted hover:text-fg',
                    )}
                  >
                    <Icon className={cn('h-3.5 w-3.5', mode === m && (m === 'update' ? 'text-modified' : 'text-accent'))} />
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {!info.data.branchExists ? (
        <div className="w-full p-6">
          <Callout tone="warn" icon={<AlertTriangle />} title={`The branch ${branch} no longer exists`}>
            It was probably deleted after its review was merged. Start a new feature for your next piece of work.
          </Callout>
        </div>
      ) : tree.isError ? (
        <Callout tone="deleted" className="m-6" title="Could not load the repository files">
          {(tree.error as Error).message}
        </Callout>
      ) : tab === 'upload' && mode === 'update' && !tree.isLoading ? (
        <UpdateView
          staging={staging}
          branch={branch}
          dir={params.get('dir') ?? ''}
          setDir={(d) => setParam('dir', d || null)}
          changedFiles={history.data?.comparison?.files ?? []}
          busyDir={busyDir}
          onIngest={ingest}
        />
      ) : tree.isLoading || structureLoading ? (
        <div className="grid w-full gap-4 p-6 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-72 rounded-2xl" />
          ))}
        </div>
      ) : tab === 'upload' ? (
        !structure && !advanced ? (
          <div className="flex-1 overflow-y-auto">
            <div className="w-full p-4 sm:p-6">
              <div className="card p-5 sm:p-6">
                <h2 className="text-lg font-semibold">Set up the folders for this repository</h2>
                <p className="mt-1 text-sm text-muted">
                  Tell us which folders a project has, for example widget, docs and Deluge callback. Each one gets its
                  own upload box, so files always land in the right place.
                </p>
                <div className="mt-6">
                  <StructureSetup busy={savingStructure} onDone={saveStructure} dirs={treeDirs} />
                </div>
              </div>
              <p className="mt-4 text-center text-sm text-muted">
                Or{' '}
                <button className="font-medium text-accent hover:underline" onClick={() => openAdvanced('')}>
                  skip this and use the file browser
                </button>
              </p>
            </div>
          </div>
        ) : needsProject && !advanced ? (
          <div className="flex-1 overflow-y-auto">
            <div className="w-full p-4 sm:p-6">
              <div className="card p-5 sm:p-6">
                <h2 className="text-lg font-semibold">Which project is this feature for?</h2>
                <p className="mb-5 mt-1 text-sm text-muted">Your uploads go into this project’s folders.</p>
                <ProjectChooser structure={structure!} dirs={dirs} value={null} onPick={setProject} />
              </div>
            </div>
          </div>
        ) : advanced || !structure ? (
          <div className="flex min-h-0 flex-1 flex-col">
            {structure && (
              <div className="flex items-center gap-2 border-b border-border bg-surface-2/60 px-4 py-2 text-sm">
                <button onClick={() => setAdvanced(false)} className="flex items-center gap-1.5 font-medium text-accent hover:underline">
                  <ArrowLeft className="h-4 w-4" /> Back to the upload boxes
                </button>
                <span className="text-xs text-muted">· File browser: put files anywhere in the repository</span>
              </div>
            )}
            <FilesView
              repoApi={feature.repoApi}
              root={root}
              staging={staging}
              truncated={Boolean(tree.data?.truncated)}
              selectedPath={selectedPath}
              setSelectedPath={setSelectedPath}
              targetDir={targetDir}
              setTargetDir={setTargetDir}
              addVirtualDir={(d) => setExtraDirs((x) => [...new Set([...x, d])])}
              onIncoming={(res, dir) => ingest(res, dir, { strip: false, mirror: false, label: dir ? `/${dir}` : 'Repository root' })}
              onDelete={onDelete}
              onRestore={onRestore}
              busy={busyDir !== null}
            />
          </div>
        ) : (
          <UploadView
            structure={structure}
            project={project ?? ''}
            staging={staging}
            busyDir={busyDir}
            onIngest={ingest}
            onOpenAdvanced={openAdvanced}
            onEditStructure={() => setEditingStructure(true)}
            onChangeProject={() => setChoosingProject(true)}
          />
        )
      ) : tab === 'review' ? (
        <ChangesView
          feature={feature}
          project={project ?? ''}
          staging={staging}
          headSha={tree.data?.sha}
          isProtected={isProtected}
          onGoToFiles={() => setTab('upload')}
          onCommitted={onCommitted}
          onCommitError={onCommitError}
          onDiscardAll={() => setConfirmDiscard(true)}
        />
      ) : tab === 'pr' ? (
        <PullRequestView feature={feature} onGoToFiles={() => setTab('upload')} />
      ) : (
        <HistoryView feature={feature} />
      )}

      {/* Ready-to-save bar */}
      {tab === 'upload' && changeCount > 0 && (
        <div className="sticky bottom-0 z-20 border-t border-border bg-surface/90 backdrop-blur">
          <div className="flex items-center gap-3 py-3 pl-4 pr-24 sm:pl-6">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-modified-soft text-modified">
              <CloudUpload className="h-[18px] w-[18px]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{pluralize(changeCount, 'change')} ready</p>
              <p className="truncate text-xs text-muted">Not saved yet. Review them, then save to GitHub.</p>
            </div>
            <Button variant="primary" size="lg" onClick={() => setTab('review')}>
              Review &amp; save <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Change project */}
      <Modal open={choosingProject} onClose={() => setChoosingProject(false)} title="Choose the project" className="max-w-2xl">
        {structure && (
          <ProjectChooser
            structure={structure}
            dirs={dirs}
            value={project}
            onPick={(p) => {
              setProject(p)
              setChoosingProject(false)
            }}
          />
        )}
      </Modal>

      {/* Edit structure */}
      <Modal open={editingStructure} onClose={() => setEditingStructure(false)} title="Folder structure" className="max-w-4xl">
        <div className="max-h-[70vh] overflow-y-auto pr-1">
          <StructureSetup initial={structure} busy={savingStructure} onDone={saveStructure} doneLabel="Save structure" dirs={treeDirs} />
        </div>
      </Modal>

      {/* Confirm folder delete */}
      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Remove this folder?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const n = staging.markDeleted(confirmDelete!, true)
                toast({ kind: 'info', title: `${pluralize(n, 'file')} marked for removal`, description: 'Nothing is removed until you save.' })
                setConfirmDelete(null)
              }}
            >
              Mark for removal
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Every file in <code className="mono text-fg">{confirmDelete}</code> will be marked for removal. You can undo this
          in Review &amp; save.
        </p>
      </Modal>

      {/* Confirm discard all */}
      <Modal
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        title="Discard all uploads?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDiscard(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                staging.unstage(staging.list.map((c) => c.path))
                setConfirmDiscard(false)
              }}
            >
              Discard {pluralize(changeCount, 'change')}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">Your unsaved uploads will be dropped. Nothing on GitHub changes.</p>
      </Modal>

      {/* Saved */}
      <Modal open={Boolean(committed)} onClose={() => setCommitted(null)}>
        {committed && (
          <div className="py-2 text-center">
            <span className="mx-auto flex h-16 w-16 animate-scale-in items-center justify-center rounded-full bg-added-soft text-added">
              <Check className="h-8 w-8" strokeWidth={2.5} />
            </span>
            <h2 className="mt-4 text-xl font-semibold">Saved to GitHub</h2>
            <p className="mt-1 text-sm text-muted">
              Your changes are on <BranchPill name={committed.branch} tone="accent" /> as <code className="mono">{shortSha(committed.sha)}</code>
            </p>
            <div className="mono mt-4 inline-flex gap-4 rounded-xl bg-surface-2 px-4 py-2 text-sm">
              <span>{pluralize(committed.filesChanged, 'file')}</span>
              <span className="text-added">+{committed.additions}</span>
              <span className="text-deleted">−{committed.deletions}</span>
            </div>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Button
                variant="ghost"
                onClick={() => {
                  setCommitted(null)
                  setTab('upload')
                }}
              >
                Upload more
              </Button>
              {committed.htmlUrl !== '#' && (
                <a href={committed.htmlUrl} target="_blank" rel="noreferrer">
                  <Button className="w-full" icon={<ExternalLink className="h-4 w-4" />}>
                    View on GitHub
                  </Button>
                </a>
              )}
              <Button
                variant="primary"
                icon={prOpen ? <FolderTree className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                onClick={() => {
                  setCommitted(null)
                  setTab('pr')
                }}
              >
                {prOpen ? `See review #${pr!.number}` : 'Ask for review'}
              </Button>
            </div>
            {prOpen && <p className="mt-3 text-xs text-muted">Your open review was updated with this save automatically.</p>}
          </div>
        )}
      </Modal>
    </div>
  )
}
