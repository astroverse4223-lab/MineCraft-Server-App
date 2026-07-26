/** Scheduler: create and manage cron tasks (restart, backup, command, …). */
import React, { useEffect, useState } from 'react'
import { api, Task } from '../api/client'
import { Icon } from '../components/Icons'
import { PageHeader, ServerSelect } from '../components/Shared'
import { useServers } from '../hooks/useServers'
import { useUi } from '../store/ui'

const PRESETS: { label: string; cron: string }[] = [
  { label: 'Every hour', cron: '0 * * * *' },
  { label: 'Every 6 hours', cron: '0 */6 * * *' },
  { label: 'Daily 4 AM', cron: '0 4 * * *' },
  { label: 'Weekly (Sun 3 AM)', cron: '0 3 * * 0' }
]

export default function Scheduler(): React.ReactElement {
  const { servers, activeId, setActiveId } = useServers()
  const [tasks, setTasks] = useState<Task[]>([])
  const [name, setName] = useState('Nightly restart')
  const [action, setAction] = useState('restart')
  const [payload, setPayload] = useState('')
  const [cron, setCron] = useState('0 4 * * *')
  const toast = useUi((s) => s.toast)

  const load = (): void => {
    api.tasks.list().then(setTasks).catch(() => setTasks([]))
  }
  useEffect(load, [])

  const create = async (): Promise<void> => {
    if (activeId === null) {
      toast({ title: 'Select a server', kind: 'error' })
      return
    }
    try {
      await api.tasks.create({ server_id: activeId, name, action, payload, cron, enabled: true })
      toast({ title: 'Task scheduled', kind: 'success' })
      load()
    } catch (e) {
      toast({ title: 'Failed to schedule', message: String(e), kind: 'error' })
    }
  }

  const toggle = async (t: Task): Promise<void> => {
    await api.tasks.setEnabled(t.id, !t.enabled)
    load()
  }

  const remove = async (t: Task): Promise<void> => {
    await api.tasks.remove(t.id)
    load()
  }

  return (
    <div>
      <PageHeader title="Scheduler" subtitle="Automate restarts, backups, announcements and commands" />

      <div className="grid grid-2">
        <div className="card">
          <div className="stat-label" style={{ marginBottom: 14 }}>New Task</div>
          <div className="field" style={{ marginBottom: 12 }}>
            <label>Server</label>
            <ServerSelect servers={servers} value={activeId} onChange={setActiveId} />
          </div>
          <div className="field" style={{ marginBottom: 12 }}>
            <label>Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="field" style={{ marginBottom: 12 }}>
            <label>Action</label>
            <select className="select" value={action} onChange={(e) => setAction(e.target.value)}>
              {['restart', 'stop', 'backup', 'command', 'announce'].map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>
          {(action === 'command' || action === 'announce') && (
            <div className="field" style={{ marginBottom: 12 }}>
              <label>{action === 'command' ? 'Command' : 'Message'}</label>
              <input className="input" value={payload} onChange={(e) => setPayload(e.target.value)} />
            </div>
          )}
          <div className="field" style={{ marginBottom: 12 }}>
            <label>Cron schedule</label>
            <input className="input" value={cron} onChange={(e) => setCron(e.target.value)} style={{ fontFamily: 'monospace' }} />
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {PRESETS.map((p) => (
                <button key={p.cron} className="btn" style={{ fontSize: '0.72rem', padding: '4px 8px' }} onClick={() => setCron(p.cron)}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <button className="btn btn-primary" onClick={create}>
            <Icon.Plus size={16} /> Schedule Task
          </button>
        </div>

        <div className="card">
          <div className="stat-label" style={{ marginBottom: 14 }}>Scheduled Tasks</div>
          {tasks.length === 0 ? (
            <div className="text-dim">No tasks scheduled.</div>
          ) : (
            tasks.map((t) => (
              <div className="kv" key={t.id}>
                <span>
                  <b>{t.name}</b>
                  <div className="text-dim" style={{ fontSize: '0.75rem', fontFamily: 'monospace' }}>
                    {t.action} · {t.cron}
                  </div>
                </span>
                <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <button className="btn" style={{ padding: '4px 10px' }} onClick={() => toggle(t)}>
                    {t.enabled ? 'On' : 'Off'}
                  </button>
                  <button className="btn btn-danger" style={{ padding: '4px 10px' }} onClick={() => remove(t)}>
                    <Icon.Trash size={14} />
                  </button>
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
