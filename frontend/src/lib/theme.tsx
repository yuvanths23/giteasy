import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'

export type ThemePref = 'light' | 'dark' | 'system'
/** The overall look: soft "clay" surfaces, or the original flat design */
export type LookPref = 'clay' | 'classic'
const KEY = 'gewm.theme'
const LOOK_KEY = 'gewm.look'

function readLook(): LookPref {
  try {
    if (localStorage.getItem(LOOK_KEY) === 'classic') return 'classic'
  } catch {
    /* storage unavailable */
  }
  return 'clay'
}

function read(): ThemePref {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark' || v === 'system') return v
  } catch {
    /* storage unavailable */
  }
  return 'system'
}

const media = () => window.matchMedia('(prefers-color-scheme: dark)')

const ThemeCtx = createContext<{
  pref: ThemePref
  dark: boolean
  setPref: (p: ThemePref) => void
  look: LookPref
  setLook: (l: LookPref) => void
}>({
  pref: 'system',
  dark: false,
  setPref: () => undefined,
  look: 'clay',
  setLook: () => undefined,
})

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>(read)
  const [systemDark, setSystemDark] = useState(() => media().matches)
  const [look, setLookState] = useState<LookPref>(readLook)

  useEffect(() => {
    document.documentElement.classList.toggle('clay', look === 'clay')
  }, [look])

  const setLook = useCallback((l: LookPref) => {
    setLookState(l)
    try {
      localStorage.setItem(LOOK_KEY, l)
    } catch {
      /* ignore */
    }
  }, [])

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

  const setPref = useCallback((p: ThemePref) => {
    setPrefState(p)
    try {
      localStorage.setItem(KEY, p)
    } catch {
      /* ignore */
    }
  }, [])

  return <ThemeCtx.Provider value={{ pref, dark, setPref, look, setLook }}>{children}</ThemeCtx.Provider>
}

export const useTheme = () => useContext(ThemeCtx)
