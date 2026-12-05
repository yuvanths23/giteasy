import { BookOpen, Code2, Folder, Image, LayoutTemplate, Settings2, Workflow, type LucideIcon } from 'lucide-react'
import type { StructureFolder } from '@shared/types'

export interface FolderStyle {
  icon: LucideIcon
  /** icon tile colours */
  tile: string
  /** accent used for borders / drag highlight */
  ring: string
  text: string
}

const TONES = [
  { tile: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300', ring: 'border-violet-400', text: 'text-violet-600 dark:text-violet-300' },
  { tile: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300', ring: 'border-amber-400', text: 'text-amber-600 dark:text-amber-300' },
  { tile: 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300', ring: 'border-teal-400', text: 'text-teal-600 dark:text-teal-300' },
  { tile: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300', ring: 'border-sky-400', text: 'text-sky-600 dark:text-sky-300' },
  { tile: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300', ring: 'border-rose-400', text: 'text-rose-600 dark:text-rose-300' },
  { tile: 'bg-lime-100 text-lime-700 dark:bg-lime-500/15 dark:text-lime-300', ring: 'border-lime-500', text: 'text-lime-700 dark:text-lime-300' },
]

function iconFor(f: StructureFolder): LucideIcon {
  const k = `${f.id} ${f.label} ${f.path}`.toLowerCase()
  if (/widget|ui|app|front/.test(k)) return LayoutTemplate
  if (/doc|readme|guide/.test(k)) return BookOpen
  if (/deluge|callback|function|script|workflow/.test(k)) return Workflow
  if (/asset|image|public|static|media/.test(k)) return Image
  if (/config|setting/.test(k)) return Settings2
  if (/src|code|server|lib/.test(k)) return Code2
  return Folder
}

export function folderStyle(f: StructureFolder, index: number): FolderStyle {
  return { icon: iconFor(f), ...TONES[index % TONES.length] }
}
