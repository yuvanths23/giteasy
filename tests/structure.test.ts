import { describe, expect, it } from 'vitest'
import {
  STRUCTURE_PRESETS,
  detectStructure,
  folderPath,
  guessProject,
  listProjects,
  parseStructure,
  projectRoot,
  serializeStructure,
  structureMatches,
  validateStructure,
} from '@shared/structure'
import type { ExtensionStructure } from '@shared/types'

const sdp = STRUCTURE_PRESETS.find((p) => p.id === 'sdp')!.structure

describe('extension folder structure', () => {
  it('ships a valid SDP preset with widget, docs and Deluge callback', () => {
    expect(validateStructure(sdp)).toBeNull()
    expect(sdp.folders.map((f) => f.id)).toEqual(['widget', 'docs', 'deluge'])
    for (const p of STRUCTURE_PRESETS) expect(validateStructure(p.structure), p.id).toBeNull()
  })

  it('builds project and folder paths', () => {
    expect(projectRoot(sdp, 'ticket-sync')).toBe('extensions/ticket-sync')
    expect(folderPath(sdp, 'ticket-sync', sdp.folders[2])).toBe('extensions/ticket-sync/deluge-callback')
    const single: ExtensionStructure = { ...sdp, layout: 'single', projectsRoot: '' }
    expect(folderPath(single, 'ignored', sdp.folders[0])).toBe('widget')
  })

  it('rejects unsafe or duplicate folder paths', () => {
    expect(validateStructure({ ...sdp, folders: [{ id: 'a', label: 'A', path: '../x' }] })).toMatch(/traversal/i)
    expect(validateStructure({ ...sdp, folders: [{ id: 'a', label: 'A', path: '.git' }] })).not.toBeNull()
    expect(validateStructure({ ...sdp, folders: [{ id: 'a', label: 'A', path: 'x' }, { id: 'b', label: 'B', path: 'X' }] })).toMatch(/Two folders/)
    expect(validateStructure({ ...sdp, folders: [] })).not.toBeNull()
    expect(validateStructure({ ...sdp, projectsRoot: 'a/../../etc' })).not.toBeNull()
  })

  it('round-trips through the .extflow.json file and ignores junk', () => {
    expect(parseStructure(serializeStructure(sdp))).toEqual(sdp)
    expect(parseStructure('not json')).toBeNull()
    expect(parseStructure(JSON.stringify({ name: 'x', folders: [{ label: 'Bad', path: '../up' }] }))).toBeNull()
  })

  it('lists projects and works out which one a branch changed', () => {
    const dirs = ['extensions', 'extensions/ticket-sync', 'extensions/ticket-sync/widget', 'extensions/asset-tracker', 'docs', 'extensions/.hidden']
    expect(listProjects(sdp, dirs)).toEqual(['asset-tracker', 'ticket-sync'])
    expect(
      guessProject(sdp, ['extensions/ticket-sync/widget/a.js', 'extensions/ticket-sync/docs/b.md', 'extensions/asset-tracker/widget/c.js', 'README.md']),
    ).toBe('ticket-sync')
    expect(guessProject(sdp, ['README.md'])).toBeNull()
  })
})

describe('detecting the structure from a repository', () => {
  // Like manage-engine-extensions: projects at the top level, each with widgets / docs / deluge-scripts
  const dirs = [
    'wrike-extension',
    'wrike-extension/widgets',
    'wrike-extension/widgets/app',
    'wrike-extension/docs',
    'wrike-extension/docs/Screens',
    'wrike-extension/deluge-scripts',
    'grafana-extension',
    'grafana-extension/widgets',
    'grafana-extension/docs',
    'grafana-extension/deluge-scripts',
    'pagerduty-extension',
    'pagerduty-extension/widgets',
    'pagerduty-extension/docs',
    'shared',
    'shared/css',
    '.github',
    '.github/workflows',
  ]

  it('finds projects at the repository root and the folders they share', () => {
    const s = detectStructure(dirs)!
    expect(s).not.toBeNull()
    expect(s.layout).toBe('projects')
    expect(s.projectsRoot).toBe('')
    expect(s.folders.map((f) => f.path)).toEqual(['docs', 'widgets', 'deluge-scripts'])
    expect(s.folders.find((f) => f.path === 'deluge-scripts')!.label).toBe('Deluge scripts')
    expect(validateStructure(s)).toBeNull()
    // Uploads for wrike-extension then land in the folders that already exist
    expect(folderPath(s, 'wrike-extension', s.folders[0])).toBe('wrike-extension/docs')
  })

  it('finds projects inside a projects folder', () => {
    const s = detectStructure(['extensions', 'extensions/a', 'extensions/a/widget', 'extensions/b', 'extensions/b/widget', 'README'])!
    expect(s.projectsRoot).toBe('extensions')
    expect(s.folders.map((f) => f.path)).toEqual(['widget'])
  })

  it('returns null when no projects share folders', () => {
    expect(detectStructure(['src', 'src/app', 'public'])).toBeNull()
    expect(detectStructure([])).toBeNull()
  })

  it('tells whether a structure matches the folders in the repository', () => {
    const detected = detectStructure(dirs)!
    expect(structureMatches(detected, dirs)).toBe(3)
    // The SDP preset expects extensions/<project>/…, which this repository does not have
    expect(structureMatches(sdp, dirs)).toBe(0)
  })
})
