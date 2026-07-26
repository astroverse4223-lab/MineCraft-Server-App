/** Global UI store: theme, accent, selected server, toast notifications. */
import { create } from 'zustand'

export type ThemeName =
  | 'dark'
  | 'light'
  | 'minecraft'
  | 'nether'
  | 'end'
  | 'cyberpunk'
  | 'forest'
  | 'ocean'

export interface Toast {
  id: number
  title: string
  message?: string
  kind: 'success' | 'error' | 'info'
}

interface UiState {
  theme: ThemeName
  accent: string
  selectedServerId: number | null
  toasts: Toast[]
  setTheme: (t: ThemeName) => void
  setAccent: (c: string) => void
  selectServer: (id: number | null) => void
  toast: (t: Omit<Toast, 'id'>) => void
  dismiss: (id: number) => void
}

const ACCENT_RGB: Record<string, string> = {}

function applyTheme(theme: ThemeName, accent: string): void {
  document.documentElement.setAttribute('data-theme', theme)
  if (accent) {
    document.documentElement.style.setProperty('--accent', accent)
    const rgb = hexToRgb(accent)
    if (rgb) document.documentElement.style.setProperty('--accent-rgb', rgb)
  }
}

function hexToRgb(hex: string): string | null {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  return m ? `${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}` : null
}

let toastId = 0

export const useUi = create<UiState>((set, get) => ({
  theme: (localStorage.getItem('theme') as ThemeName) || 'dark',
  accent: localStorage.getItem('accent') || '',
  selectedServerId: null,
  toasts: [],

  setTheme: (theme) => {
    localStorage.setItem('theme', theme)
    applyTheme(theme, get().accent)
    set({ theme })
  },
  setAccent: (accent) => {
    localStorage.setItem('accent', accent)
    applyTheme(get().theme, accent)
    set({ accent })
  },
  selectServer: (selectedServerId) => set({ selectedServerId }),

  toast: (t) => {
    const id = ++toastId
    set({ toasts: [...get().toasts, { ...t, id }] })
    setTimeout(() => get().dismiss(id), 4200)
    window.mcp?.notify?.(t.title, t.message ?? '')
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((x) => x.id !== id) })
}))

// Apply the persisted theme on module load.
applyTheme(useUi.getState().theme, useUi.getState().accent)
export { ACCENT_RGB }
