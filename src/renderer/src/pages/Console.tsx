/** Live console: WebSocket log stream, ANSI-ish coloring, search, commands. */
import React, { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, openSocket, Server } from '../api/client'
import { Icon } from '../components/Icons'
import { PageHeader, StatusBadge } from '../components/Shared'
import { useUi } from '../store/ui'

interface Line {
  timestamp: string
  text: string
}

/** Classify a log line for coloring based on common Minecraft log markers. */
function lineClass(text: string): string {
  if (/ERROR|SEVERE|Exception|OutOfMemory/i.test(text)) return 'log-error'
  if (/WARN/i.test(text)) return 'log-warn'
  if (/Done \(|joined the game/i.test(text)) return 'log-success'
  return 'log-info'
}

export default function Console(): React.ReactElement {
  const { id } = useParams()
  const [servers, setServers] = useState<Server[]>([])
  const [activeId, setActiveId] = useState<number | null>(id ? Number(id) : null)
  const [lines, setLines] = useState<Line[]>([])
  const [command, setCommand] = useState('')
  const [filter, setFilter] = useState('')
  const [autoscroll, setAutoscroll] = useState(true)
  const [connected, setConnected] = useState(false)
  const history = useRef<string[]>([])
  const historyIdx = useRef(-1)
  const wsRef = useRef<WebSocket | null>(null)
  const outputRef = useRef<HTMLDivElement>(null)
  const toast = useUi((s) => s.toast)

  useEffect(() => {
    api.servers.list().then((list) => {
      setServers(list)
      if (activeId === null && list.length) setActiveId(list[0].id)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // (Re)connect the WebSocket when the active server changes.
  useEffect(() => {
    if (activeId === null) return
    setLines([])
    let closed = false

    const connect = async (): Promise<void> => {
      const ws = await openSocket(`/api/servers/${activeId}/console/ws`)
      wsRef.current = ws
      ws.onopen = () => setConnected(true)
      ws.onclose = () => setConnected(false)
      ws.onmessage = (event) => {
        const msg = JSON.parse(event.data)
        if (msg.type === 'line') {
          setLines((prev) => [...prev.slice(-1999), { timestamp: msg.timestamp, text: msg.text }])
        } else if (msg.type === 'error') {
          toast({ title: 'Console', message: msg.message, kind: 'error' })
        }
      }
    }
    connect()

    return () => {
      closed = true
      wsRef.current?.close()
      void closed
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId])

  // Auto-scroll to the newest line.
  useEffect(() => {
    if (autoscroll && outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight
    }
  }, [lines, autoscroll])

  const send = (): void => {
    const cmd = command.trim()
    if (!cmd) return
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'command', command: cmd }))
      history.current.push(cmd)
      historyIdx.current = history.current.length
      setCommand('')
    } else {
      toast({ title: 'Not connected', message: 'Server may be stopped', kind: 'error' })
    }
  }

  const onKey = (e: React.KeyboardEvent): void => {
    if (e.key === 'Enter') send()
    else if (e.key === 'ArrowUp') {
      if (historyIdx.current > 0) {
        historyIdx.current--
        setCommand(history.current[historyIdx.current] ?? '')
      }
    } else if (e.key === 'ArrowDown') {
      if (historyIdx.current < history.current.length - 1) {
        historyIdx.current++
        setCommand(history.current[historyIdx.current] ?? '')
      }
    }
  }

  const visible = filter
    ? lines.filter((l) => l.text.toLowerCase().includes(filter.toLowerCase()))
    : lines

  const copyAll = (): void => {
    navigator.clipboard.writeText(lines.map((l) => `[${l.timestamp}] ${l.text}`).join('\n'))
    toast({ title: 'Console copied to clipboard', kind: 'success' })
  }

  const activeServer = servers.find((s) => s.id === activeId)

  return (
    <div className="console-wrap">
      <PageHeader
        title="Console"
        subtitle={activeServer ? `${activeServer.name} · ${activeServer.mc_version}` : 'Select a server'}
        actions={activeServer && <StatusBadge status={connected ? activeServer.status : 'stopped'} />}
      />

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
        <div className="search-box">
          <Icon.Search size={16} />
          <input
            className="input"
            placeholder="Filter output…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: '0.82rem' }} className="text-muted">
          <input type="checkbox" checked={autoscroll} onChange={(e) => setAutoscroll(e.target.checked)} />
          Auto-scroll
        </label>
        <button className="btn" onClick={copyAll} title="Copy">
          <Icon.Copy size={16} />
        </button>
        <button className="btn" onClick={() => setLines([])} title="Clear">
          <Icon.Trash size={16} />
        </button>
      </div>

      <div className="console-output" ref={outputRef}>
        {visible.length === 0 ? (
          <div className="text-dim">No output yet. Start the server to see live logs.</div>
        ) : (
          visible.map((l, i) => (
            <div className="console-line" key={i}>
              <span className="console-ts">{l.timestamp}</span>
              <span className={lineClass(l.text)}>{l.text}</span>
            </div>
          ))
        )}
      </div>

      <div className="console-input-row">
        <input
          className="input"
          placeholder="Type a command (e.g. say hello, op Steve, time set day)…"
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          onKeyDown={onKey}
          style={{ fontFamily: 'monospace' }}
        />
        <button className="btn btn-primary" onClick={send}>
          Send
        </button>
      </div>
    </div>
  )
}
