/** Backups: create, restore, delete, and per-server retention rules. */
import React, { useEffect, useState } from 'react'
import { api, Backup } from '../api/client'
import { Icon } from '../components/Icons'
import { PageHeader, ServerSelect, Spinner } from '../components/Shared'
import { useServers } from '../hooks/useServers'
import { useUi } from '../store/ui'

function formatSize(bytes: number): string {
  if (bytes >= 1 << 30) return `${(bytes / (1 << 30)).toFixed(2)} GB`
  if (bytes >= 1 << 20) return `${(bytes / (1 << 20)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export default function Backups(): React.ReactElement {
  const { servers, activeId, setActiveId, active, reload } = useServers()
  const [backups, setBackups] = useState<Backup[]>([])
  const [busy, setBusy] = useState(false)
  const [keep, setKeep] = useState<number>(0)
  const toast = useUi((s) => s.toast)

  const load = (): void => {
    if (activeId === null) return
    api.backups
      .list(activeId)
      .then(setBackups)
      .catch(() => setBackups([]))
  }

  useEffect(load, [activeId])
  useEffect(() => {
    setKeep(active?.backup_keep ?? 0)
  }, [active?.id])

  const create = async (): Promise<void> => {
    if (activeId === null) return
    setBusy(true)
    try {
      await api.backups.create(activeId)
      toast({ title: 'Backup created', kind: 'success' })
      load()
    } catch (e) {
      toast({ title: 'Backup failed', message: String(e), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const restore = async (b: Backup): Promise<void> => {
    if (activeId === null) return
    if (!confirm(`Restore "${b.filename}"?\n\nThis overwrites the current server files.`)) return
    setBusy(true)
    try {
      await api.backups.restore(activeId, b.id)
      toast({ title: 'Backup restored', kind: 'success' })
    } catch (e) {
      toast({ title: 'Restore failed', message: String(e), kind: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const remove = async (b: Backup): Promise<void> => {
    if (activeId === null) return
    if (!confirm(`Delete backup "${b.filename}"?`)) return
    try {
      await api.backups.remove(activeId, b.id)
      load()
    } catch (e) {
      toast({ title: 'Delete failed', message: String(e), kind: 'error' })
    }
  }

  const saveRetention = async (): Promise<void> => {
    if (activeId === null) return
    try {
      await api.servers.update(activeId, { backup_keep: keep })
      reload()
      toast({
        title: 'Retention saved',
        message: keep > 0 ? `Keeping the newest ${keep} backups` : 'Keeping all backups',
        kind: 'success'
      })
      load()
    } catch (e) {
      toast({ title: 'Save failed', message: String(e), kind: 'error' })
    }
  }

  const totalBytes = backups.reduce((sum, b) => sum + (b.size_bytes || 0), 0)

  return (
    <div>
      <PageHeader
        title="Backups"
        subtitle={
          active
            ? `${backups.length} backup${backups.length === 1 ? '' : 's'} · ${formatSize(totalBytes)} on disk`
            : 'Select a server'
        }
        actions={
          <div style={{ display: 'flex', gap: 10 }}>
            <ServerSelect servers={servers} value={activeId} onChange={setActiveId} />
            <button className="btn btn-primary" onClick={create} disabled={busy || activeId === null}>
              {busy ? <Spinner /> : <Icon.Backup size={16} />} Back Up Now
            </button>
          </div>
        }
      />

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="stat-label" style={{ marginBottom: 10 }}>Retention</div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="text-dim" style={{ fontSize: '0.85rem' }}>Keep the newest</span>
          <input
            className="input"
            type="number"
            min={0}
            max={500}
            style={{ width: 90 }}
            value={keep}
            onChange={(e) => setKeep(Math.max(0, Number(e.target.value) || 0))}
          />
          <span className="text-dim" style={{ fontSize: '0.85rem' }}>
            backups (0 = keep everything). Older backups are deleted automatically after each new backup.
          </span>
          <button className="btn" onClick={saveRetention} disabled={activeId === null}>
            Save
          </button>
        </div>
      </div>

      <div className="card">
        {backups.length === 0 ? (
          <div className="empty-state" style={{ border: 'none' }}>
            <Icon.Backup size={36} />
            <div>
              <b>No backups yet</b>
              <div className="text-muted">
                Create one now, or schedule automatic backups on the Scheduler page.
              </div>
            </div>
          </div>
        ) : (
          backups.map((b) => (
            <div
              key={b.id}
              className="kv"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '10px 0',
                gap: 12
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {b.filename}
                </div>
                <div className="text-dim" style={{ fontSize: '0.78rem' }}>
                  {b.created_at} · {formatSize(b.size_bytes || 0)}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                <button className="btn" disabled={busy} onClick={() => restore(b)}>
                  Restore
                </button>
                <button className="btn btn-danger" onClick={() => remove(b)} title="Delete">
                  <Icon.Trash size={15} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
