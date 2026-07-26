"""Live console: history snapshot plus a WebSocket stream."""
from __future__ import annotations

import asyncio
from dataclasses import asdict

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from ..core import process, server_manager as svc

router = APIRouter(prefix="/api/servers", tags=["console"])


@router.get("/{server_id}/console")
def console_snapshot(server_id: int, limit: int = 500):
    """Return the buffered console history for initial render."""
    proc = process.get_process(server_id)
    if not proc:
        return {"lines": []}
    return {"lines": [asdict(line) for line in proc.snapshot(limit)]}


@router.websocket("/{server_id}/console/ws")
async def console_ws(websocket: WebSocket, server_id: int):
    """Stream console output live and accept commands from the client."""
    await websocket.accept()
    proc = process.get_process(server_id)
    if not proc:
        await websocket.send_json({"type": "error", "message": "Server not running"})
        await websocket.close()
        return

    # Send buffered history first so the client is fully caught up.
    for line in proc.snapshot():
        await websocket.send_json({"type": "line", **asdict(line)})

    queue = proc.subscribe()

    async def pump_output() -> None:
        try:
            while True:
                line = await queue.get()
                await websocket.send_json({"type": "line", **asdict(line)})
        except (WebSocketDisconnect, RuntimeError):
            pass

    async def pump_input() -> None:
        try:
            while True:
                data = await websocket.receive_json()
                if data.get("type") == "command":
                    try:
                        await svc.send_command(server_id, data.get("command", ""))
                    except RuntimeError as exc:
                        await websocket.send_json({"type": "error", "message": str(exc)})
        except (WebSocketDisconnect, RuntimeError):
            pass

    out_task = asyncio.create_task(pump_output())
    in_task = asyncio.create_task(pump_input())
    try:
        await asyncio.wait({out_task, in_task}, return_when=asyncio.FIRST_COMPLETED)
    finally:
        proc.unsubscribe(queue)
        for task in (out_task, in_task):
            task.cancel()
