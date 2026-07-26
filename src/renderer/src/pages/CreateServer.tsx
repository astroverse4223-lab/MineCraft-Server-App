/** One-click server creation with live install progress over WebSocket. */
import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { api, openSocket } from '../api/client'
import { Icon } from '../components/Icons'
import { PageHeader } from '../components/Shared'
import { useUi } from '../store/ui'

const SERVER_TYPES = [
  'paper',
  'purpur',
  'fabric',
  'quilt',
  'vanilla',
  'spigot',
  'bukkit',
  'forge',
  'neoforge'
]

interface FormState {
  name: string
  server_type: string
  mc_version: string
  min_ram_mb: number
  max_ram_mb: number
  port: number
  world_name: string
  difficulty: string
  gamemode: string
  max_players: number
  motd: string
  accept_eula: boolean
}

const initial: FormState = {
  name: 'My Server',
  server_type: 'paper',
  mc_version: '',
  min_ram_mb: 1024,
  max_ram_mb: 2048,
  port: 25565,
  world_name: 'world',
  difficulty: 'normal',
  gamemode: 'survival',
  max_players: 20,
  motd: 'A MineControl Pro server',
  accept_eula: true
}

export default function CreateServer(): React.ReactElement {
  const [form, setForm] = useState<FormState>(initial)
  const [versions, setVersions] = useState<string[]>([])
  const [loadingVersions, setLoadingVersions] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [progress, setProgress] = useState(0)
  const [progressMsg, setProgressMsg] = useState('')
  const navigate = useNavigate()
  const toast = useUi((s) => s.toast)

  const set = <K extends keyof FormState>(key: K, value: FormState[K]): void =>
    setForm((f) => ({ ...f, [key]: value }))

  // Load versions whenever the software type changes.
  useEffect(() => {
    let cancelled = false
    setLoadingVersions(true)
    api.install
      .versions(form.server_type)
      .then((r) => {
        if (cancelled) return
        setVersions(r.versions)
        if (r.versions.length && !r.versions.includes(form.mc_version)) {
          set('mc_version', r.versions[0])
        }
      })
      .catch(() => setVersions([]))
      .finally(() => !cancelled && setLoadingVersions(false))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.server_type])

  const submit = async (): Promise<void> => {
    if (!form.mc_version) {
      toast({ title: 'Select a Minecraft version', kind: 'error' })
      return
    }
    if (form.accept_eula === false) {
      toast({ title: 'You must accept the Minecraft EULA', kind: 'error' })
      return
    }
    setInstalling(true)
    setProgress(0)
    setProgressMsg('Connecting…')

    const ws = await openSocket('/api/install/ws')
    ws.onopen = () => ws.send(JSON.stringify(form))
    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data)
      if (msg.type === 'progress') {
        setProgress(msg.percent)
        setProgressMsg(msg.message)
      } else if (msg.type === 'done') {
        setProgress(100)
        toast({ title: 'Server created', message: form.name, kind: 'success' })
        ws.close()
        navigate('/servers')
      } else if (msg.type === 'error') {
        toast({ title: 'Installation failed', message: msg.message, kind: 'error' })
        setInstalling(false)
        ws.close()
      }
    }
    ws.onerror = () => {
      toast({ title: 'Connection error during install', kind: 'error' })
      setInstalling(false)
    }
  }

  return (
    <div>
      <PageHeader title="New Server" subtitle="Download and configure a Minecraft server in one click" />

      <div className="card" style={{ maxWidth: 860 }}>
        <div className="form-grid">
          <div className="field field-full">
            <label>Server Name</label>
            <input className="input" value={form.name} onChange={(e) => set('name', e.target.value)} />
          </div>

          <div className="field">
            <label>Server Software</label>
            <select
              className="select"
              value={form.server_type}
              onChange={(e) => set('server_type', e.target.value)}
            >
              {SERVER_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Minecraft Version {loadingVersions && '(loading…)'}</label>
            <select
              className="select"
              value={form.mc_version}
              onChange={(e) => set('mc_version', e.target.value)}
              disabled={loadingVersions || versions.length === 0}
            >
              {versions.length === 0 && <option>—</option>}
              {versions.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Min RAM (MB)</label>
            <input
              className="input"
              type="number"
              value={form.min_ram_mb}
              onChange={(e) => set('min_ram_mb', Number(e.target.value))}
            />
          </div>
          <div className="field">
            <label>Max RAM (MB)</label>
            <input
              className="input"
              type="number"
              value={form.max_ram_mb}
              onChange={(e) => set('max_ram_mb', Number(e.target.value))}
            />
          </div>

          <div className="field">
            <label>Port</label>
            <input
              className="input"
              type="number"
              value={form.port}
              onChange={(e) => set('port', Number(e.target.value))}
            />
          </div>
          <div className="field">
            <label>Max Players</label>
            <input
              className="input"
              type="number"
              value={form.max_players}
              onChange={(e) => set('max_players', Number(e.target.value))}
            />
          </div>

          <div className="field">
            <label>World Name</label>
            <input className="input" value={form.world_name} onChange={(e) => set('world_name', e.target.value)} />
          </div>
          <div className="field">
            <label>Difficulty</label>
            <select className="select" value={form.difficulty} onChange={(e) => set('difficulty', e.target.value)}>
              {['peaceful', 'easy', 'normal', 'hard'].map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Gamemode</label>
            <select className="select" value={form.gamemode} onChange={(e) => set('gamemode', e.target.value)}>
              {['survival', 'creative', 'adventure', 'spectator'].map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>MOTD</label>
            <input className="input" value={form.motd} onChange={(e) => set('motd', e.target.value)} />
          </div>

          <label className="field field-full" style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <input
              type="checkbox"
              checked={form.accept_eula}
              onChange={(e) => set('accept_eula', e.target.checked)}
            />
            <span>
              I accept the{' '}
              <a onClick={() => window.mcp?.openExternal('https://www.minecraft.net/eula')}>Minecraft EULA</a>
            </span>
          </label>
        </div>

        {installing && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ marginTop: 20 }}>
            <div className="stat-label" style={{ marginBottom: 8 }}>
              {progressMsg} — {Math.round(progress)}%
            </div>
            <div className="progress">
              <div className="progress-fill" style={{ width: `${progress}%` }} />
            </div>
          </motion.div>
        )}

        <div style={{ marginTop: 22, display: 'flex', gap: 12 }}>
          <button className="btn btn-primary" onClick={submit} disabled={installing}>
            {installing ? <span className="spinner" /> : <Icon.Plus size={18} />}
            {installing ? 'Installing…' : 'Create & Install'}
          </button>
          <button className="btn" onClick={() => navigate('/servers')} disabled={installing}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
