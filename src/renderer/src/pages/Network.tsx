/** Network tools: IP info, port checker, Java installations. */
import React, { useEffect, useState } from 'react'
import { api } from '../api/client'
import { Icon } from '../components/Icons'
import { PageHeader } from '../components/Shared'
import { useUi } from '../store/ui'

export default function Network(): React.ReactElement {
  const [net, setNet] = useState<{ local_ip: string; public_ip: string | null; hostname: string } | null>(null)
  const [java, setJava] = useState<{ path: string; version: string; major: number }[]>([])
  const [port, setPort] = useState(25565)
  const [portFree, setPortFree] = useState<boolean | null>(null)
  const toast = useUi((s) => s.toast)

  useEffect(() => {
    api.system.network().then(setNet).catch(() => undefined)
    api.system.java().then((r) => setJava(r.installs)).catch(() => undefined)
  }, [])

  const checkPort = async (): Promise<void> => {
    try {
      const res = await api.system.portStatus(port)
      setPortFree(res.free)
    } catch (e) {
      toast({ title: 'Port check failed', message: String(e), kind: 'error' })
    }
  }

  return (
    <div>
      <PageHeader title="Network & Java" subtitle="Connection diagnostics and runtime detection" />

      <div className="grid grid-2">
        <div className="card">
          <div className="stat-label" style={{ marginBottom: 12 }}>Connection</div>
          <div className="kv"><span className="kv-key">Hostname</span><span>{net?.hostname ?? '…'}</span></div>
          <div className="kv"><span className="kv-key">Local IP</span><span>{net?.local_ip ?? '…'}</span></div>
          <div className="kv"><span className="kv-key">Public IP</span><span>{net?.public_ip ?? 'Unavailable'}</span></div>
        </div>

        <div className="card">
          <div className="stat-label" style={{ marginBottom: 12 }}>Port Checker</div>
          <div style={{ display: 'flex', gap: 10 }}>
            <input
              className="input"
              type="number"
              value={port}
              onChange={(e) => setPort(Number(e.target.value))}
            />
            <button className="btn btn-primary" onClick={checkPort}>
              <Icon.Network size={16} /> Check
            </button>
          </div>
          {portFree !== null && (
            <div style={{ marginTop: 14 }} className={portFree ? 'log-success' : 'log-warn'}>
              Port {port} is {portFree ? 'available' : 'in use'}.
            </div>
          )}
          <p className="text-dim" style={{ marginTop: 14, fontSize: '0.8rem' }}>
            To allow external players, forward this TCP port on your router to this machine's local IP.
          </p>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="stat-label" style={{ marginBottom: 12 }}>Detected Java Installations</div>
        {java.length === 0 ? (
          <div className="text-dim">No Java runtimes detected. Install a JDK to run servers.</div>
        ) : (
          java.map((j) => (
            <div className="kv" key={j.path}>
              <span className="kv-key">Java {j.major}</span>
              <span className="text-muted" style={{ fontSize: '0.8rem' }}>{j.path}</span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
