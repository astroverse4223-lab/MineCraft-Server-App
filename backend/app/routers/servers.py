"""Server CRUD and lifecycle control endpoints."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..core import backups as backup_svc
from ..core import importer
from ..core import logs as logs_svc
from ..core import server_manager as svc
from ..schemas import CommandIn, ServerCreate, ServerImport, ServerUpdate

router = APIRouter(prefix="/api/servers", tags=["servers"])


@router.get("")
def list_servers():
    return svc.list_servers()


@router.post("")
async def create_server(payload: ServerCreate):
    try:
        return await svc.create_and_install(payload)
    except Exception as exc:  # noqa: BLE001 - surface install failures to the UI
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# ---- import existing folders --------------------------------------------------

@router.post("/inspect")
def inspect_folder(payload: ServerImport):
    """Preview what an import of the given folder would detect."""
    try:
        return importer.inspect_folder(payload.path)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/import")
def import_folder(payload: ServerImport):
    """Adopt an existing server folder in place (no files are moved)."""
    try:
        server_id = importer.import_folder(payload.path, payload.name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    server = svc.get_server(server_id)
    logs_svc.record("admin", f"Imported existing server '{server['name']}'", server_id)
    return server


@router.get("/{server_id}")
def get_server(server_id: int):
    server = svc.get_server(server_id)
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    return server


@router.patch("/{server_id}")
def update_server(server_id: int, payload: ServerUpdate):
    server = svc.update_server(server_id, payload.model_dump(exclude_unset=True))
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    return server


@router.delete("/{server_id}")
def delete_server(server_id: int, remove_files: bool = True):
    if not svc.delete_server(server_id, remove_files):
        raise HTTPException(status_code=404, detail="Server not found")
    return {"ok": True}


@router.post("/{server_id}/duplicate")
def duplicate_server(server_id: int, new_name: str):
    server = svc.duplicate_server(server_id, new_name)
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    return server


# ---- lifecycle --------------------------------------------------------------

@router.post("/{server_id}/start")
async def start(server_id: int):
    try:
        await svc.start_server(server_id)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"ok": True}


@router.post("/{server_id}/stop")
async def stop(server_id: int):
    await svc.stop_server(server_id)
    return {"ok": True}


@router.post("/{server_id}/restart")
async def restart(server_id: int):
    await svc.restart_server(server_id)
    return {"ok": True}


@router.post("/{server_id}/kill")
async def kill(server_id: int):
    await svc.kill_server(server_id)
    return {"ok": True}


@router.post("/{server_id}/command")
async def command(server_id: int, payload: CommandIn):
    try:
        await svc.send_command(server_id, payload.command)
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {"ok": True}


# ---- backups ----------------------------------------------------------------

@router.get("/{server_id}/backups")
def list_backups(server_id: int):
    return backup_svc.list_backups(server_id)


@router.post("/{server_id}/backups")
def create_backup(server_id: int):
    server = svc.get_server(server_id)
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    return backup_svc.create_backup(server_id, server["path"], server["name"])


@router.post("/{server_id}/backups/{backup_id}/restore")
def restore_backup(server_id: int, backup_id: int):
    server = svc.get_server(server_id)
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    try:
        backup_svc.restore_backup(server_id, backup_id, server["path"])
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    return {"ok": True}


@router.delete("/{server_id}/backups/{backup_id}")
def delete_backup(server_id: int, backup_id: int):
    if not backup_svc.delete_backup(server_id, backup_id):
        raise HTTPException(status_code=404, detail="Backup not found")
    return {"ok": True}
