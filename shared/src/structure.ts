/**
 * Extension folder structure: which folders an extension project has
 * (e.g. widget, docs, deluge callback) and where projects live.
 *
 * The structure is stored in the repository as STRUCTURE_FILE, so it is shared
 * by everyone on the team and versioned with the code. No database involved.
 */
import type { ExtensionStructure, StructureFolder } from './types'
import { joinRepoPath, normalizeRepoPath, slugifyFeatureName, validateRepoPath } from './rules'

export const STRUCTURE_FILE = '.extflow.json'

export interface StructurePreset {
  id: string
  title: string
  description: string
  structure: ExtensionStructure
}

export const STRUCTURE_PRESETS: StructurePreset[] = [
  {
    id: 'sdp',
    title: 'SDP extension',
    description: 'Widget, docs and Deluge callback code, with one folder per extension.',
    structure: {
      version: 1,
      name: 'SDP extension',
      layout: 'projects',
      projectsRoot: 'extensions',
      folders: [
        { id: 'widget', label: 'Extension widget', path: 'widget', hint: 'The widget app: plugin-manifest.json, HTML, JS, CSS and images.' },
        { id: 'docs', label: 'Docs', path: 'docs', hint: 'README, setup guide, screenshots and release notes.' },
        { id: 'deluge', label: 'Deluge callback', path: 'deluge-callback', hint: 'Deluge scripts and callback functions (.dg, .ds).' },
      ],
    },
  },
  {
    id: 'web',
    title: 'Web app / service',
    description: 'Source, assets and docs in one repository.',
    structure: {
      version: 1,
      name: 'Web app',
      layout: 'single',
      projectsRoot: '',
      folders: [
        { id: 'src', label: 'Source code', path: 'src' },
        { id: 'assets', label: 'Assets', path: 'public' },
        { id: 'docs', label: 'Docs', path: 'docs' },
      ],
    },
  },
  {
    id: 'custom',
    title: 'Define my own',
    description: 'Name your own folders, for any kind of project.',
    structure: {
      version: 1,
      name: 'Custom',
      layout: 'projects',
      projectsRoot: '',
      folders: [{ id: 'files', label: 'Files', path: 'files' }],
    },
  },
]

export const MAX_STRUCTURE_FOLDERS = 12

/** Validate a structure. Returns an error message, or null when valid. */
export function validateStructure(s: ExtensionStructure): string | null {
  if (!s || s.version !== 1) return 'Unsupported structure version.'
  if (!s.name?.trim()) return 'Give the structure a name.'
  if (s.layout !== 'projects' && s.layout !== 'single') return 'Unknown layout.'
  const root = normalizeRepoPath(s.projectsRoot ?? '')
  if (root && validateRepoPath(root)) return `Projects folder: ${validateRepoPath(root)}`
  if (!Array.isArray(s.folders) || s.folders.length === 0) return 'Add at least one folder.'
  if (s.folders.length > MAX_STRUCTURE_FOLDERS) return `Use at most ${MAX_STRUCTURE_FOLDERS} folders.`
  const ids = new Set<string>()
  const paths = new Set<string>()
  for (const f of s.folders) {
    if (!f.label?.trim()) return 'Every folder needs a name.'
    const p = normalizeRepoPath(f.path ?? '')
    if (!p) return `“${f.label}” needs a folder path.`
    const err = validateRepoPath(p)
    if (err) return `“${f.label}”: ${err}`
    if (paths.has(p.toLowerCase())) return `Two folders use the path “${p}”.`
    if (ids.has(f.id)) return `Duplicate folder id “${f.id}”.`
    ids.add(f.id)
    paths.add(p.toLowerCase())
  }
  return null
}

/** Parse STRUCTURE_FILE content. Returns null if it is missing or invalid. */
export function parseStructure(text: string | null | undefined): ExtensionStructure | null {
  if (!text) return null
  try {
    const raw = JSON.parse(text) as Partial<ExtensionStructure>
    const s: ExtensionStructure = {
      version: 1,
      name: String(raw.name ?? 'Extension'),
      layout: raw.layout === 'single' ? 'single' : 'projects',
      projectsRoot: normalizeRepoPath(String(raw.projectsRoot ?? '')),
      folders: (Array.isArray(raw.folders) ? raw.folders : []).map((f: Partial<StructureFolder>, i: number) => ({
        id: String(f.id ?? `folder-${i + 1}`),
        label: String(f.label ?? f.path ?? `Folder ${i + 1}`),
        path: normalizeRepoPath(String(f.path ?? '')),
        ...(f.hint ? { hint: String(f.hint) } : {}),
      })),
    }
    return validateStructure(s) ? null : s
  } catch {
    return null
  }
}

export function serializeStructure(s: ExtensionStructure): string {
  return `${JSON.stringify(s, null, 2)}\n`
}

/** Make a folder id from a label ("Deluge callback" -> "deluge-callback"). */
export function folderIdFromLabel(label: string): string {
  return slugifyFeatureName(label) || 'folder'
}

/** Folder name for a new project ("Ticket Sync" -> "ticket-sync"). */
export const projectSlug = (name: string) => slugifyFeatureName(name)

/** Repository path of a project ("" project for single-project layouts). */
export function projectRoot(s: ExtensionStructure, project: string): string {
  return s.layout === 'single' ? normalizeRepoPath(s.projectsRoot) : joinRepoPath(s.projectsRoot, project)
}

/** Repository path of one structure folder inside a project. */
export function folderPath(s: ExtensionStructure, project: string, folder: StructureFolder): string {
  return joinRepoPath(projectRoot(s, project), folder.path)
}

/**
 * List existing projects: the direct sub-folders of projectsRoot.
 * `dirs` is every directory path in the tree.
 */
export function listProjects(s: ExtensionStructure, dirs: Iterable<string>): string[] {
  if (s.layout === 'single') return []
  const root = normalizeRepoPath(s.projectsRoot)
  const prefix = root ? `${root}/` : ''
  const out = new Set<string>()
  for (const d of dirs) {
    if (!d.startsWith(prefix)) continue
    const rest = d.slice(prefix.length)
    if (!rest || rest.includes('/')) continue
    if (rest.startsWith('.')) continue
    if (!root && ['node_modules', 'docs', 'scripts', 'tools', '.github'].includes(rest)) continue
    out.add(rest)
  }
  return [...out].sort((a, b) => a.localeCompare(b))
}

/** "deluge-scripts" -> "Deluge scripts" */
const labelFromFolder = (name: string) => {
  const s = name.replace(/[-_.]+/g, ' ').trim()
  return s ? s[0].toUpperCase() + s.slice(1) : name
}

const IGNORED_DIRS = new Set(['node_modules', '.git', '.github', '.vscode', '.idea', 'dist', 'build'])

/**
 * Work out the folder structure from the folders a repository already has:
 * find the folder whose sub-folders ("projects") share the same inner folders.
 * e.g. wrike-extension/{widgets,docs,deluge-scripts} and grafana-extension/{widgets,docs}
 * at the top level give: projects at the repository root, folders widgets, docs, deluge-scripts.
 * Returns null when no such pattern exists (fewer than two projects share a folder).
 */
export function detectStructure(dirs: Iterable<string>): ExtensionStructure | null {
  const children = new Map<string, string[]>()
  for (const raw of dirs) {
    const d = normalizeRepoPath(raw)
    if (!d || d.split('/').some((seg) => seg.startsWith('.') || IGNORED_DIRS.has(seg))) continue
    const i = d.lastIndexOf('/')
    const parent = i < 0 ? '' : d.slice(0, i)
    const list = children.get(parent) ?? []
    list.push(d.slice(i + 1))
    children.set(parent, list)
  }

  let best: { root: string; folders: [string, number][]; score: number } | null = null
  for (const [root, projects] of children) {
    if (projects.length < 2) continue
    const counts = new Map<string, number>()
    for (const p of projects) {
      for (const c of children.get(joinRepoPath(root, p)) ?? []) counts.set(c, (counts.get(c) ?? 0) + 1)
    }
    // A folder counts when at least two projects (and a good share of them) have it
    const shared = [...counts].filter(([, n]) => n >= 2 && n >= projects.length * 0.3)
    if (shared.length === 0) continue
    const score = shared.reduce((sum, [, n]) => sum + n, 0)
    if (!best || score > best.score || (score === best.score && root.length < best.root.length)) {
      best = { root, folders: shared, score }
    }
  }
  if (!best) return null

  const used = new Set<string>()
  const folders: StructureFolder[] = best.folders
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_STRUCTURE_FOLDERS)
    .map(([name]) => {
      let id = folderIdFromLabel(name).slice(0, 60)
      for (let n = 2; used.has(id); n++) id = `${folderIdFromLabel(name).slice(0, 55)}-${n}`
      used.add(id)
      return { id, label: labelFromFolder(name), path: name }
    })
  const s: ExtensionStructure = { version: 1, name: 'Extension', layout: 'projects', projectsRoot: best.root, folders }
  return validateStructure(s) ? null : s
}

/**
 * How many of a structure's folders already exist in the repository (for the
 * "projects" layout: in any project). 0 means uploads would create all-new folders.
 */
export function structureMatches(s: ExtensionStructure, dirs: Iterable<string>): number {
  const set = new Set([...dirs].map(normalizeRepoPath))
  const projects = s.layout === 'single' ? [''] : listProjects(s, set)
  let n = 0
  for (const f of s.folders) if (projects.some((p) => set.has(folderPath(s, p, f)))) n++
  return n
}

/** Work out which project a set of changed paths belongs to (most common one). */
export function guessProject(s: ExtensionStructure, paths: string[]): string | null {
  if (s.layout === 'single') return ''
  const root = normalizeRepoPath(s.projectsRoot)
  const prefix = root ? `${root}/` : ''
  const counts = new Map<string, number>()
  for (const p of paths) {
    if (!p.startsWith(prefix)) continue
    const rest = p.slice(prefix.length).split('/')
    if (rest.length < 2) continue
    counts.set(rest[0], (counts.get(rest[0]) ?? 0) + 1)
  }
  let best: string | null = null
  let n = 0
  for (const [k, v] of counts) if (v > n) [best, n] = [k, v]
  return best
}
