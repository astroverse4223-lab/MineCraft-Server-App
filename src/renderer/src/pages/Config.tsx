/** Graphical server.properties editor driven by friendly field metadata,
 *  plus server icon upload and a MOTD editor with live color-code preview. */
import React, { useEffect, useRef, useState } from 'react'
import { api, ConfigField } from '../api/client'
import { PageHeader, ServerSelect } from '../components/Shared'
import { useServers } from '../hooks/useServers'
import { useUi } from '../store/ui'

// Minecraft legacy formatting: §0-§f colors, §l/§o/§n/§m styles, §r reset.
const MC_COLORS: Record<string, string> = {
  '0': '#000000', '1': '#0000AA', '2': '#00AA00', '3': '#00AAAA',
  '4': '#AA0000', '5': '#AA00AA', '6': '#FFAA00', '7': '#AAAAAA',
  '8': '#555555', '9': '#5555FF', a: '#55FF55', b: '#55FFFF',
  c: '#FF5555', d: '#FF55FF', e: '#FFFF55', f: '#FFFFFF'
}

/** Render a MOTD string (with & or § codes) as styled spans. */
function MotdPreview({ text }: { text: string }): React.ReactElement {
  const lines = text.split('\n').slice(0, 2)
  return (
    <div
      style={{
        background: '#1e1e1e',
        border: '1px solid #333',
        borderRadius: 8,
        padding: '10px 14px',
        fontFamily: 'monospace',
        fontSize: '0.95rem',
        color: '#AAAAAA',
        minHeight: 52
      }}
    >
      {lines.map((line, i) => {
        const spans: React.ReactNode[] = []
        let color = '#AAAAAA'
        let bold = false
        let italic = false
        let underline = false
        let strike = false
        let buffer = ''
        let key = 0
        const flush = (): void => {
          if (!buffer) return
          spans.push(
            <span
              key={key++}
              style={{
                color,
                fontWeight: bold ? 700 : 400,
                fontStyle: italic ? 'italic' : 'normal',
                textDecoration:
                  [underline && 'underline', strike && 'line-through'].filter(Boolean).join(' ') ||
                  'none'
              }}
            >
              {buffer}
            </span>
          )
          buffer = ''
        }
        for (let j = 0; j < line.length; j++) {
          const ch = line[j]
          if ((ch === '§' || ch === '&') && j + 1 < line.length) {
            const code = line[j + 1].toLowerCase()
            if (MC_COLORS[code] || 'lonmkr'.includes(code)) {
              flush()
              if (MC_COLORS[code]) {
                color = MC_COLORS[code]
              } else if (code === 'l') bold = true
              else if (code === 'o') italic = true
              else if (code === 'n') underline = true
              else if (code === 'm') strike = true
              else if (code === 'r') {
                color = '#AAAAAA'
                bold = italic = underline = strike = false
              }
              j++
              continue
            }
          }
          buffer += ch
        }
        flush()
        return <div key={i}>{spans.length ? spans : <span>&nbsp;</span>}</div>
      })}
    </div>
  )
}

/** server.properties stores § as the § escape; decode for editing. */
function decodeMotd(raw: string): string {
  return raw.replace(/\\u00[aA]7/g, '§').replace(/\\n/g, '\n')
}

/** Encode for server.properties: § / & codes → §, newline → \n. */
function encodeMotd(text: string): string {
  return text
    .replace(/[§&](?=[0-9a-fk-orA-FK-OR])/g, '\\u00A7')
    .replace(/§/g, '\\u00A7')
    .replace(/\n/g, '\\n')
}

export default function Config(): React.ReactElement {
  const { servers, activeId, setActiveId, active } = useServers()
  const [fields, setFields] = useState<ConfigField[]>([])
  const [dirty, setDirty] = useState<Record<string, string>>({})
  const [icon, setIcon] = useState<string | null>(null)
  const [motd, setMotd] = useState('')
  const [motdSaved, setMotdSaved] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const toast = useUi((s) => s.toast)

  const load = (): void => {
    if (activeId === null) return
    api.config
      .schema(activeId)
      .then((r) => {
        setFields(r.fields)
        setDirty({})
      })
      .catch(() => setFields([]))
    api.icon
      .get(activeId)
      .then((r) => setIcon(r.icon))
      .catch(() => setIcon(null))
    api.files
      .properties(activeId)
      .then((r) => {
        const decoded = decodeMotd(r.properties['motd'] ?? '')
        setMotd(decoded)
        setMotdSaved(decoded)
      })
      .catch(() => setMotd(''))
  }

  useEffect(load, [activeId])

  const uploadIcon = (file: File): void => {
    if (activeId === null) return
    const reader = new FileReader()
    reader.onload = async () => {
      try {
        await api.icon.set(activeId, String(reader.result))
        const r = await api.icon.get(activeId)
        setIcon(r.icon)
        toast({ title: 'Icon updated', message: 'Restart the server to apply', kind: 'success' })
      } catch (e) {
        toast({ title: 'Icon upload failed', message: String(e), kind: 'error' })
      }
    }
    reader.readAsDataURL(file)
  }

  const removeIcon = async (): Promise<void> => {
    if (activeId === null) return
    await api.icon.remove(activeId)
    setIcon(null)
  }

  const saveMotd = async (): Promise<void> => {
    if (activeId === null) return
    try {
      await api.files.updateProperties(activeId, { motd: encodeMotd(motd) })
      setMotdSaved(motd)
      toast({ title: 'MOTD saved', message: 'Restart the server to apply', kind: 'success' })
    } catch (e) {
      toast({ title: 'Save failed', message: String(e), kind: 'error' })
    }
  }

  const set = (key: string, value: string): void => {
    setDirty((d) => ({ ...d, [key]: value }))
    setFields((f) => f.map((x) => (x.key === key ? { ...x, value } : x)))
  }

  const save = async (): Promise<void> => {
    if (activeId === null || Object.keys(dirty).length === 0) return
    try {
      await api.files.updateProperties(activeId, dirty)
      toast({ title: 'Configuration saved', message: 'Restart the server to apply', kind: 'success' })
      setDirty({})
    } catch (e) {
      toast({ title: 'Save failed', message: String(e), kind: 'error' })
    }
  }

  return (
    <div>
      <PageHeader
        title="Config Editor"
        subtitle={active ? `${active.name} · server.properties` : 'Select a server'}
        actions={
          <div style={{ display: 'flex', gap: 10 }}>
            <ServerSelect servers={servers} value={activeId} onChange={setActiveId} />
            <button className="btn btn-primary" onClick={save} disabled={Object.keys(dirty).length === 0}>
              Save
            </button>
          </div>
        }
      />

      {active && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="stat-label" style={{ marginBottom: 14 }}>Appearance</div>
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'center' }}>
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: 8,
                  border: '1px solid var(--border, #333)',
                  background: '#1e1e1e',
                  display: 'grid',
                  placeItems: 'center',
                  overflow: 'hidden'
                }}
              >
                {icon ? (
                  <img src={icon} width={64} height={64} alt="Server icon" />
                ) : (
                  <span className="text-dim" style={{ fontSize: '0.65rem' }}>no icon</span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn" onClick={() => fileInput.current?.click()}>
                  Upload
                </button>
                {icon && (
                  <button className="btn btn-danger" onClick={removeIcon}>
                    ✕
                  </button>
                )}
              </div>
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) uploadIcon(file)
                  e.target.value = ''
                }}
              />
              <span className="text-dim" style={{ fontSize: '0.68rem' }}>auto-resized to 64×64</span>
            </div>

            <div style={{ flex: 1, minWidth: 280 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label className="stat-label">MOTD (server list description)</label>
                <button className="btn btn-primary" onClick={saveMotd} disabled={motd === motdSaved}>
                  Save MOTD
                </button>
              </div>
              <textarea
                className="input"
                rows={2}
                style={{ width: '100%', margin: '8px 0', resize: 'vertical', fontFamily: 'monospace' }}
                placeholder="&aWelcome to my server!"
                value={motd}
                onChange={(e) => setMotd(e.target.value.split('\n').slice(0, 2).join('\n'))}
              />
              <MotdPreview text={motd} />
              <div className="text-dim" style={{ fontSize: '0.72rem', marginTop: 6 }}>
                Use &amp; color codes: &amp;a green, &amp;c red, &amp;6 gold, &amp;l bold, &amp;o italic, &amp;r
                reset. Up to 2 lines.
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-2">
        {fields.map((f) => (
          <div key={f.key} className="card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{f.label}</div>
                {f.desc && <div className="text-dim" style={{ fontSize: '0.78rem', marginTop: 2 }}>{f.desc}</div>}
                {!f.known && <code className="text-dim" style={{ fontSize: '0.72rem' }}>{f.key}</code>}
              </div>
              <div style={{ flexShrink: 0, minWidth: 150 }}>
                {f.type === 'bool' ? (
                  <input
                    type="checkbox"
                    checked={f.value === 'true'}
                    onChange={(e) => set(f.key, e.target.checked ? 'true' : 'false')}
                    style={{ width: 20, height: 20 }}
                  />
                ) : f.type === 'enum' ? (
                  <select className="select" value={f.value} onChange={(e) => set(f.key, e.target.value)}>
                    {f.options.map((o) => (
                      <option key={o} value={o}>{o}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="input"
                    type={f.type === 'int' ? 'number' : 'text'}
                    value={f.value}
                    onChange={(e) => set(f.key, e.target.value)}
                  />
                )}
              </div>
            </div>
          </div>
        ))}
        {fields.length === 0 && <div className="text-dim">No server.properties found. Start the server once to generate it.</div>}
      </div>
    </div>
  )
}
