"""Background service loop.

Runs continuously while the backend is alive to:
  * sample CPU/RAM for every running server,
  * poll RCON for live player lists and TPS/MSPT,
  * auto-restart crashed servers when configured,
  * run due backups triggered by the scheduler.
"""
from __future__ import annotations

import asyncio

from . import logs, players, process
from . import server_manager as svc

_SAMPLE_INTERVAL = 2.0
_RCON_EVERY = 3  # poll RCON every N sample cycles (~6s)


async def run() -> None:
    cycle = 0
    while True:
        cycle += 1
        for server_id, proc in list(process.all_processes().items()):
            if proc.is_running:
                proc.sample_resources()
                if cycle % _RCON_EVERY == 0:
                    # RCON polls are best-effort and must not stall the loop.
                    asyncio.create_task(_poll(server_id))
            elif proc.stats.status == "crashed" and not proc.crash_handled:
                proc.crash_handled = True
                asyncio.create_task(_handle_crash(server_id))
        await asyncio.sleep(_SAMPLE_INTERVAL)


async def _poll(server_id: int) -> None:
    try:
        await players.get_players(server_id)
        await players.refresh_tps(server_id)
    except Exception:  # noqa: BLE001 - polling is best-effort
        pass


async def _handle_crash(server_id: int) -> None:
    server = svc.get_server(server_id)
    if not server:
        return
    logs.record("crash", f"Server '{server['name']}' crashed", server_id)
    if server.get("auto_restart"):
        logs.record("admin", f"Auto-restarting '{server['name']}'", server_id)
        try:
            await asyncio.sleep(3)
            await svc.start_server(server_id)
        except Exception as exc:  # noqa: BLE001
            logs.record("crash", f"Auto-restart failed: {exc}", server_id)
