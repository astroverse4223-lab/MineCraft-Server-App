"""Player manager endpoints (RCON-backed)."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..core import players
from ..schemas import PlayerAction

router = APIRouter(prefix="/api/servers", tags=["players"])


@router.get("/{server_id}/players")
async def get_players(server_id: int):
    try:
        return await players.get_players(server_id)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/{server_id}/players/action")
async def player_action(server_id: int, payload: PlayerAction):
    try:
        response = await players.action(server_id, payload.verb, payload.player, payload.extra)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {"ok": True, "response": response}
