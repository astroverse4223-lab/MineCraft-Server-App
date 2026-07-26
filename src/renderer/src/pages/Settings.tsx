/** Settings: theme, accent color, security, and Java runtime management. */
import React, { useEffect, useState } from 'react'
import { api } from '../api/client'
import { PageHeader, Spinner } from '../components/Shared'
import { ThemeName, useUi } from '../store/ui'

interface JavaInstall {
  path: string
  version: string
  major: number
}

const THEMES: ThemeName[] = [
  'dark',
  'light',
  'minecraft',
  'nether',
  'end',
  'cyberpunk',
  'forest',
  'ocean'
]

const ACCENTS = ['#4ade80', '#60a5fa', '#f000b8', '#fbbf24', '#f87171', '#a78bfa', '#38bdf8', '#34d399']

export default function Settings(): React.ReactElement {
  const { theme, accent, setTheme, setAccent } = useUi()
  const toast = useUi((s) => s.toast)
  const [role, setRole] = useState('owner')
  const [protectedOn, setProtectedOn] = useState(false)
  const [password, setPassword] = useState('')
  const [javaInstalls, setJavaInstalls] = useState<JavaInstall[]>([])
  const [installingJava, setInstallingJava] = useState<number | null>(null)

  const loadJava = (): void => {
    api.system
      .java()
      .then((r) => setJavaInstalls(r.installs))
      .catch(() => setJavaInstalls([]))
  }

  useEffect(() => {
    api.security
      .status()
      .then((s) => {
        setRole(s.role)
        setProtectedOn(s.protected)
      })
      .catch(() => undefined)
    loadJava()
  }, [])

  const installJava = async (major: number): Promise<void> => {
    setInstallingJava(major)
    try {
      const r = await api.system.javaInstall(major)
      toast({ title: `Java ${major} installed`, message: r.version, kind: 'success' })
      loadJava()
    } catch (e) {
      toast({ title: `Java ${major} install failed`, message: String(e), kind: 'error' })
    } finally {
      setInstallingJava(null)
    }
  }

  const savePassword = async (): Promise<void> => {
    try {
      const r = await api.security.setPassword(password)
      setProtectedOn(r.protected)
      setPassword('')
      toast({ title: r.protected ? 'Password set' : 'Password cleared', kind: 'success' })
    } catch (e) {
      toast({ title: 'Failed', message: String(e), kind: 'error' })
    }
  }

  const changeRole = async (r: string): Promise<void> => {
    await api.security.setRole(r)
    setRole(r)
    toast({ title: `Role set to ${r}`, kind: 'success' })
  }

  return (
    <div>
      <PageHeader title="Settings" subtitle="Personalize the look and feel" />

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="stat-label" style={{ marginBottom: 14 }}>Theme</div>
        <div className="theme-grid">
          {THEMES.map((t) => (
            <div
              key={t}
              className={`theme-swatch ${theme === t ? 'active' : ''}`}
              onClick={() => setTheme(t)}
            >
              {t}
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="stat-label" style={{ marginBottom: 14 }}>Accent Color</div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          {ACCENTS.map((c) => (
            <div
              key={c}
              onClick={() => setAccent(c)}
              title={c}
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: c,
                cursor: 'pointer',
                border: accent === c ? '3px solid var(--text-0)' : '3px solid transparent'
              }}
            />
          ))}
          <input
            type="color"
            value={accent || '#4ade80'}
            onChange={(e) => setAccent(e.target.value)}
            style={{ width: 44, height: 34, background: 'transparent', border: 'none', cursor: 'pointer' }}
          />
          <button className="btn" onClick={() => setAccent('')}>
            Reset to theme default
          </button>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="stat-label" style={{ marginBottom: 14 }}>Java Runtimes</div>
        {javaInstalls.length === 0 ? (
          <div className="text-dim" style={{ marginBottom: 12 }}>
            No Java found on this machine. Install one below — servers need it to run.
          </div>
        ) : (
          <div style={{ marginBottom: 14 }}>
            {javaInstalls.map((j) => (
              <div key={j.path} className="kv" style={{ padding: '6px 0', fontSize: '0.82rem' }}>
                <span>
                  <b>Java {j.major}</b> <span className="text-dim">· {j.version}</span>
                  <div className="text-dim" style={{ fontSize: '0.72rem' }}>{j.path}</div>
                </span>
              </div>
            ))}
          </div>
        )}
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          {[21, 17, 8].map((major) => (
            <button
              key={major}
              className="btn"
              disabled={installingJava !== null}
              onClick={() => installJava(major)}
            >
              {installingJava === major ? <Spinner /> : null} Install Java {major}
            </button>
          ))}
          <span className="text-dim" style={{ fontSize: '0.75rem' }}>
            Downloads Eclipse Temurin (~45 MB). Java 21 covers Minecraft 1.20.5+, 17 covers 1.18–1.20.4, 8
            covers older versions.
          </span>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="stat-label" style={{ marginBottom: 14 }}>Security</div>
        <div className="field" style={{ marginBottom: 16, maxWidth: 420 }}>
          <label>Role</label>
          <select className="select" value={role} onChange={(e) => changeRole(e.target.value)}>
            {['owner', 'admin', 'moderator', 'viewer'].map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
        <div className="field" style={{ maxWidth: 420 }}>
          <label>{protectedOn ? 'Change / clear app password' : 'Set app password'}</label>
          <div style={{ display: 'flex', gap: 10 }}>
            <input
              className="input"
              type="password"
              placeholder={protectedOn ? 'New password (blank to clear)' : 'Password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button className="btn btn-primary" onClick={savePassword}>Save</button>
          </div>
          <div className="text-dim" style={{ fontSize: '0.78rem', marginTop: 6 }}>
            {protectedOn ? 'App is password protected.' : 'App is not password protected.'} Stored as a PBKDF2 hash.
          </div>
        </div>
      </div>
    </div>
  )
}
