/** Servers page: list, search, favorite, and control all servers. */
import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { api, Server } from '../api/client'
import { Icon } from '../components/Icons'
import { PageHeader, StatusBadge } from '../components/Shared'
import { useUi } from '../store/ui'

export default function Servers(): React.ReactElement {
  const [servers, setServers] = useState<Server[]>([])
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<number | null>(null)
  const navigate = useNavigate()
  const toast = useUi((s) => s.toast)

  const load = async (): Promise<void> => {
    try {
      setServers(await api.servers.list())
    } catch (e) {
      toast({ title: 'Failed to load servers', message: String(e), kind: 'error' })
    }
  }

  useEffect(() => {
    load()
    const id = setInterval(load, 3000)
    return () => clearInterval(id)
  }, [])

  const act = async (id: number, fn: () => Promise<unknown>, label: string): Promise<void> => {
    setBusy(id)
    try {
      await fn()
      toast({ title: label, kind: 'success' })
      await load()
    } catch (e) {
      toast({ title: `${label} failed`, message: String(e), kind: 'error' })
    } finally {
      setBusy(null)
    }
  }

  const toggleFavorite = async (s: Server): Promise<void> => {
    await api.servers.update(s.id, { favorite: !s.favorite })
    load()
  }

  const remove = async (s: Server): Promise<void> => {
    if (!confirm(`Delete "${s.name}" and all its files? This cannot be undone.`)) return
    await act(s.id, () => api.servers.remove(s.id), 'Server deleted')
  }

  const duplicate = async (s: Server): Promise<void> => {
    const name = prompt('Name for the duplicate:', `${s.name} Copy`)
    if (name) await act(s.id, () => api.servers.duplicate(s.id, name), 'Server duplicated')
  }

  const importExisting = async (): Promise<void> => {
    const path = await window.mcp?.pickFolder()
    if (!path) return
    try {
      const info = await api.servers.inspect(path)
      if (info.already_imported) {
        toast({
          title: 'Already imported',
          message: `This folder is registered as "${info.already_imported.name}".`,
          kind: 'info'
        })
        return
      }
      if (!info.valid) {
        toast({
          title: 'No server found',
          message: 'That folder does not contain a server jar.',
          kind: 'error'
        })
        return
      }
      const summary =
        `Detected: ${info.server_type} ${info.mc_version || '(unknown version)'}\n` +
        `Jar: ${info.jar_name}\nPort: ${info.port}\n` +
        `EULA accepted: ${info.eula_accepted ? 'yes' : 'no'}\n\nImport this server?` +
        ' Files stay in place.'
      if (!confirm(summary)) return
      const name = prompt('Name for this server:', path.split(/[\\/]/).pop() || 'Imported server')
      if (!name) return
      const server = await api.servers.import(path, name)
      toast({ title: 'Server imported', message: server.name, kind: 'success' })
      await load()
    } catch (e) {
      toast({ title: 'Import failed', message: String(e), kind: 'error' })
    }
  }

  const checkUpdate = async (s: Server): Promise<void> => {
    try {
      const r = await api.updates.check(s.id)
      if (!r.update_available) {
        toast({ title: 'Up to date', message: s.name, kind: 'info' })
        return
      }
      if (confirm(`${r.detail}\n\nUpdate now? A backup is taken first.`)) {
        await act(s.id, () => api.updates.apply(s.id), 'Server updated')
      }
    } catch (e) {
      toast({ title: 'Update check failed', message: String(e), kind: 'error' })
    }
  }

  const filtered = servers.filter((s) =>
    (s.name + s.server_type + s.mc_version).toLowerCase().includes(query.toLowerCase())
  )

  return (
    <div>
      <PageHeader
        title="Servers"
        subtitle={`${servers.length} server${servers.length === 1 ? '' : 's'} configured`}
        actions={
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn" onClick={importExisting}>
              <Icon.Folder size={18} /> Import Existing
            </button>
            <button className="btn btn-primary" onClick={() => navigate('/create')}>
              <Icon.Plus size={18} /> New Server
            </button>
          </div>
        }
      />

      <div className="toolbar">
        <div className="search-box">
          <Icon.Search size={16} />
          <input
            className="input"
            placeholder="Search servers…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="card empty-state">
          <Icon.Servers size={40} />
          <div>
            <b>No servers yet</b>
            <div className="text-muted">Create your first Minecraft server to get started.</div>
          </div>
          <button className="btn btn-primary" onClick={() => navigate('/create')}>
            <Icon.Plus size={18} /> Create Server
          </button>
        </div>
      ) : (
        <div className="server-grid">
          {filtered.map((s) => {
            const running = s.status === 'running' || s.status === 'starting'
            return (
              <motion.div
                key={s.id}
                className="card server-card"
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                whileHover={{ y: -3 }}
              >
                <div className="server-card-top">
                  <div>
                    <div className="server-name">{s.name}</div>
                    <div className="server-meta">
                      <span className="server-type-pill">{s.server_type}</span> · {s.mc_version} · :{s.port}
                    </div>
                  </div>
                  <span
                    onClick={() => toggleFavorite(s)}
                    style={{ cursor: 'pointer', color: s.favorite ? 'var(--warning)' : 'var(--text-3)' }}
                    title="Favorite"
                  >
                    <Icon.Star size={18} />
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <StatusBadge status={s.status} />
                  <span className="text-dim" style={{ fontSize: '0.78rem' }}>
                    {s.max_ram_mb} MB RAM
                  </span>
                </div>

                <div className="server-actions">
                  {!running ? (
                    <button
                      className="btn btn-primary"
                      disabled={busy === s.id}
                      onClick={() => act(s.id, () => api.servers.start(s.id), 'Server starting')}
                    >
                      <Icon.Play size={16} /> Start
                    </button>
                  ) : (
                    <button
                      className="btn btn-danger"
                      disabled={busy === s.id}
                      onClick={() => act(s.id, () => api.servers.stop(s.id), 'Server stopping')}
                    >
                      <Icon.Stop size={16} /> Stop
                    </button>
                  )}
                  <button
                    className="btn"
                    disabled={busy === s.id}
                    onClick={() => act(s.id, () => api.servers.restart(s.id), 'Server restarting')}
                    title="Restart"
                  >
                    <Icon.Restart size={16} />
                  </button>
                  <button className="btn" onClick={() => navigate(`/console/${s.id}`)} title="Console">
                    <Icon.Console size={16} />
                  </button>
                  <button className="btn" onClick={() => window.mcp?.openPath(s.path)} title="Open folder">
                    <Icon.Folder size={16} />
                  </button>
                  <button className="btn" onClick={() => duplicate(s)} title="Duplicate">
                    <Icon.Copy size={16} />
                  </button>
                  <button className="btn" onClick={() => checkUpdate(s)} title="Check for updates">
                    <Icon.Backup size={16} />
                  </button>
                  <button className="btn btn-danger" onClick={() => remove(s)} title="Delete">
                    <Icon.Trash size={16} />
                  </button>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}
    </div>
  )
}
