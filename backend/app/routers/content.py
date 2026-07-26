"""Plugin & mod manager endpoints (Modrinth-backed)."""
from __future__ import annotations

import asyncio

from fastapi import APIRouter, HTTPException

from ..core import content, logs
from ..core import server_manager as svc
from ..schemas import ContentInstall

router = APIRouter(prefix="/api/servers", tags=["content"])


@router.get("/{server_id}/content/search")
async def search(server_id: int, query: str = "", limit: int = 20):
    server = svc.get_server(server_id)
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    results = await asyncio.to_thread(
        content.search, server["server_type"], server["mc_version"], query, limit
    )
    return {"kind": content.content_dir(server["server_type"]), "results": results}


@router.get("/{server_id}/content/installed")
def installed(server_id: int):
    server = svc.get_server(server_id)
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    return {
        "kind": content.content_dir(server["server_type"]),
        "items": content.list_installed(server["path"], server["server_type"]),
    }


@router.post("/{server_id}/content/install")
async def install(server_id: int, payload: ContentInstall):
    server = svc.get_server(server_id)
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    try:
        result = await asyncio.to_thread(
            content.install,
            server["path"],
            server["server_type"],
            server["mc_version"],
            payload.project_id,
            payload.resolve_deps,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    logs.record("admin", f"Installed {result['installed']}", server_id)
    return result


@router.post("/{server_id}/content/{filename}/toggle")
def toggle(server_id: int, filename: str):
    server = svc.get_server(server_id)
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    try:
        enabled = content.toggle(server["path"], server["server_type"], filename)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"enabled": enabled}


@router.delete("/{server_id}/content/{filename}")
def remove(server_id: int, filename: str):
    server = svc.get_server(server_id)
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    content.remove(server["path"], server["server_type"], filename)
    logs.record("admin", f"Removed {filename}", server_id)
    return {"ok": True}
