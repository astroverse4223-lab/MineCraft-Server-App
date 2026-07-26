/** Dashboard: host metrics, per-server metrics, and live performance graphs. */
import React, { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import { api, ServerMetric, SystemStats } from '../api/client'
import { Icon } from '../components/Icons'
import { PageHeader, StatCard, StatusBadge } from '../components/Shared'

interface Point {
  t: string
  cpu: number
  ram: number
}

const MAX_POINTS = 30

export default function Dashboard(): React.ReactElement {
  const [stats, setStats] = useState<SystemStats | null>(null)
  const [metrics, setMetrics] = useState<ServerMetric[]>([])
  const [history, setHistory] = useState<Point[]>([])
  const [net, setNet] = useState<{ local_ip: string; public_ip: string | null } | null>(null)
  const timer = useRef<ReturnType<typeof setInterval>>()
  const navigate = useNavigate()

  useEffect(() => {
    api.system.network().then(setNet).catch(() => undefined)

    const tick = async (): Promise<void> => {
      try {
        const [s, m] = await Promise.all([api.system.stats(), api.system.metrics()])
        setStats(s)
        setMetrics(m.metrics)
        setHistory((prev) => {
          const point = {
            t: new Date().toLocaleTimeString([], { minute: '2-digit', second: '2-digit' }),
            cpu: s.cpu_percent,
            ram: s.ram_percent
          }
          return [...prev, point].slice(-MAX_POINTS)
        })
      } catch {
        /* backend may still be starting */
      }
    }
    tick()
    timer.current = setInterval(tick, 2000)
    return () => clearInterval(timer.current)
  }, [])

  const running = metrics.filter((m) => m.status === 'running').length
  const totalPlayers = metrics.reduce((sum, m) => sum + m.player_count, 0)

  return (
    <div>
      <PageHeader title="Dashboard" subtitle="Real-time overview of your servers and host machine" />

      <div className="grid grid-4">
        <StatCard
          label="CPU Usage"
          value={`${stats?.cpu_percent ?? 0}%`}
          percent={stats?.cpu_percent}
          icon={<Icon.Cpu size={20} />}
        />
        <StatCard
          label="Memory"
          value={`${stats?.ram_percent ?? 0}%`}
          percent={stats?.ram_percent}
          sub={stats ? `${(stats.ram_used_mb / 1024).toFixed(1)} / ${(stats.ram_total_mb / 1024).toFixed(1)} GB` : ''}
          icon={<Icon.Memory size={20} />}
        />
        <StatCard
          label="Disk"
          value={`${stats?.disk_percent ?? 0}%`}
          percent={stats?.disk_percent}
          sub={stats ? `${stats.disk_used_gb} / ${stats.disk_total_gb} GB` : ''}
          icon={<Icon.Disk size={20} />}
        />
        <StatCard
          label="Players Online"
          value={totalPlayers}
          sub={`${running} server${running === 1 ? '' : 's'} running`}
          icon={<Icon.Users size={20} />}
        />
      </div>

      <div className="grid grid-2" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="stat-label" style={{ marginBottom: 12 }}>CPU %</div>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={history}>
              <defs>
                <linearGradient id="cpuGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="t" tick={{ fontSize: 10, fill: 'var(--text-3)' }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: 'var(--text-3)' }} width={28} />
              <Tooltip contentStyle={{ background: 'var(--surface-strong)', border: '1px solid var(--border)', borderRadius: 8 }} />
              <Area type="monotone" dataKey="cpu" stroke="var(--accent)" fill="url(#cpuGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="card">
          <div className="stat-label" style={{ marginBottom: 12 }}>Memory %</div>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={history}>
              <defs>
                <linearGradient id="ramGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#60a5fa" stopOpacity={0.5} />
                  <stop offset="100%" stopColor="#60a5fa" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="t" tick={{ fontSize: 10, fill: 'var(--text-3)' }} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: 'var(--text-3)' }} width={28} />
              <Tooltip contentStyle={{ background: 'var(--surface-strong)', border: '1px solid var(--border)', borderRadius: 8 }} />
              <Area type="monotone" dataKey="ram" stroke="#60a5fa" fill="url(#ramGrad)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-2" style={{ marginTop: 16 }}>
        <div className="card">
          <div className="stat-label" style={{ marginBottom: 14 }}>Running Servers</div>
          {metrics.length === 0 ? (
            <div className="text-muted">No servers are currently running.</div>
          ) : (
            metrics.map((m) => (
              <div
                key={m.server_id}
                className="kv"
                style={{ cursor: 'pointer' }}
                onClick={() => navigate(`/console/${m.server_id}`)}
              >
                <span className="kv-key">{m.name}</span>
                <span style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                  <span className="text-muted">{m.cpu_percent}% CPU</span>
                  <span className="text-muted">{Math.round(m.memory_mb)} MB</span>
                  <span className="text-muted">{m.player_count} 👤</span>
                  <StatusBadge status={m.status} />
                </span>
              </div>
            ))
          )}
        </div>
        <div className="card">
          <div className="stat-label" style={{ marginBottom: 14 }}>Network</div>
          <div className="kv"><span className="kv-key">Local IP</span><span>{net?.local_ip ?? '…'}</span></div>
          <div className="kv"><span className="kv-key">Public IP</span><span>{net?.public_ip ?? '…'}</span></div>
          <div className="kv"><span className="kv-key">Network In</span><span>{stats?.net_recv_mb ?? 0} MB</span></div>
          <div className="kv"><span className="kv-key">Network Out</span><span>{stats?.net_sent_mb ?? 0} MB</span></div>
        </div>
      </div>
    </div>
  )
}
