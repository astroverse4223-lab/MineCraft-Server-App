"""Scheduler endpoints (cron tasks)."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException

from ..core import scheduler
from ..schemas import TaskCreate

router = APIRouter(prefix="/api/tasks", tags=["scheduler"])


@router.get("")
def list_tasks(server_id: int | None = None):
    return scheduler.list_tasks(server_id)


@router.post("")
def create_task(payload: TaskCreate):
    try:
        return scheduler.create_task(payload)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.patch("/{task_id}")
def set_enabled(task_id: int, enabled: bool):
    scheduler.set_enabled(task_id, enabled)
    return {"ok": True}


@router.delete("/{task_id}")
def delete_task(task_id: int):
    if not scheduler.delete_task(task_id):
        raise HTTPException(status_code=404, detail="Task not found")
    return {"ok": True}
