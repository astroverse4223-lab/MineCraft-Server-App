/** Plugin & mod manager: browse Modrinth and manage installed jars. */
import React, { useEffect, useState } from 'react'
import { api, ContentHit, ContentItem } from '../api/client'
import { Icon } from '../components/Icons'
import { PageHeader, ServerSelect, Spinner } from '../components/Shared'
import { useServers } from '../hooks/useServers'
import { useUi } from '../store/ui'

export default function Content(): React.ReactElement {
  const { servers, activeId, setActiveId, active } = useServers()
  const [tab, setTab] = useState<'browse' | 'installed'>('browse')
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('content')
  const [results, setResults] = useState<ContentHit[]>([])
  const [installed, setInstalled] = useState<ContentItem[]>([])
  const [loading, setLoading] = useState(false)
  const [installing, setInstalling] = useState<string | null>(null)
  const toast = useUi((s) => s.toast)

  const search = async (): Promise<void> => {
    if (activeId === null) return
    setLoading(true)
    try {
      const r = await api.content.search(activeId, query)
      setResults(r.results)
      setKind(r.kind)
    } catch (e) {
      toast({ title: 'Search failed', message: String(e), kind: 'error' })
    } finally {
      setLoading(false)
    }
  }

  const loadInstalled = async (): Promise<void> => {
    if (activeId === null) return
    const r = await api.content.installed(activeId)
    setInstalled(r.items)
    setKind(r.kind)
  }

  useEffect(() => {
    if (activeId === null) return
    search()
    loadInstalled()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId])

  const install = async (hit: ContentHit): Promise<void> => {
    setInstalling(hit.project_id)
    try {
      const r = await api.content.install(activeId!, hit.project_id)
      toast({ title: `Installed ${hit.title}`, message: r.installed.join(', '), kind: 'success' })
      loadInstalled()
    } catch (e) {
      toast({ title: 'Install failed', message: String(e), kind: 'error' })
    } finally {
      setInstalling(null)
    }
  }

  const toggle = async (item: ContentItem): Promise<void> => {
    await api.content.toggle(activeId!, item.filename)
    loadInstalled()
  }

  const remove = async (item: ContentItem): Promise<void> => {
    if (!confirm(`Remove ${item.filename}?`)) return
    await api.content.remove(activeId!, item.filename)
    loadInstalled()
  }

  return (
    <div>
      <PageHeader
        title="Plugins & Mods"
        subtitle={active ? `${active.name} · ${active.server_type} · ${kind}` : 'Select a server'}
        actions={<ServerSelect servers={servers} value={activeId} onChange={setActiveId} />}
      />

      <div className="toolbar">
        <button className={`btn ${tab === 'browse' ? 'btn-primary' : ''}`} onClick={() => setTab('browse')}>
          Browse
        </button>
        <button className={`btn ${tab === 'installed' ? 'btn-primary' : ''}`} onClick={() => setTab('installed')}>
          Installed ({installed.length})
        </button>
      </div>

      {tab === 'browse' ? (
        <>
          <div className="toolbar">
            <div className="search-box" style={{ maxWidth: 400 }}>
              <Icon.Search size={16} />
              <input
                className="input"
                placeholder="Search Modrinth…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && search()}
              />
            </div>
            <button className="btn btn-primary" onClick={search}>
              {loading ? <Spinner /> : 'Search'}
            </button>
          </div>
          <div className="server-grid">
            {results.map((hit) => (
              <div key={hit.project_id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', gap: 12 }}>
                  {hit.icon_url && (
                    <img src={hit.icon_url} alt="" width={44} height={44} style={{ borderRadius: 10 }} />
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div className="server-name" style={{ fontSize: '1rem' }}>{hit.title}</div>
                    <div className="text-dim" style={{ fontSize: '0.75rem' }}>
                      {hit.downloads.toLocaleString()} downloads · {hit.author}
                    </div>
                  </div>
                </div>
                <div className="text-muted" style={{ fontSize: '0.82rem', flex: 1 }}>
                  {hit.description.slice(0, 120)}
                </div>
                <button className="btn btn-primary" onClick={() => install(hit)} disabled={installing === hit.project_id}>
                  {installing === hit.project_id ? <Spinner /> : <Icon.Plus size={16} />} Install
                </button>
              </div>
            ))}
            {!loading && results.length === 0 && (
              <div className="text-dim">No results. Try a different search term.</div>
            )}
          </div>
        </>
      ) : (
        <div className="card">
          {installed.length === 0 ? (
            <div className="text-dim">Nothing installed yet.</div>
          ) : (
            installed.map((item) => (
              <div className="kv" key={item.filename}>
                <span className="kv-key" style={{ opacity: item.enabled ? 1 : 0.5 }}>
                  {item.filename}
                </span>
                <span style={{ display: 'flex', gap: 8 }}>
                  <button className="btn" style={{ padding: '4px 10px' }} onClick={() => toggle(item)}>
                    {item.enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button className="btn btn-danger" style={{ padding: '4px 10px' }} onClick={() => remove(item)}>
                    <Icon.Trash size={14} />
                  </button>
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
