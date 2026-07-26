import type { McpApi } from './index'

declare global {
  interface Window {
    mcp: McpApi
  }
}

export {}
