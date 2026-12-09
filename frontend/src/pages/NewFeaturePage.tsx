import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { AlertCircle, ArrowLeft, ArrowRight, Folder, FolderPlus } from 'lucide-react'
import type { ExtensionStructure } from '@shared/types'
import { buildFeatureBranchName, isProtectedBranch, validateBranchName } from '@shared/rules'
import { folderPath, listProjects, projectSlug } from '@shared/structure'
import { BranchPill, Button, Callout, PageHeader, Segmented, Skeleton, Term } from '@/components/ui'
import { Select } from '@/components/Select'
import { useToast } from '@/components/Toaster'
import { api, ApiError } from '@/lib/api'
import { folderStyle } from '@/lib/folderStyle'
import { GLOSSARY } from '@/lib/glossary'
import { rememberFeature, saveLocalStructure } from '@/lib/local'
import { qk, useBranches, useConfig, useRepoTree } from '@/lib/queries'
import { useStructure } from '@/lib/useStructure'
import { cn } from '@/lib/utils'
import { StructureSetup, type StructureSaveTarget } from './workspace/StructureSetup'
import { featureHref } from '@/lib/links'

/** One row of the form: what it is on the left, the control on the right. */
function Field({ label, help, children }: { label: ReactNode; help?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-3 px-5 py-6 sm:px-7 lg:grid-cols-[260px_minmax(0,1fr)]">
      <div>
        <h2 className="text-[15px] font-semibold">{label}</h2>
        {help && <p className="mt-1 text-[13px] leading-relaxed text-muted">{help}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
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

/** Start a feature: one form with every choice on screen at once. */
export function NewFeaturePage() {
  const { owner = '', repo = '' } = useParams()
  const config = useConfig()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()

  const branches = useBranches(owner, repo)
  const [base, setBase] = useState('')
  const baseTree = useRepoTree(owner, repo, base || undefined)
  const existing = useStructure(owner, repo, baseTree.data)
  const [pending, setPending] = useState<{ s: ExtensionStructure; target: StructureSaveTarget } | null>(null)
  const [editingStructure, setEditingStructure] = useState(false)
  const [projectMode, setProjectMode] = useState<'existing' | 'new'>('existing')
  const [project, setProject] = useState('')
  const [newProject, setNewProject] = useState('')
  const [featureName, setFeatureName] = useState('')
  const [nameTouched, setNameTouched] = useState(false)

  const prefix = config.data?.branchPrefix ?? 'feature-'
  const protectedList = config.data?.protectedBranches ?? []
  const structure = pending?.s ?? existing.structure
  const needsProject = structure?.layout === 'projects'
  const settingUpStructure = !existing.loading && !baseTree.isLoading && (!structure || editingStructure)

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

  const canCreate = Boolean(
    base && structure && !settingUpStructure && generated && !branchError && (!needsProject || (chosenProject && !projectError)),
  )
  const baseSha = branches.data?.branches.find((b) => b.name === base)?.sha
  // What still stops the form from being sent, said plainly next to the button
  const missing = !base
    ? 'Choose a starting branch.'
    : settingUpStructure
      ? 'Set up the folder structure first.'
      : needsProject && !chosenProject
        ? 'Choose a project.'
        : !generated
          ? 'Give your feature a name.'
          : null

  return (
    <div className="w-full px-4 pb-16 pt-8 sm:px-8">
      <div className="flex items-center gap-3">
        <button
          onClick={() => navigate(`/repo/${owner}/${repo}`)}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-muted transition hover:border-accent hover:text-accent"
          title={`Back to ${repo}`}
          aria-label="Back"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <PageHeader
          title="New feature"
          info={
            <>
              A feature is your own copy of the code to work in. Nothing reaches the starting branch until a teammate approves
              your review.
            </>
          }
        />
      </div>

      <div className="card mt-6 divide-y divide-border">
        {/* Starting branch */}
        <Field
          label={<Term tip={GLOSSARY.base}>Starting branch</Term>}
          help="Your feature starts as an exact copy of this branch, and goes back into it after review."
        >
          {branches.isLoading ? (
            <Skeleton className="h-11 rounded-xl" />
          ) : branches.isError ? (
            <Callout tone="deleted" icon={<AlertCircle />}>
              {(branches.error as Error).message}
            </Callout>
          ) : (
            <div className="space-y-3">
              <Select
                value={base}
                onChange={(b) => {
                  setBase(b)
                  setPending(null)
                  setEditingStructure(false)
                }}
                aria-label="Starting branch"
                className="max-w-xl"
                options={(branches.data?.branches ?? []).map((b) => ({
                  value: b.name,
                  label: b.name,
                  hint: b.name === config.data?.defaultBaseBranch ? 'recommended' : undefined,
                }))}
              />
              <BranchStory base={base} feature={generated || `${prefix}your-feature`} />
              {baseSha && (
                <p className="text-xs text-subtle">
                  Always the latest version (<code className="mono">{baseSha.slice(0, 7)}</code>). No manual “pull” needed.
                </p>
              )}
            </div>
          )}
        </Field>

        {/* Folder structure: set up here when the repository has none yet */}
        <Field
          label={<Term tip={GLOSSARY.structure}>Folder structure</Term>}
          help="The folders every project has. Each one gets its own upload box later."
        >
          {baseTree.isLoading || existing.loading ? (
            <Skeleton className="h-11 rounded-xl" />
          ) : settingUpStructure ? (
            <StructureSetup
              initial={pending?.s ?? existing.structure ?? undefined}
              dirs={dirs}
              doneLabel="Use this structure"
              onCancel={structure ? () => setEditingStructure(false) : undefined}
              onDone={(s, target) => {
                setPending({ s, target })
                setEditingStructure(false)
              }}
            />
          ) : (
            structure && (
              <div className="flex flex-wrap items-center gap-2">
                {structure.folders.map((f, i) => {
                  const st = folderStyle(f, i)
                  return (
                    <span key={f.id} className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', st.tile)}>
                      <st.icon className="h-3.5 w-3.5" /> {f.label}
                    </span>
                  )
                })}
                <Button size="sm" variant="ghost" onClick={() => setEditingStructure(true)}>
                  Change
                </Button>
              </div>
            )
          )}
        </Field>

        {/* Project */}
        {needsProject && structure && !settingUpStructure && (
          <Field
            label={<Term tip={GLOSSARY.project}>Project</Term>}
            help={`The folder inside ${structure.projectsRoot || 'the repository'}/ that this work is for.`}
          >
            <div className="space-y-3">
              {projects.length > 0 && (
                <Segmented
                  value={projectMode}
                  onChange={setProjectMode}
                  options={[
                    { value: 'existing', label: 'Existing project' },
                    { value: 'new', label: 'New project' },
                  ]}
                />
              )}
              {projectMode === 'existing' && projects.length > 0 ? (
                <Select
                  value={project}
                  onChange={setProject}
                  placeholder="Choose a project…"
                  aria-label="Project"
                  className="max-w-xl"
                  options={projects.map((p) => ({ value: p, label: p, icon: <Folder className="h-4 w-4 text-subtle" /> }))}
                />
              ) : (
                <div className="max-w-xl">
                  <label className="flex h-11 items-center gap-2.5 rounded-xl border border-border bg-surface px-3.5 focus-within:border-accent">
                    <FolderPlus className="h-4 w-4 shrink-0 text-accent" />
                    <input
                      className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle"
                      placeholder="New project name, e.g. Ticket Sync"
                      value={newProject}
                      onChange={(e) => setNewProject(e.target.value)}
                    />
                    {chosenProject && !projectError && <code className="mono shrink-0 text-xs text-muted">{chosenProject}/</code>}
                  </label>
                  {projectError && <p className="mt-2 text-sm text-deleted">{projectError}</p>}
                </div>
              )}
            </div>
          </Field>
        )}

        {/* Name */}
        <Field label="Feature name" help="A few words about this piece of work. It becomes the branch name.">
          <div className="max-w-xl space-y-3">
            <input
              className="input h-11 text-[15px]"
              placeholder="e.g. Ticket sync retry button"
              value={featureName}
              maxLength={80}
              onChange={(e) => {
                setFeatureName(e.target.value)
                setNameTouched(true)
              }}
              onKeyDown={(e) => e.key === 'Enter' && canCreate && create.mutate()}
            />
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
              Creates
              {generated ? <BranchPill name={generated} tone={branchError ? 'deleted' : 'accent'} /> : <span className="mono text-xs">{prefix}…</span>}
              from <BranchPill name={base || '…'} />
            </p>
            {branchError && (
              <p className="flex items-center gap-1.5 text-sm text-deleted">
                <AlertCircle className="h-4 w-4 shrink-0" /> {branchError}
              </p>
            )}
            {structure && !settingUpStructure && (!needsProject || chosenProject) && (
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
        </Field>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 px-5 py-4 sm:px-7">
          {missing && <p className="mr-auto text-[13px] text-subtle">{missing}</p>}
          <Button variant="secondary" onClick={() => navigate(`/repo/${owner}/${repo}`)}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!canCreate} loading={create.isPending} onClick={() => create.mutate()}>
            Create feature
          </Button>
        </div>
      </div>
    </div>
  )
}
