import { memo, useEffect, useMemo, useState } from 'react'
import {
  ChevronRight,
  File,
  FileCode2,
  FileImage,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react'
import type { TreeEntry } from '@shared/types'
import { cn } from '@/lib/utils'
import type { ChangeStatus, StagedChange } from './staging'
import { dragHasFiles } from './dropfiles'

export interface TreeNode {
  name: string
  path: string
  type: 'dir' | 'file'
  children: TreeNode[]
  status?: ChangeStatus
  changeCount: number
  entry?: TreeEntry
}

export function buildTree(entries: TreeEntry[], changes: Map<string, StagedChange>, extraDirs: string[]): TreeNode {
  const root: TreeNode = { name: '', path: '', type: 'dir', children: [], changeCount: 0 }
  const nodes = new Map<string, TreeNode>([['', root]])

  const ensureDir = (path: string): TreeNode => {
    const existing = nodes.get(path)
    if (existing) return existing
    const parentPath = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
    const parent = ensureDir(parentPath)
    const node: TreeNode = { name: path.split('/').pop()!, path, type: 'dir', children: [], changeCount: 0 }
    parent.children.push(node)
    nodes.set(path, node)
    return node
  }
  const addFile = (path: string, entry?: TreeEntry) => {
    const parentPath = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : ''
    const node: TreeNode = { name: path.split('/').pop()!, path, type: 'file', children: [], changeCount: 0, entry }
    ensureDir(parentPath).children.push(node)
    nodes.set(path, node)
    return node
  }

  for (const e of entries) if (e.type === 'tree') ensureDir(e.path)
  for (const d of extraDirs) if (d) ensureDir(d)
  for (const e of entries) if (e.type === 'blob') addFile(e.path, e)

  for (const c of changes.values()) {
    const node = nodes.get(c.path) ?? addFile(c.path)
    node.status = c.status
    // bubble change count up to ancestors
    let p = c.path
    while (p.includes('/')) {
      p = p.slice(0, p.lastIndexOf('/'))
      const d = nodes.get(p)
      if (d) d.changeCount++
    }
    root.changeCount++
  }

  const sort = (n: TreeNode) => {
    n.children.sort((a, b) => (a.type !== b.type ? (a.type === 'dir' ? -1 : 1) : a.name.localeCompare(b.name)))
    n.children.forEach(sort)
  }
  sort(root)
  return root
}

function iconFor(name: string) {
  if (/\.(png|jpe?g|gif|svg|webp|ico)$/i.test(name)) return FileImage
  if (/\.json$/i.test(name)) return FileJson
  if (/\.(md|txt|rst)$/i.test(name)) return FileText
  if (/\.(js|jsx|ts|tsx|html|css|scss|java|py|go|rb|php|xml|ya?ml|sh)$/i.test(name)) return FileCode2
  return File
}

const statusStyle: Record<ChangeStatus, { letter: string; cls: string; label: string }> = {
  added: { letter: 'A', cls: 'text-added', label: 'Added' },
  modified: { letter: 'M', cls: 'text-modified', label: 'Modified' },
  deleted: { letter: 'D', cls: 'text-deleted', label: 'Deleted' },
}

interface Row {
  node: TreeNode
  depth: number
}

export interface FileTreeProps {
  root: TreeNode
  selectedPath: string | null
  targetDir: string
  onSelectFile: (path: string) => void
  onSelectDir: (path: string) => void
  onDropFiles: (dir: string, e: React.DragEvent) => void
  onDelete: (path: string, isDir: boolean) => void
  onRestore: (path: string, isDir: boolean) => void
}

export const FileTree = memo(function FileTree({
  root,
  selectedPath,
  targetDir,
  onSelectFile,
  onSelectDir,
  onDropFiles,
  onDelete,
  onRestore,
}: FileTreeProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(['']))
  const [filter, setFilter] = useState('')
  const [dragOver, setDragOver] = useState<string | null>(null)

  // Auto-expand ancestors of the target folder and selected file
  useEffect(() => {
    setExpanded((prev) => {
      const next = new Set(prev)
      for (const p of [targetDir, selectedPath ?? '']) {
        const segs = p.split('/')
        for (let i = 1; i <= segs.length; i++) next.add(segs.slice(0, i).join('/'))
      }
      return next
    })
  }, [targetDir, selectedPath])

  const rows = useMemo(() => {
    const out: Row[] = []
    const f = filter.trim().toLowerCase()
    const matches = (n: TreeNode): boolean =>
      n.type === 'file' ? n.path.toLowerCase().includes(f) : n.children.some(matches)
    const visit = (n: TreeNode, depth: number) => {
      for (const c of n.children) {
        if (f && !matches(c)) continue
        out.push({ node: c, depth })
        if (c.type === 'dir' && (f || expanded.has(c.path))) visit(c, depth + 1)
      }
    }
    visit(root, 0)
    return out
  }, [root, expanded, filter])

  const toggleDir = (path: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })

  const dropTargetFor = (n: TreeNode) => (n.type === 'dir' ? n.path : n.path.split('/').slice(0, -1).join('/'))

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-border p-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
          <input
            className="input h-8 pl-8 text-[13px]"
            placeholder="Filter files"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filter files"
          />
        </div>
      </div>

      <div
        role="tree"
        aria-label="Repository files"
        className="min-h-0 flex-1 overflow-y-auto py-1"
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOver(null)
        }}
      >
        {/* Repository root row */}
        <button
          onClick={() => onSelectDir('')}
          onDragOver={(e) => {
            if (!dragHasFiles(e)) return
            e.preventDefault()
            e.stopPropagation()
            setDragOver('')
          }}
          onDrop={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setDragOver(null)
            onDropFiles('', e)
          }}
          className={cn(
            'flex h-7 w-full items-center gap-1.5 px-3 text-left text-[13px] font-medium text-muted hover:bg-surface-2',
            targetDir === '' && 'text-accent',
            dragOver === '' && 'bg-accent-soft ring-1 ring-inset ring-accent',
          )}
        >
          <FolderOpen className="h-4 w-4" />
          <span>/ (repository root)</span>
        </button>

        {rows.length === 0 && (
          <p className="px-4 py-6 text-center text-xs text-subtle">{filter ? 'No matching files' : 'Repository is empty'}</p>
        )}

        {rows.map(({ node, depth }) => {
          const isDir = node.type === 'dir'
          const isOpen = isDir && (Boolean(filter) || expanded.has(node.path))
          const Icon = isDir ? (isOpen ? FolderOpen : Folder) : iconFor(node.name)
          const st = node.status ? statusStyle[node.status] : null
          const isSelected = !isDir && node.path === selectedPath
          const isTarget = isDir && node.path === targetDir
          const isDragTarget = dragOver !== null && dragOver === node.path && isDir

          return (
            <div
              key={node.path}
              role="treeitem"
              aria-expanded={isDir ? isOpen : undefined}
              aria-selected={isSelected}
              className={cn(
                'group relative flex h-7 cursor-pointer items-center gap-1.5 pr-2 text-[13px] transition-colors',
                isSelected ? 'bg-accent-soft text-fg' : 'hover:bg-surface-2',
                isTarget && !isSelected && 'bg-surface-2',
                isDragTarget && 'bg-accent-soft ring-1 ring-inset ring-accent',
              )}
              style={{ paddingLeft: 10 + depth * 14 }}
              onClick={() => {
                if (isDir) {
                  toggleDir(node.path)
                  onSelectDir(node.path)
                } else onSelectFile(node.path)
              }}
              onDragOver={(e) => {
                if (!dragHasFiles(e)) return
                e.preventDefault()
                e.stopPropagation()
                setDragOver(dropTargetFor(node))
              }}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setDragOver(null)
                onDropFiles(dropTargetFor(node), e)
              }}
            >
              {isTarget && <span className="absolute inset-y-1 left-0 w-0.5 rounded-full bg-accent" />}
              {isDir ? (
                <ChevronRight className={cn('h-3.5 w-3.5 shrink-0 text-subtle transition-transform', isOpen && 'rotate-90')} />
              ) : (
                <span className="w-3.5 shrink-0" />
              )}
              <Icon className={cn('h-4 w-4 shrink-0', isDir ? 'text-accent/80' : 'text-subtle', st && st.cls)} />
              <span
                className={cn(
                  'min-w-0 flex-1 truncate',
                  st?.cls,
                  node.status === 'deleted' && 'line-through opacity-80',
                )}
                title={node.path}
              >
                {node.name}
              </span>

              {/* hover actions */}
              <span className="hidden items-center gap-0.5 group-hover:flex">
                {isDir && (
                  <ActionBtn
                    label={`Upload into ${node.path}`}
                    onClick={() => onSelectDir(node.path)}
                    icon={<Upload className="h-3.5 w-3.5" />}
                  />
                )}
                {(node.status || (isDir && node.changeCount > 0)) && (
                  <ActionBtn
                    label="Discard changes"
                    onClick={() => onRestore(node.path, isDir)}
                    icon={<RotateCcw className="h-3.5 w-3.5" />}
                  />
                )}
                {node.status !== 'deleted' && (node.entry || isDir) && (
                  <ActionBtn
                    label={isDir ? 'Delete folder' : 'Delete file'}
                    onClick={() => onDelete(node.path, isDir)}
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                    danger
                  />
                )}
              </span>

              {st ? (
                <span className={cn('mono w-3 text-center text-[11px] font-semibold group-hover:hidden', st.cls)} title={st.label}>
                  {st.letter}
                </span>
              ) : isDir && node.changeCount > 0 ? (
                <span
                  className="flex h-4 min-w-4 items-center justify-center rounded-full bg-modified-soft px-1 text-[10px] font-semibold text-modified group-hover:hidden"
                  title={`${node.changeCount} changed`}
                >
                  {node.changeCount}
                </span>
              ) : null}
            </div>
          )
        })}
      </div>
    </div>
  )
})

function ActionBtn({
  label,
  icon,
  onClick,
  danger,
}: {
  label: string
  icon: React.ReactNode
  onClick: () => void
  danger?: boolean
}) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      className={cn(
        'rounded p-0.5 text-subtle transition-colors hover:bg-surface hover:text-fg',
        danger && 'hover:text-deleted',
      )}
    >
      {icon}
    </button>
  )
}
