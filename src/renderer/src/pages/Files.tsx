/** File manager + server.properties editor for a selected server. */
import React, { useEffect, useState } from 'react'
import { api, Server } from '../api/client'
import { Icon } from '../components/Icons'
import { PageHeader } from '../components/Shared'
import { useUi } from '../store/ui'

interface Entry {
  name: string
  path: string
  is_dir: boolean
  size: number
  editable: boolean
}

function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`
}

export default function Files(): React.ReactElement {
  const [servers, setServers] = useState<Server[]>([])
  const [activeId, setActiveId] = useState<number | null>(null)
  const [path, setPath] = useState('')
  const [entries, setEntries] = useState<Entry[]>([])
  const [editing, setEditing] = useState<{ path: string; content: string } | null>(null)
  const toast = useUi((s) => s.toast)

  useEffect(() => {
    api.servers.list().then((list) => {
      setServers(list)
      if (list.length) setActiveId(list[0].id)
    })
  }, [])

  const load = async (p = ''): Promise<void> => {
    if (activeId === null) return
    try {
      const res = await api.files.list(activeId, p)
      setEntries(res.entries)
      setPath(p)
      setEditing(null)
    } catch (e) {
      toast({ title: 'Failed to open folder', message: String(e), kind: 'error' })
    }
  }

  useEffect(() => {
    if (activeId !== null) load('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId])

  const open = async (entry: Entry): Promise<void> => {
    if (entry.is_dir) return load(entry.path)
    if (!entry.editable) {
      toast({ title: 'Not a text file', message: entry.name, kind: 'info' })
      return
    }
    const res = await api.files.read(activeId!, entry.path)
    setEditing({ path: entry.path, content: res.content })
  }

  const save = async (): Promise<void> => {
    if (!editing || activeId === null) return
    try {
      await api.files.write(activeId, editing.path, editing.content)
      toast({ title: 'File saved', message: editing.path, kind: 'success' })
    } catch (e) {
      toast({ title: 'Save failed', message: String(e), kind: 'error' })
    }
  }

  const goUp = (): void => {
    const parts = path.split('/').filter(Boolean)
    parts.pop()
    load(parts.join('/'))
  }

  return (
    <div>
      <PageHeader title="Files" subtitle="Browse and edit server files" />

      <div className="toolbar">
        <select
          className="select"
          style={{ maxWidth: 220 }}
          value={activeId ?? ''}
          onChange={(e) => setActiveId(Number(e.target.value))}
        >
          {servers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <span className="text-muted" style={{ fontSize: '0.85rem' }}>
          /{path}
        </span>
      </div>

      <div className="grid grid-2">
        <div className="card">
          {path && (
            <div className="file-row" onClick={goUp}>
              <Icon.Folder size={18} /> ..
            </div>
          )}
          {entries.map((e) => (
            <div className="file-row" key={e.path} onClick={() => open(e)}>
              {e.is_dir ? <Icon.Folder size={18} /> : <Icon.Files size={18} />}
              <span style={{ flex: 1 }}>{e.name}</span>
              {!e.is_dir && <span className="text-dim" style={{ fontSize: '0.78rem' }}>{humanSize(e.size)}</span>}
            </div>
          ))}
          {entries.length === 0 && <div className="text-dim">Empty folder</div>}
        </div>

        <div className="card">
          {editing ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                <span className="stat-label">{editing.path}</span>
                <button className="btn btn-primary" onClick={save}>
                  Save
                </button>
              </div>
              <textarea
                className="textarea"
                style={{ height: 'calc(100vh - 320px)', fontFamily: 'monospace', resize: 'none' }}
                value={editing.content}
                onChange={(e) => setEditing({ ...editing, content: e.target.value })}
              />
            </>
          ) : (
            <div className="text-dim">Select an editable file to view and edit its contents.</div>
          )}
        </div>
      </div>
    </div>
  )
}
