import { useQuery } from '@tanstack/react-query'
import type { ExtensionStructure, RepoTree } from '@shared/types'
import { STRUCTURE_FILE, parseStructure } from '@shared/structure'
import { localStructure } from './local'
import { fetchBlob, repoApi } from './queries'
import { base64ToBytes, bytesToText } from './utils'

export interface StructureState {
  structure: ExtensionStructure | null
  /** "repo": from .extflow.json on the branch; "local": saved on this browser only */
  source: 'repo' | 'local' | null
  loading: boolean
}

/** Read the folder structure for a branch tree: the repository file first, then this browser. */
export function useStructure(owner: string, repo: string, tree: RepoTree | undefined, localVersion = 0): StructureState {
  const entry = tree?.entries.find((e) => e.path === STRUCTURE_FILE && e.type === 'blob')
  const file = useQuery({
    queryKey: ['structure-file', entry?.sha],
    queryFn: async () => parseStructure(bytesToText(base64ToBytes((await fetchBlob(repoApi(owner, repo), entry!.sha)).content))),
    enabled: Boolean(entry),
    staleTime: Infinity,
  })
  if (!tree || (entry && file.isLoading)) return { structure: null, source: null, loading: true }
  if (file.data) return { structure: file.data, source: 'repo', loading: false }
  void localVersion // re-read localStorage when the caller bumps this
  const local = localStructure(owner, repo)
  return { structure: local, source: local ? 'local' : null, loading: false }
}
