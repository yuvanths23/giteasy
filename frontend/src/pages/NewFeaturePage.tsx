import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Folder, FolderPlus, Rocket, X } from 'lucide-react'
import type { ExtensionStructure } from '@shared/types'
import { buildFeatureBranchName, isProtectedBranch, validateBranchName } from '@shared/rules'
import { folderPath, listProjects, projectSlug } from '@shared/structure'
import { BranchPill, Button, Callout, Skeleton, Term } from '@/components/ui'
import { useToast } from '@/components/Toaster'
import { api, ApiError } from '@/lib/api'
import { folderStyle } from '@/lib/folderStyle'
import { GLOSSARY } from '@/lib/glossary'
import { rememberFeature, saveLocalStructure } from '@/lib/local'
import { qk, useBranches, useConfig, useRepoTree } from '@/lib/queries'
import { useStructure } from '@/lib/useStructure'
import { cn } from '@/lib/utils'
import { StructureSetup, type StructureSaveTarget } from './workspace/StructureSetup'
import { featureHref } from './HomePage'

type StepKey = 'base' | 'structure' | 'project' | 'name'

function Question({ title, help, children }: { title: ReactNode; help?: ReactNode; children: ReactNode }) {
  return (
    <div className="animate-slide-up">
      <h2 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{title}</h2>
      {help && <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">{help}</p>}
      <div className="mt-8">{children}</div>
    </div>
  )
}

/** release ──▶ feature-x ──review──▶ release, in pictures. */
function BranchStory({ base, feature }: { base: string; feature: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-subtle">
      <BranchPill name={base || '…'} />
      <span>copy</span>
      <ArrowRight className="h-3 w-3" />
      <BranchPill name={feature} tone="accent" />
      <span>you upload &amp; save</span>
      <ArrowRight className="h-3 w-3" />
      <span>review</span>
      <ArrowRight className="h-3 w-3" />
      <BranchPill name={base || '…'} />
    </div>
  )
}

export function NewFeaturePage() {
  const { owner = '', repo = '' } = useParams()
  const config = useConfig()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()

  const branches = useBranches(owner, repo)
  const [stepIndex, setStepIndex] = useState(0)
  const [base, setBase] = useState('')
  const baseTree = useRepoTree(owner, repo, base || undefined)
  const existing = useStructure(owner, repo, baseTree.data)
  const [pending, setPending] = useState<{ s: ExtensionStructure; target: StructureSaveTarget } | null>(null)
  const [projectMode, setProjectMode] = useState<'existing' | 'new'>('existing')
  const [project, setProject] = useState('')
  const [newProject, setNewProject] = useState('')
  const [featureName, setFeatureName] = useState('')
  const [nameTouched, setNameTouched] = useState(false)

  const prefix = config.data?.branchPrefix ?? 'feature-'
  const protectedList = config.data?.protectedBranches ?? []
  const structure = pending?.s ?? existing.structure
  const needsProject = structure?.layout === 'projects'

  // Steps: the structure question only appears when the repository has none yet.
  const steps: StepKey[] = useMemo(() => {
    const s: StepKey[] = ['base']
    if (!existing.structure || pending) s.push('structure')
    if (!structure || needsProject) s.push('project')
    s.push('name')
    return s
  }, [existing.structure, pending, structure, needsProject])
  const step = steps[Math.min(stepIndex, steps.length - 1)]
  const next = () => setStepIndex((i) => Math.min(i + 1, steps.length - 1))
  const back = () => setStepIndex((i) => Math.max(i - 1, 0))

  useEffect(() => {
    if (!branches.data || base) return
    const names = branches.data.branches.map((b) => b.name)
    const preferred = config.data?.defaultBaseBranch
    setBase(preferred && names.includes(preferred) ? preferred : branches.data.repo.defaultBranch)
  }, [branches.data, base, config.data])

  const dirs = useMemo(() => baseTree.data?.entries.filter((e) => e.type === 'tree').map((e) => e.path) ?? [], [baseTree.data])
  const projects = useMemo(() => (structure ? listProjects(structure, dirs) : []), [structure, dirs])
  useEffect(() => {
    if (structure && needsProject && projects.length === 0) setProjectMode('new')
  }, [structure, needsProject, projects.length])

  const chosenProject = !needsProject ? '' : projectMode === 'existing' ? project : projectSlug(newProject)
  const projectError =
    projectMode === 'new' && newProject.trim() && !chosenProject
      ? 'Use letters or numbers.'
      : projectMode === 'new' && projects.includes(chosenProject)
        ? 'That project already exists. Pick it from the list instead.'
        : null

  useEffect(() => {
    if (!nameTouched && chosenProject) setFeatureName(chosenProject)
  }, [chosenProject, nameTouched])

  const branchNames = useMemo(() => new Set(branches.data?.branches.map((b) => b.name)), [branches.data])
  const generated = buildFeatureBranchName(prefix, featureName)
  const branchError = !featureName.trim()
    ? null
    : !generated
      ? 'Use letters or numbers in the name.'
      : (validateBranchName(generated) ??
        (branchNames.has(generated) ? `“${generated}” already exists. Open it from the repository page, or choose another name.` : null) ??
        (isProtectedBranch(generated, protectedList) ? 'That name is a protected branch.' : null))

  const create = useMutation({
    mutationFn: () =>
      api<{ branch: string }>(`/repos/${owner}/${repo}/features`, {
        method: 'POST',
        body: { baseBranch: base, featureName: featureName.trim(), ...(pending?.target === 'repo' ? { structure: pending.s } : {}) },
      }),
    onSuccess: ({ branch }) => {
      if (pending?.target === 'local') saveLocalStructure(owner, repo, pending.s)
      qc.invalidateQueries({ queryKey: qk.features(owner, repo) })
      qc.invalidateQueries({ queryKey: qk.branches(owner, repo) })
      rememberFeature({ owner, repo, branch, project: chosenProject || null })
      toast({ kind: 'success', title: 'Your feature is ready', description: `${branch} was created from ${base}.` })
      navigate(featureHref(owner, repo, branch, { project: chosenProject || null, base }))
    },
    onError: (e) => {
      if (e instanceof ApiError && e.code === 'BRANCH_EXISTS') qc.invalidateQueries({ queryKey: qk.branches(owner, repo) })
      toast({ kind: 'error', title: 'Could not start the feature', description: (e as Error).message })
    },
  })

  const canCreate = Boolean(base && structure && generated && !branchError && (!needsProject || (chosenProject && !projectError)))
  const baseSha = branches.data?.branches.find((b) => b.name === base)?.sha
  const progress = ((stepIndex + 1) / steps.length) * 100

  // Answers so far, shown as a quiet summary line
  const answers: { label: string; value: ReactNode; step: StepKey }[] = []
  if (stepIndex > 0 && base) answers.push({ label: 'Starts from', value: base, step: 'base' })
  if (structure && steps.indexOf('name') <= stepIndex && structure) answers.push({ label: 'Folders', value: structure.name, step: 'structure' })
  if (chosenProject && steps.indexOf('project') < stepIndex && steps.includes('project')) answers.push({ label: 'Project', value: chosenProject, step: 'project' })

  return (
    <div className="flex flex-1 flex-col">
      {/* Progress */}
      <div className="h-1 w-full bg-surface-2">
        <div className="h-full bg-gradient-to-r from-accent to-[#9b5cf6] transition-all duration-500" style={{ width: `${progress}%` }} />
      </div>

      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted">
            New feature in <span className="font-medium text-fg">{repo}</span> · Step {stepIndex + 1} of {steps.length}
          </span>
          <Link to={`/repo/${owner}/${repo}`} className="flex items-center gap-1 text-muted hover:text-fg" aria-label="Cancel">
            <X className="h-4 w-4" /> Cancel
          </Link>
        </div>

        {answers.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {answers.map((a) => (
              <button
                key={a.label}
                onClick={() => setStepIndex(Math.max(0, steps.indexOf(a.step)))}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs text-muted hover:border-accent hover:text-accent"
                title="Change"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-added" />
                {a.label}: <span className="font-medium text-fg">{a.value}</span>
              </button>
            ))}
          </div>
        )}

        <div className="flex-1 py-10 sm:py-14">
          {step === 'base' && (
            <Question
              title={
                <>
                  Where should your work <span className="text-accent">start</span>?
                </>
              }
              help={
                <>
                  Your feature begins as an exact copy of this <Term tip={GLOSSARY.base}>starting branch</Term>, so you start
                  from the latest approved code. When you’re done, your changes go back into it after a review. Nobody else
                  is affected until then.
                </>
              }
            >
              {branches.isLoading ? (
                <Skeleton className="h-14 rounded-2xl" />
              ) : branches.isError ? (
                <Callout tone="deleted" icon={<AlertCircle />}>
                  {(branches.error as Error).message}
                </Callout>
              ) : (
                <div className="space-y-4">
                  <select className="input h-14 rounded-2xl text-base" value={base} onChange={(e) => setBase(e.target.value)} aria-label="Starting branch">
                    {branches.data?.branches.map((b) => (
                      <option key={b.name} value={b.name}>
                        {b.name}
                        {b.name === config.data?.defaultBaseBranch ? '  (recommended)' : ''}
                      </option>
                    ))}
                  </select>
                  <BranchStory base={base} feature={`${prefix}your-feature`} />
                  {baseSha && (
                    <p className="text-xs text-subtle">
                      Always the latest version (<code className="mono">{baseSha.slice(0, 7)}</code>). No manual “pull” needed.
                    </p>
                  )}
                </div>
              )}
            </Question>
          )}

          {step === 'structure' && (
            <Question
              title="Which folders does a project have?"
              help="This repository doesn’t say yet. Pick a ready-made layout or name your own folders. Each folder gets its own upload box later."
            >
              {baseTree.isLoading || existing.loading ? (
                <Skeleton className="h-40 rounded-2xl" />
              ) : (
                <StructureSetup
                  initial={pending?.s}
                  doneLabel="Continue"
                  onDone={(s, target) => {
                    setPending({ s, target })
                    next()
                  }}
                />
              )}
            </Question>
          )}

          {step === 'project' && structure && (
            <Question
              title={
                <>
                  Which <Term tip={GLOSSARY.project}>project</Term> is this for?
                </>
              }
              help={`Projects are the folders inside ${structure.projectsRoot || 'the repository'}/. Pick one, or start a new one.`}
            >
              <div className="space-y-3">
                {projects.length > 0 && (
                  <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
                    {projects.map((p) => {
                      const on = projectMode === 'existing' && project === p
                      return (
                        <li key={p}>
                          <button
                            onClick={() => {
                              setProjectMode('existing')
                              setProject(p)
                            }}
                            className={cn('flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors', on ? 'bg-accent-soft/60' : 'hover:bg-surface-2')}
                          >
                            <Folder className={cn('h-5 w-5', on ? 'text-accent' : 'text-subtle')} />
                            <span className="flex-1 font-medium">{p}</span>
                            {on && <CheckCircle2 className="h-5 w-5 text-accent" />}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                )}
                <div
                  className={cn(
                    'flex items-center gap-3 rounded-2xl border px-5 py-2',
                    projectMode === 'new' ? 'border-accent bg-accent-soft/30' : 'border-dashed border-border-strong',
                  )}
                >
                  <FolderPlus className="h-5 w-5 shrink-0 text-accent" />
                  <input
                    className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-subtle"
                    placeholder="New project name, e.g. Ticket Sync"
                    value={newProject}
                    onFocus={() => setProjectMode('new')}
                    onChange={(e) => {
                      setProjectMode('new')
                      setNewProject(e.target.value)
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && chosenProject && !projectError && next()}
                  />
                  {projectMode === 'new' && chosenProject && !projectError && (
                    <code className="mono hidden shrink-0 text-xs text-muted sm:block">{chosenProject}/</code>
                  )}
                </div>
                {projectError && <p className="text-sm text-deleted">{projectError}</p>}
              </div>
            </Question>
          )}

          {step === 'name' && (
            <Question title="Give your feature a name" help="A few words about this piece of work. It becomes your branch name.">
              <input
                autoFocus
                className="w-full border-b-2 border-border bg-transparent pb-3 text-2xl font-medium outline-none transition-colors placeholder:text-subtle focus:border-accent sm:text-3xl"
                placeholder="e.g. Ticket sync retry button"
                value={featureName}
                maxLength={80}
                onChange={(e) => {
                  setFeatureName(e.target.value)
                  setNameTouched(true)
                }}
                onKeyDown={(e) => e.key === 'Enter' && canCreate && create.mutate()}
              />
              <div className="mt-5 space-y-3 text-sm">
                <p className="flex flex-wrap items-center gap-2 text-muted">
                  Creates
                  {generated ? <BranchPill name={generated} tone={branchError ? 'deleted' : 'accent'} /> : <span className="mono text-xs">{prefix}…</span>}
                  from <BranchPill name={base} />
                </p>
                {branchError && (
                  <p className="flex items-center gap-1.5 text-deleted">
                    <AlertCircle className="h-4 w-4 shrink-0" /> {branchError}
                  </p>
                )}
                {structure && (
                  <div className="flex flex-wrap gap-1.5">
                    {structure.folders.map((f, i) => {
                      const st = folderStyle(f, i)
                      return (
                        <span key={f.id} className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs', st.tile)}>
                          <st.icon className="h-3.5 w-3.5" />
                          <code className="mono text-[11.5px]">{folderPath(structure, chosenProject || '<project>', f)}/</code>
                        </span>
                      )
                    })}
                  </div>
                )}
              </div>
            </Question>
          )}
        </div>

        {/* Navigation */}
        {step !== 'structure' && (
          <div className="flex items-center justify-between border-t border-border pt-6">
            {stepIndex > 0 ? (
              <Button variant="ghost" size="lg" icon={<ArrowLeft className="h-4 w-4" />} onClick={back}>
                Back
              </Button>
            ) : (
              <span />
            )}
            {step === 'name' ? (
              <Button
                variant="primary"
                size="lg"
                className="h-12 px-6 text-base shadow-pop"
                icon={<Rocket className="h-5 w-5" />}
                disabled={!canCreate}
                loading={create.isPending}
                onClick={() => create.mutate()}
              >
                Create my feature
              </Button>
            ) : (
              <Button
                variant="primary"
                size="lg"
                className="h-12 px-6 text-base"
                disabled={(step === 'base' && (!base || existing.loading)) || (step === 'project' && (!chosenProject || Boolean(projectError)))}
                onClick={next}
              >
                Continue <ArrowRight className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}
        {step === 'structure' && stepIndex > 0 && (
          <div className="border-t border-border pt-6">
            <Button variant="ghost" size="lg" icon={<ArrowLeft className="h-4 w-4" />} onClick={back}>
              Back
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
