"""Installation helpers: list versions and stream install progress."""
from __future__ import annotations

import asyncio

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from ..core import installer
from ..core import server_manager as svc
from ..schemas import ServerCreate

router = APIRouter(prefix="/api/install", tags=["install"])


@router.get("/versions/{server_type}")
async def versions(server_type: str):
    """List installable Minecraft versions for a server software."""
    result = await asyncio.to_thread(installer.list_versions, server_type)
    return {"server_type": server_type, "versions": result}


@router.websocket("/ws")
async def install_ws(websocket: WebSocket):
    """Create + install a server while streaming progress to the client."""
    await websocket.accept()
    try:
        payload = ServerCreate(**await websocket.receive_json())
    except WebSocketDisconnect:
        return
    except Exception as exc:  # noqa: BLE001 - validation feedback to client
        await websocket.send_json({"type": "error", "message": str(exc)})
        await websocket.close()
        return

    loop = asyncio.get_running_loop()

    def progress(message: str, pct: float) -> None:
        # Called from the worker thread; marshal back onto the loop.
        asyncio.run_coroutine_threadsafe(
            websocket.send_json({"type": "progress", "message": message, "percent": pct}),
            loop,
        )

    try:
        server = await svc.create_and_install(payload, progress)
        await websocket.send_json({"type": "done", "server": server})
    except Exception as exc:  # noqa: BLE001
        await websocket.send_json({"type": "error", "message": str(exc)})
    finally:
        await websocket.close()
