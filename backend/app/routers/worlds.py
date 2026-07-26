"""World manager endpoints."""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException

from ..config import settings
from ..core import server_manager as svc
from ..core import worlds
from ..schemas import WorldOp

router = APIRouter(prefix="/api/servers", tags=["worlds"])


def _server(server_id: int) -> dict:
    server = svc.get_server(server_id)
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    return server


@router.get("/{server_id}/worlds")
def list_worlds(server_id: int):
    return worlds.list_worlds(_server(server_id)["path"])


@router.delete("/{server_id}/worlds/{name}")
def delete_world(server_id: int, name: str):
    worlds.delete_world(_server(server_id)["path"], name)
    return {"ok": True}


@router.post("/{server_id}/worlds/clone")
def clone_world(server_id: int, payload: WorldOp):
    if not payload.new_name:
        raise HTTPException(status_code=400, detail="new_name is required")
    try:
        worlds.clone_world(_server(server_id)["path"], payload.name, payload.new_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"ok": True}


@router.post("/{server_id}/worlds/rename")
def rename_world(server_id: int, payload: WorldOp):
    if not payload.new_name:
        raise HTTPException(status_code=400, detail="new_name is required")
    worlds.rename_world(_server(server_id)["path"], payload.name, payload.new_name)
    return {"ok": True}


@router.post("/{server_id}/worlds/{name}/export")
def export_world(server_id: int, name: str):
    server = _server(server_id)
    dest = settings.backups_dir / str(server_id) / f"world-{name}.zip"
    try:
        path = worlds.export_world(server["path"], name, str(dest))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"ok": True, "path": path}
