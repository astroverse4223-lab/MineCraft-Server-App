/** Player manager: live players with moderation actions (RCON-backed). */
import React, { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import { api } from '../api/client'
import { Icon } from '../components/Icons'
import { PageHeader, ServerSelect } from '../components/Shared'
import { useServers } from '../hooks/useServers'
import { useUi } from '../store/ui'

const ACTIONS: { verb: string; label: string; needsExtra?: string }[] = [
  { verb: 'kick', label: 'Kick', needsExtra: 'reason' },
  { verb: 'ban', label: 'Ban', needsExtra: 'reason' },
  { verb: 'op', label: 'Op' },
  { verb: 'deop', label: 'De-op' },
  { verb: 'gamemode', label: 'Gamemode', needsExtra: 'survival|creative|adventure|spectator' },
  { verb: 'kill', label: 'Kill' },
  { verb: 'heal', label: 'Heal' },
  { verb: 'feed', label: 'Feed' },
  { verb: 'whitelist_add', label: 'Whitelist +' },
  { verb: 'message', label: 'Message', needsExtra: 'text' }
]

export default function Players(): React.ReactElement {
  const { servers, activeId, setActiveId, active } = useServers()
  const [players, setPlayers] = useState<string[]>([])
  const [max, setMax] = useState(0)
  const toast = useUi((s) => s.toast)

  useEffect(() => {
    if (activeId === null) return
    let live = true
    const tick = (): void => {
      api.players
        .list(activeId)
        .then((r) => {
          if (!live) return
          setPlayers(r.online)
          setMax(r.max)
        })
        .catch(() => undefined)
    }
    tick()
    const t = setInterval(tick, 4000)
    return () => {
      live = false
      clearInterval(t)
    }
  }, [activeId])

  const run = async (verb: string, player: string, needsExtra?: string): Promise<void> => {
    let extra = ''
    if (needsExtra) {
      extra = prompt(`Enter ${needsExtra} for ${verb} ${player}:`) ?? ''
      if (needsExtra !== 'reason' && needsExtra !== 'text' && !extra) return
    }
    try {
      await api.players.action(activeId!, verb, player, extra)
      toast({ title: `${verb} → ${player}`, kind: 'success' })
    } catch (e) {
      toast({ title: `${verb} failed`, message: String(e), kind: 'error' })
    }
  }

  return (
    <div>
      <PageHeader
        title="Players"
        subtitle={active ? `${active.name} · ${players.length}${max ? `/${max}` : ''} online` : 'Select a server'}
        actions={<ServerSelect servers={servers} value={activeId} onChange={setActiveId} />}
      />

      {players.length === 0 ? (
        <div className="card empty-state">
          <Icon.Users size={40} />
          <div>
            <b>No players online</b>
            <div className="text-muted">Players appear here when they join. The server must be running with RCON.</div>
          </div>
        </div>
      ) : (
        <div className="server-grid">
          {players.map((p) => (
            <motion.div
              key={p}
              className="card"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                <img
                  src={`https://mc-heads.net/avatar/${encodeURIComponent(p)}/40`}
                  alt={p}
                  width={40}
                  height={40}
                  style={{ borderRadius: 8, background: 'rgba(0,0,0,0.3)' }}
                  onError={(e) => ((e.target as HTMLImageElement).style.visibility = 'hidden')}
                />
                <div className="server-name">{p}</div>
              </div>
              <div className="server-actions">
                {ACTIONS.map((a) => (
                  <button
                    key={a.verb}
                    className={`btn ${a.verb === 'ban' || a.verb === 'kill' ? 'btn-danger' : ''}`}
                    style={{ fontSize: '0.78rem', padding: '6px 10px' }}
                    onClick={() => run(a.verb, p, a.needsExtra)}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  )
}
