/** Logs: structured event log plus a raw server log-file browser. */
import React, { useEffect, useState } from 'react'
import { api, LogEntry, LogFileEntry } from '../api/client'
import { Icon } from '../components/Icons'
import { PageHeader, ServerSelect } from '../components/Shared'
import { useServers } from '../hooks/useServers'
import { useUi } from '../store/ui'

const CATEGORIES = ['', 'join', 'command', 'crash', 'backup', 'restore', 'update', 'admin']

function formatSize(bytes: number): string {
  if (bytes >= 1 << 20) return `${(bytes / (1 << 20)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** Color a raw log line by severity so problems stand out. */
function lineStyle(line: string): React.CSSProperties {
  if (/\b(ERROR|SEVERE|FATAL)\b|Exception|\tat /.test(line)) return { color: 'var(--danger, #f87171)' }
  if (/\bWARN(ING)?\b/.test(line)) return { color: 'var(--warning, #fbbf24)' }
  if (/joined the game|left the game/.test(line)) return { color: 'var(--accent, #4ade80)' }
  return {}
}

function EventLog(): React.ReactElement {
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const toast = useUi((s) => s.toast)

  const load = (): void => {
    api.logs
      .query({ category: category || undefined, search: search || undefined, limit: 500 })
      .then((r) => setLogs(r.logs))
      .catch(() => setLogs([]))
  }

  useEffect(load, [category])

  const exportLogs = (): void => {
    const text = logs.map((l) => `[${l.created_at}] (${l.category}) ${l.message}`).join('\n')
    navigator.clipboard.writeText(text)
    toast({ title: 'Logs copied to clipboard', kind: 'success' })
  }

  return (
    <>
      <div className="toolbar">
        <select className="select" style={{ maxWidth: 180 }} value={category} onChange={(e) => setCategory(e.target.value)}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c || 'All categories'}</option>
          ))}
        </select>
        <div className="search-box">
          <Icon.Search size={16} />
          <input
            className="input"
            placeholder="Search logs…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
          />
        </div>
        <button className="btn" onClick={load}>Refresh</button>
        <button className="btn" onClick={exportLogs}>
          <Icon.Copy size={16} /> Export
        </button>
      </div>

      <div className="card" style={{ fontFamily: 'monospace', fontSize: '0.82rem' }}>
        {logs.length === 0 ? (
          <div className="text-dim">No log entries.</div>
        ) : (
          logs.map((l) => (
            <div className="kv" key={l.id} style={{ padding: '6px 0' }}>
              <span>
                <span className="text-dim">{l.created_at}</span>{' '}
                <span className={`badge badge-${l.category === 'crash' ? 'crashed' : 'running'}`} style={{ fontSize: '0.65rem' }}>
                  {l.category}
                </span>{' '}
                {l.message}
              </span>
            </div>
          ))
        )}
      </div>
    </>
  )
}

function FileViewer(): React.ReactElement {
  const { servers, activeId, setActiveId } = useServers()
  const [files, setFiles] = useState<LogFileEntry[]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [content, setContent] = useState('')
  const [filter, setFilter] = useState<'all' | 'problems'>('all')
  const toast = useUi((s) => s.toast)

  useEffect(() => {
    if (activeId === null) return
    setSelected(null)
    setContent('')
    api.logfiles
      .list(activeId)
      .then((r) => setFiles(r.files))
      .catch(() => setFiles([]))
  }, [activeId])

  const open = (name: string): void => {
    if (activeId === null) return
    setSelected(name)
    setContent('Loading…')
    api.logfiles
      .read(activeId, name, 1000)
      .then((r) => setContent(r.content || '(empty file)'))
      .catch((e) => {
        setContent('')
        toast({ title: 'Failed to read file', message: String(e), kind: 'error' })
      })
  }

  const lines = content.split('\n')
  const visible =
    filter === 'problems'
      ? lines.filter((l) => /\b(ERROR|SEVERE|FATAL|WARN(ING)?)\b|Exception|\tat /.test(l))
      : lines

  return (
    <>
      <div className="toolbar">
        <ServerSelect servers={servers} value={activeId} onChange={setActiveId} />
        {selected && (
          <>
            <select
              className="select"
              style={{ maxWidth: 170 }}
              value={filter}
              onChange={(e) => setFilter(e.target.value as 'all' | 'problems')}
            >
              <option value="all">All lines</option>
              <option value="problems">Errors & warnings</option>
            </select>
            <button
              className="btn"
              onClick={() => {
                navigator.clipboard.writeText(visible.join('\n'))
                toast({ title: 'Copied to clipboard', kind: 'success' })
              }}
            >
              <Icon.Copy size={16} /> Copy
            </button>
          </>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 16, alignItems: 'start' }}>
        <div className="card" style={{ maxHeight: '62vh', overflowY: 'auto', padding: 10 }}>
          {files.length === 0 ? (
            <div className="text-dim" style={{ padding: 8 }}>
              No log files yet. Start the server once to generate them.
            </div>
          ) : (
            files.map((f) => (
              <div
                key={f.name}
                onClick={() => open(f.name)}
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  cursor: 'pointer',
                  background: selected === f.name ? 'var(--surface-2, rgba(255,255,255,0.06))' : 'transparent'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  {f.kind === 'crash' && (
                    <span className="badge badge-crashed" style={{ fontSize: '0.6rem' }}>crash</span>
                  )}
                  <span
                    style={{
                      fontSize: '0.8rem',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {f.name.split('/').pop()}
                  </span>
                </div>
                <div className="text-dim" style={{ fontSize: '0.68rem' }}>
                  {new Date(f.modified * 1000).toLocaleString()} · {formatSize(f.size)}
                </div>
              </div>
            ))
          )}
        </div>

        <div
          className="card"
          style={{
            fontFamily: 'monospace',
            fontSize: '0.78rem',
            maxHeight: '62vh',
            overflow: 'auto',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word'
          }}
        >
          {!selected ? (
            <div className="text-dim">Select a log file to view it.</div>
          ) : visible.length === 0 ? (
            <div className="text-dim">No matching lines.</div>
          ) : (
            visible.map((l, i) => (
              <div key={i} style={lineStyle(l)}>
                {l || ' '}
              </div>
            ))
          )}
        </div>
      </div>
    </>
  )
}

export default function Logs(): React.ReactElement {
  const [tab, setTab] = useState<'events' | 'files'>('events')

  return (
    <div>
      <PageHeader
        title="Logs"
        subtitle="App events, server log files, and crash reports"
        actions={
          <div style={{ display: 'flex', gap: 8 }}>
            <button className={`btn ${tab === 'events' ? 'btn-primary' : ''}`} onClick={() => setTab('events')}>
              Events
            </button>
            <button className={`btn ${tab === 'files' ? 'btn-primary' : ''}`} onClick={() => setTab('files')}>
              Server Files
            </button>
          </div>
        }
      />
      {tab === 'events' ? <EventLog /> : <FileViewer />}
    </div>
  )
}
