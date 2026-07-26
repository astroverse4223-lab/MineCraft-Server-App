/**
 * Typed client for the local FastAPI backend.
 *
 * The backend URL is provided by the Electron preload bridge; when running the
 * renderer standalone in a browser we fall back to the default dev port.
 */

let cachedBase: string | null = null

async function baseUrl(): Promise<string> {
  if (cachedBase) return cachedBase
  cachedBase = (await window.mcp?.getBackendUrl?.()) ?? 'http://127.0.0.1:8770'
  return cachedBase
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const base = await baseUrl()
  const res = await fetch(`${base}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) },
    ...options
  })
  if (!res.ok) {
    let detail = res.statusText
    try {
      const body = await res.json()
      detail = body.detail ?? detail
    } catch {
      /* ignore non-JSON error bodies */
    }
    throw new Error(detail)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

/** Open a WebSocket to a backend path (handles http→ws scheme swap). */
export async function openSocket(path: string): Promise<WebSocket> {
  const base = await baseUrl()
  const wsBase = base.replace(/^http/, 'ws')
  return new WebSocket(`${wsBase}${path}`)
}

// ---- Domain types -----------------------------------------------------------

export interface Server {
  id: number
  name: string
  server_type: string
  mc_version: string
  build: string | null
  path: string
  jar_name: string
  java_path: string | null
  min_ram_mb: number
  max_ram_mb: number
  port: number
  extra_flags: string
  folder: string
  favorite: boolean
  auto_restart: boolean
  backup_keep: number
  status: string
  created_at: string
  updated_at: string
}

export interface ImportInspection {
  path: string
  valid: boolean
  jar_name: string | null
  server_type: string
  mc_version: string
  port: number
  motd: string
  world_name: string
  max_players: number
  eula_accepted: boolean
  has_properties: boolean
  rcon_enabled: boolean
  already_imported: { id: number; name: string } | null
}

export interface Backup {
  id: number
  server_id: number
  filename: string
  size_bytes: number
  kind: string
  created_at: string
}

export interface LogFileEntry {
  name: string
  size: number
  modified: number
  kind: 'log' | 'crash'
}

export interface ServerMetric {
  server_id: number
  name: string
  status: string
  cpu_percent: number
  memory_mb: number
  players: string[]
  player_count: number
  tps: number
  mspt: number
  uptime_seconds: number
  port: number | null
}

export interface SystemStats {
  cpu_percent: number
  ram_used_mb: number
  ram_total_mb: number
  ram_percent: number
  disk_used_gb: number
  disk_total_gb: number
  disk_percent: number
  net_sent_mb: number
  net_recv_mb: number
}

// ---- API surface ------------------------------------------------------------

export const api = {
  health: () => request<{ status: string }>('/api/health'),

  servers: {
    list: () => request<Server[]>('/api/servers'),
    get: (id: number) => request<Server>(`/api/servers/${id}`),
    update: (id: number, body: Partial<Server>) =>
      request<Server>(`/api/servers/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
    remove: (id: number) => request(`/api/servers/${id}`, { method: 'DELETE' }),
    duplicate: (id: number, name: string) =>
      request<Server>(`/api/servers/${id}/duplicate?new_name=${encodeURIComponent(name)}`, {
        method: 'POST'
      }),
    start: (id: number) => request(`/api/servers/${id}/start`, { method: 'POST' }),
    stop: (id: number) => request(`/api/servers/${id}/stop`, { method: 'POST' }),
    restart: (id: number) => request(`/api/servers/${id}/restart`, { method: 'POST' }),
    kill: (id: number) => request(`/api/servers/${id}/kill`, { method: 'POST' }),
    command: (id: number, command: string) =>
      request(`/api/servers/${id}/command`, {
        method: 'POST',
        body: JSON.stringify({ command })
      }),
    inspect: (path: string) =>
      request<ImportInspection>('/api/servers/inspect', {
        method: 'POST',
        body: JSON.stringify({ path })
      }),
    import: (path: string, name?: string) =>
      request<Server>('/api/servers/import', {
        method: 'POST',
        body: JSON.stringify({ path, name })
      })
  },

  backups: {
    list: (id: number) => request<Backup[]>(`/api/servers/${id}/backups`),
    create: (id: number) => request(`/api/servers/${id}/backups`, { method: 'POST' }),
    restore: (id: number, backupId: number) =>
      request(`/api/servers/${id}/backups/${backupId}/restore`, { method: 'POST' }),
    remove: (id: number, backupId: number) =>
      request(`/api/servers/${id}/backups/${backupId}`, { method: 'DELETE' })
  },

  files: {
    list: (id: number, path = '') =>
      request<{ path: string; entries: any[] }>(
        `/api/servers/${id}/files?path=${encodeURIComponent(path)}`
      ),
    read: (id: number, path: string) =>
      request<{ path: string; content: string }>(
        `/api/servers/${id}/files/read?path=${encodeURIComponent(path)}`
      ),
    write: (id: number, path: string, content: string) =>
      request(`/api/servers/${id}/files/write?path=${encodeURIComponent(path)}`, {
        method: 'PUT',
        body: JSON.stringify({ content })
      }),
    properties: (id: number) =>
      request<{ properties: Record<string, string> }>(`/api/servers/${id}/properties`),
    updateProperties: (id: number, updates: Record<string, string>) =>
      request(`/api/servers/${id}/properties`, {
        method: 'PUT',
        body: JSON.stringify({ updates })
      })
  },

  icon: {
    get: (id: number) => request<{ icon: string | null }>(`/api/servers/${id}/icon`),
    set: (id: number, data: string) =>
      request(`/api/servers/${id}/icon`, { method: 'PUT', body: JSON.stringify({ data }) }),
    remove: (id: number) => request(`/api/servers/${id}/icon`, { method: 'DELETE' })
  },

  logfiles: {
    list: (id: number) => request<{ files: LogFileEntry[] }>(`/api/servers/${id}/logfiles`),
    read: (id: number, name: string, tail = 500) =>
      request<{ name: string; total_lines: number; content: string }>(
        `/api/servers/${id}/logfiles/read?name=${encodeURIComponent(name)}&tail=${tail}`
      )
  },

  system: {
    stats: () => request<SystemStats>('/api/system/stats'),
    network: () =>
      request<{ local_ip: string; public_ip: string | null; hostname: string }>(
        '/api/system/network'
      ),
    java: () => request<{ installs: { path: string; version: string; major: number }[] }>(
      '/api/system/java'
    ),
    metrics: () => request<{ metrics: ServerMetric[] }>('/api/system/servers/metrics'),
    portStatus: (port: number) => request<{ port: number; free: boolean }>(`/api/system/port/${port}`),
    javaInstall: (major: number) =>
      request<{ path: string; version: string; major: number }>(
        `/api/system/java/install/${major}`,
        { method: 'POST' }
      )
  },

  install: {
    versions: (type: string) =>
      request<{ versions: string[] }>(`/api/install/versions/${type}`)
  },

  players: {
    list: (id: number) =>
      request<{ online: string[]; count: number; max: number }>(`/api/servers/${id}/players`),
    action: (id: number, verb: string, player: string, extra = '') =>
      request<{ ok: boolean; response: string }>(`/api/servers/${id}/players/action`, {
        method: 'POST',
        body: JSON.stringify({ verb, player, extra })
      })
  },

  content: {
    search: (id: number, query = '', limit = 20) =>
      request<{ kind: string; results: ContentHit[] }>(
        `/api/servers/${id}/content/search?query=${encodeURIComponent(query)}&limit=${limit}`
      ),
    installed: (id: number) =>
      request<{ kind: string; items: ContentItem[] }>(`/api/servers/${id}/content/installed`),
    install: (id: number, projectId: string, resolveDeps = true) =>
      request<{ installed: string[] }>(`/api/servers/${id}/content/install`, {
        method: 'POST',
        body: JSON.stringify({ project_id: projectId, resolve_deps: resolveDeps })
      }),
    toggle: (id: number, filename: string) =>
      request<{ enabled: boolean }>(`/api/servers/${id}/content/${encodeURIComponent(filename)}/toggle`, {
        method: 'POST'
      }),
    remove: (id: number, filename: string) =>
      request(`/api/servers/${id}/content/${encodeURIComponent(filename)}`, { method: 'DELETE' })
  },

  worlds: {
    list: (id: number) => request<WorldInfo[]>(`/api/servers/${id}/worlds`),
    remove: (id: number, name: string) =>
      request(`/api/servers/${id}/worlds/${encodeURIComponent(name)}`, { method: 'DELETE' }),
    clone: (id: number, name: string, newName: string) =>
      request(`/api/servers/${id}/worlds/clone`, {
        method: 'POST',
        body: JSON.stringify({ name, new_name: newName })
      }),
    rename: (id: number, name: string, newName: string) =>
      request(`/api/servers/${id}/worlds/rename`, {
        method: 'POST',
        body: JSON.stringify({ name, new_name: newName })
      }),
    export: (id: number, name: string) =>
      request<{ path: string }>(`/api/servers/${id}/worlds/${encodeURIComponent(name)}/export`, {
        method: 'POST'
      })
  },

  tasks: {
    list: (serverId?: number) =>
      request<Task[]>(`/api/tasks${serverId ? `?server_id=${serverId}` : ''}`),
    create: (body: TaskInput) =>
      request<Task>('/api/tasks', { method: 'POST', body: JSON.stringify(body) }),
    setEnabled: (id: number, enabled: boolean) =>
      request(`/api/tasks/${id}?enabled=${enabled}`, { method: 'PATCH' }),
    remove: (id: number) => request(`/api/tasks/${id}`, { method: 'DELETE' })
  },

  config: {
    schema: (id: number) => request<{ fields: ConfigField[] }>(`/api/servers/${id}/config/schema`)
  },

  updates: {
    check: (id: number) =>
      request<{ update_available: boolean; detail: string; latest_version: string }>(
        `/api/servers/${id}/update/check`
      ),
    apply: (id: number, version?: string) =>
      request(`/api/servers/${id}/update${version ? `?version=${version}` : ''}`, { method: 'POST' })
  },

  logs: {
    query: (params: { server_id?: number; category?: string; search?: string; limit?: number } = {}) => {
      const qs = new URLSearchParams()
      Object.entries(params).forEach(([k, v]) => v !== undefined && qs.set(k, String(v)))
      return request<{ logs: LogEntry[] }>(`/api/logs?${qs.toString()}`)
    }
  },

  security: {
    status: () => request<{ protected: boolean; role: string }>('/api/security/status'),
    setPassword: (password: string) =>
      request<{ protected: boolean }>('/api/security/password', {
        method: 'POST',
        body: JSON.stringify({ password })
      }),
    login: (password: string) =>
      request<{ ok: boolean; role: string }>('/api/security/login', {
        method: 'POST',
        body: JSON.stringify({ password })
      }),
    setRole: (role: string) => request(`/api/security/role/${role}`, { method: 'POST' })
  }
}

// ---- extra domain types -----------------------------------------------------

export interface ContentHit {
  project_id: string
  slug: string
  title: string
  description: string
  downloads: number
  icon_url: string | null
  author: string | null
  categories: string[]
}

export interface ContentItem {
  filename: string
  size: number
  enabled: boolean
}

export interface WorldInfo {
  name: string
  size_bytes: number
  has_nether: boolean
  has_end: boolean
}

export interface Task {
  id: number
  server_id: number | null
  name: string
  action: string
  payload: string
  cron: string
  enabled: number
  last_run: string | null
}

export interface TaskInput {
  server_id: number | null
  name: string
  action: string
  payload: string
  cron: string
  enabled: boolean
}

export interface ConfigField {
  key: string
  value: string
  label: string
  type: 'bool' | 'int' | 'string' | 'enum'
  desc: string
  options: string[]
  known: boolean
}

export interface LogEntry {
  id: number
  server_id: number | null
  category: string
  message: string
  created_at: string
}
