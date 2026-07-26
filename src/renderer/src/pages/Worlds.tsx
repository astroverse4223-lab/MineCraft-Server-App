/** World manager: list, clone, rename, export, delete worlds. */
import React, { useEffect, useState } from 'react'
import { api, WorldInfo } from '../api/client'
import { Icon } from '../components/Icons'
import { PageHeader, ServerSelect } from '../components/Shared'
import { useServers } from '../hooks/useServers'
import { useUi } from '../store/ui'

function humanSize(bytes: number): string {
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(0)} KB`
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`
}

export default function Worlds(): React.ReactElement {
  const { servers, activeId, setActiveId, active } = useServers()
  const [worlds, setWorlds] = useState<WorldInfo[]>([])
  const toast = useUi((s) => s.toast)

  const load = (): void => {
    if (activeId === null) return
    api.worlds.list(activeId).then(setWorlds).catch(() => setWorlds([]))
  }

  useEffect(load, [activeId])

  const clone = async (name: string): Promise<void> => {
    const newName = prompt('New world name:', `${name}-copy`)
    if (!newName) return
    try {
      await api.worlds.clone(activeId!, name, newName)
      toast({ title: 'World cloned', kind: 'success' })
      load()
    } catch (e) {
      toast({ title: 'Clone failed', message: String(e), kind: 'error' })
    }
  }

  const rename = async (name: string): Promise<void> => {
    const newName = prompt('Rename world to:', name)
    if (!newName || newName === name) return
    await api.worlds.rename(activeId!, name, newName)
    toast({ title: 'World renamed', kind: 'success' })
    load()
  }

  const exportWorld = async (name: string): Promise<void> => {
    try {
      const r = await api.worlds.export(activeId!, name)
      toast({ title: 'World exported', message: r.path, kind: 'success' })
    } catch (e) {
      toast({ title: 'Export failed', message: String(e), kind: 'error' })
    }
  }

  const remove = async (name: string): Promise<void> => {
    if (!confirm(`Delete world "${name}" and its Nether/End? This cannot be undone.`)) return
    await api.worlds.remove(activeId!, name)
    toast({ title: 'World deleted', kind: 'success' })
    load()
  }

  return (
    <div>
      <PageHeader
        title="Worlds"
        subtitle={active ? active.name : 'Select a server'}
        actions={<ServerSelect servers={servers} value={activeId} onChange={setActiveId} />}
      />

      {worlds.length === 0 ? (
        <div className="card empty-state">
          <Icon.Disk size={40} />
          <div className="text-muted">No worlds found. Start the server once to generate a world.</div>
        </div>
      ) : (
        <div className="server-grid">
          {worlds.map((w) => (
            <div key={w.name} className="card">
              <div className="server-name">{w.name}</div>
              <div className="server-meta" style={{ marginBottom: 12 }}>
                {humanSize(w.size_bytes)}
                {w.has_nether && ' · Nether'}
                {w.has_end && ' · End'}
              </div>
              <div className="server-actions">
                <button className="btn" onClick={() => clone(w.name)}><Icon.Copy size={14} /> Clone</button>
                <button className="btn" onClick={() => rename(w.name)}>Rename</button>
                <button className="btn" onClick={() => exportWorld(w.name)}><Icon.Backup size={14} /> Export</button>
                <button className="btn btn-danger" onClick={() => remove(w.name)}><Icon.Trash size={14} /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
