/**
 * Preload bridge – exposes a minimal, typed `window.mcp` API to the renderer.
 * Context isolation keeps Node.js out of the renderer; only these vetted
 * channels are reachable.
 */
import { contextBridge, ipcRenderer } from 'electron'

const api = {
  /** Base URL of the local FastAPI backend. */
  getBackendUrl: (): Promise<string> => ipcRenderer.invoke('app:backend-url'),

  // Custom window chrome controls.
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close')
  },

  // Shell + filesystem helpers.
  openPath: (path: string) => ipcRenderer.invoke('shell:open-path', path),
  openExternal: (url: string) => ipcRenderer.invoke('shell:open-external', url),
  pickFolder: (): Promise<string | null> => ipcRenderer.invoke('dialog:pick-folder'),

  // Desktop notifications.
  notify: (title: string, body: string) => ipcRenderer.invoke('notify', title, body)
}

contextBridge.exposeInMainWorld('mcp', api)

export type McpApi = typeof api
