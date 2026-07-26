/** Shared hook: load the server list and manage a selected server id. */
import { useEffect, useState } from 'react'
import { api, Server } from '../api/client'

export function useServers(): {
  servers: Server[]
  activeId: number | null
  setActiveId: (id: number) => void
  active: Server | undefined
  reload: () => void
} {
  const [servers, setServers] = useState<Server[]>([])
  const [activeId, setActiveId] = useState<number | null>(null)

  const reload = (): void => {
    api.servers
      .list()
      .then((list) => {
        setServers(list)
        setActiveId((prev) => (prev === null && list.length ? list[0].id : prev))
      })
      .catch(() => undefined)
  }

  useEffect(reload, [])

  return {
    servers,
    activeId,
    setActiveId,
    active: servers.find((s) => s.id === activeId),
    reload
  }
}
