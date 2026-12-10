import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export type ThemePref = 'light' | 'dark' | 'system'
const KEY = 'gewm.theme'

/** The visual style, separate from light/dark. "classic" is the default design. */
export const LOOKS = ['classic', 'flat', 'tonal', 'glass', 'bold'] as const
export type Look = (typeof LOOKS)[number]
const LOOK_KEY = 'gewm.look'

function read(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark' || v === 'system') return v
  } catch {
    /* storage unavailable */
  }
  return 'system'
}

function readLook(): Look {
  try {
    const v = localStorage.getItem(LOOK_KEY)
    if ((LOOKS as readonly string[]).includes(v ?? '')) return v as Look
  } catch {
    /* storage unavailable */
  }
  return 'classic'
}

const media = () => window.matchMedia('(prefers-color-scheme: dark)')

const ThemeCtx = createContext<{
  pref: ThemePref
  dark: boolean
  setPref: (p: ThemePref) => void
  look: Look
  setLook: (l: Look) => void
}>({
  pref: 'system',
  dark: false,
  setPref: () => undefined,
  look: 'classic',
  setLook: () => undefined,
})

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>(read)
  const [look, setLookState] = useState<Look>(readLook)
  const [systemDark, setSystemDark] = useState(() => media().matches)

  useEffect(() => {
    const m = media()
    const on = () => setSystemDark(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])

  const dark = pref === 'dark' || (pref === 'system' && systemDark)
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  useEffect(() => {
    if (look === 'classic') delete document.documentElement.dataset.look
    else document.documentElement.dataset.look = look
  }, [look])

  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p)
    try {
      localStorage.setItem(KEY, p)
    } catch {
      /* ignore */
    }
  }, [])

  const setLook = useCallback((l: Look) => {
    setLookState(l)
    try {
      localStorage.setItem(LOOK_KEY, l)
    } catch {
      /* ignore */
    }
  }, [])

  return <ThemeCtx.Provider value={{ pref, dark, setPref, look, setLook }}>{children}</ThemeCtx.Provider>
}

export const useTheme = () => useContext(ThemeCtx)
