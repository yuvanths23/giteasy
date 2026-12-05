import { SKIP_DIRECTORIES } from '@shared/rules'

export interface IncomingFile {
  /** path relative to the drop target, using forward slashes */
  path: string
  file: File
}

export interface CollectResult {
  files: IncomingFile[]
  skippedDirs: string[]
}

function readAllEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const all: FileSystemEntry[] = []
    const next = () =>
      reader.readEntries((batch) => {
        if (batch.length === 0) return resolve(all)
        all.push(...batch)
        next()
      }, reject)
    next()
  })
}

const entryFile = (entry: FileSystemFileEntry) =>
  new Promise<File>((resolve, reject) => entry.file(resolve, reject))

async function walk(entry: FileSystemEntry, prefix: string, out: CollectResult) {
  const path = prefix ? `${prefix}/${entry.name}` : entry.name
  if (entry.isFile) {
    out.files.push({ path, file: await entryFile(entry as FileSystemFileEntry) })
  } else if (entry.isDirectory) {
    if (SKIP_DIRECTORIES.has(entry.name)) {
      out.skippedDirs.push(path)
      return
    }
    const children = await readAllEntries((entry as FileSystemDirectoryEntry).createReader())
    for (const child of children) await walk(child, path, out)
  }
}

/**
 * Collect files (recursively, including folders) from a drop event.
 * Must be called synchronously inside the drop handler: DataTransfer items
 * become inaccessible once the event handler yields.
 */
export function collectFromDrop(dt: DataTransfer): Promise<CollectResult> {
  const entries = [...dt.items]
    .filter((i) => i.kind === 'file')
    .map((i) => i.webkitGetAsEntry?.())
    .filter((e): e is FileSystemEntry => Boolean(e))

  if (entries.length === 0) {
    // Fallback for browsers without the entries API: flat files only
    return Promise.resolve({ files: [...dt.files].map((f) => ({ path: f.name, file: f })), skippedDirs: [] })
  }

  return (async () => {
    const out: CollectResult = { files: [], skippedDirs: [] }
    for (const e of entries) await walk(e, '', out)
    return out
  })()
}

/** Collect from an <input type="file"> (with or without webkitdirectory). */
export function collectFromInput(list: FileList): CollectResult {
  const out: CollectResult = { files: [], skippedDirs: [] }
  const skipped = new Set<string>()
  for (const file of list) {
    const rel = (file.webkitRelativePath || file.name).replace(/\\/g, '/')
    const segs = rel.split('/')
    const skipAt = segs.slice(0, -1).findIndex((s) => SKIP_DIRECTORIES.has(s))
    if (skipAt >= 0) {
      skipped.add(segs.slice(0, skipAt + 1).join('/'))
      continue
    }
    out.files.push({ path: rel, file })
  }
  out.skippedDirs = [...skipped]
  return out
}

export const dragHasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes('Files')

// ---- Zip archives & single-folder drops -------------------------------------------

const MAX_ZIP_BYTES = 100 * 1024 * 1024
const isZip = (name: string) => /\.zip$/i.test(name)
const JUNK = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)/i

/**
 * Replace every .zip in the list with the files inside it, so people who
 * zipped their folder get the folder, not a zip, in the repository.
 */
export async function expandArchives(files: IncomingFile[]): Promise<{ files: IncomingFile[]; unpacked: string[] }> {
  if (!files.some((f) => isZip(f.path))) return { files, unpacked: [] }
  const { unzipSync } = await import('fflate')
  const out: IncomingFile[] = []
  const unpacked: string[] = []
  for (const f of files) {
    if (!isZip(f.path) || f.file.size > MAX_ZIP_BYTES) {
      out.push(f)
      continue
    }
    let entries: Record<string, Uint8Array>
    try {
      entries = unzipSync(new Uint8Array(await f.file.arrayBuffer()))
    } catch {
      out.push(f) // not a readable zip: keep it as a file
      continue
    }
    const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/')) : ''
    for (const [name, data] of Object.entries(entries)) {
      const clean = name.replace(/\\/g, '/')
      if (clean.endsWith('/') || JUNK.test(clean)) continue
      if (clean.split('/').some((s) => SKIP_DIRECTORIES.has(s))) continue
      const base = clean.split('/').pop()!
      out.push({ path: dir ? `${dir}/${clean}` : clean, file: new File([data as BlobPart], base) })
    }
    unpacked.push(f.path)
  }
  return { files: out, unpacked }
}

/**
 * If every file sits under the same top folder (one folder was dropped or
 * picked), drop that folder name so its *contents* land in the target.
 * Returns the stripped folder name, or null.
 */
export function stripSingleRoot(files: IncomingFile[]): { files: IncomingFile[]; root: string | null } {
  if (files.length === 0 || !files.every((f) => f.path.includes('/'))) return { files, root: null }
  const first = files[0].path.split('/')[0]
  if (!files.every((f) => f.path.split('/')[0] === first)) return { files, root: null }
  return { files: files.map((f) => ({ ...f, path: f.path.slice(first.length + 1) })), root: first }
}
