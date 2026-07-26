"""Update manager, logs, structured config, and security endpoints."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..core import auth, config_schema, logs, updates
from ..core import server_manager as svc
from ..schemas import PasswordCheck, PasswordSet

router = APIRouter(prefix="/api", tags=["misc"])


# ---- updates ----------------------------------------------------------------

@router.get("/servers/{server_id}/update/check")
def check_update(server_id: int):
    try:
        return updates.check_server(server_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/servers/{server_id}/update")
async def apply_update(server_id: int, version: str | None = None):
    try:
        return await updates.update_server(server_id, version)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# ---- structured config ------------------------------------------------------

@router.get("/servers/{server_id}/config/schema")
def config_schema_view(server_id: int):
    server = svc.get_server(server_id)
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    from ..routers.files import _parse_properties  # reuse parser
    from pathlib import Path

    props_file = Path(server["path"]) / "server.properties"
    props = _parse_properties(props_file.read_text(encoding="utf-8")) if props_file.exists() else {}
    return {"fields": config_schema.describe(props)}


# ---- logs -------------------------------------------------------------------

@router.get("/logs")
def get_logs(
    server_id: int | None = None,
    category: str | None = None,
    search: str | None = None,
    limit: int = 200,
):
    return {"logs": logs.query(server_id, category, search, limit)}


# ---- security ---------------------------------------------------------------

@router.get("/security/status")
def security_status():
    return {"protected": auth.is_protected(), "role": auth.get_role()}


@router.post("/security/password")
def set_password(payload: PasswordSet):
    auth.set_password(payload.password)
    return {"protected": auth.is_protected()}


@router.post("/security/login")
def login(payload: PasswordCheck):
    if not auth.check(payload.password):
        raise HTTPException(status_code=401, detail="Incorrect password")
    return {"ok": True, "role": auth.get_role()}


@router.post("/security/role/{role}")
def set_role(role: str):
    try:
        auth.set_role(role)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"role": role}
