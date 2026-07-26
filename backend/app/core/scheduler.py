"""Cron-style task scheduler backed by APScheduler and the ``tasks`` table.

Supported actions: restart, stop, backup, command, announce. Jobs are loaded
from SQLite on startup and kept in sync as tasks are created/deleted.
"""
from __future__ import annotations

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from ..database import get_conn
from . import backups as backup_svc
from . import logs
from . import server_manager as svc

_scheduler: AsyncIOScheduler | None = None


def _job_id(task_id: int) -> str:
    return f"task-{task_id}"


async def _run_action(task_id: int) -> None:
    """Execute a scheduled task's action."""
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
    if not row:
        return
    task = dict(row)
    server_id = task.get("server_id")
    action = task["action"]
    payload = task.get("payload") or ""
    try:
        if action == "restart" and server_id:
            await svc.restart_server(server_id)
        elif action == "stop" and server_id:
            await svc.stop_server(server_id)
        elif action == "backup" and server_id:
            server = svc.get_server(server_id)
            if server:
                await _threaded_backup(server)
        elif action == "command" and server_id:
            await svc.rcon(server_id, payload)
        elif action == "announce" and server_id:
            await svc.rcon(server_id, f"say {payload}")
        logs.record("admin", f"Scheduled task '{task['name']}' ran ({action})", server_id)
    except Exception as exc:  # noqa: BLE001
        logs.record("admin", f"Scheduled task '{task['name']}' failed: {exc}", server_id)
    finally:
        with get_conn() as conn:
            conn.execute(
                "UPDATE tasks SET last_run = datetime('now') WHERE id = ?", (task_id,)
            )


async def _threaded_backup(server: dict) -> None:
    import asyncio

    await asyncio.to_thread(
        backup_svc.create_backup, server["id"], server["path"], server["name"]
    )


def _add_job(task: dict) -> None:
    assert _scheduler
    if not task.get("enabled"):
        return
    try:
        trigger = CronTrigger.from_crontab(task["cron"])
    except ValueError:
        return
    _scheduler.add_job(
        _run_action,
        trigger=trigger,
        id=_job_id(task["id"]),
        args=[task["id"]],
        replace_existing=True,
        misfire_grace_time=60,
    )


def start() -> None:
    """Start the scheduler and load persisted tasks."""
    global _scheduler
    if _scheduler is not None:
        return
    _scheduler = AsyncIOScheduler()
    _scheduler.start()
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM tasks WHERE enabled = 1").fetchall()
    for row in rows:
        _add_job(dict(row))


def shutdown() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
        _scheduler = None


# ---- CRUD -------------------------------------------------------------------

def list_tasks(server_id: int | None = None) -> list[dict]:
    with get_conn() as conn:
        if server_id is not None:
            rows = conn.execute(
                "SELECT * FROM tasks WHERE server_id = ? ORDER BY id DESC", (server_id,)
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM tasks ORDER BY id DESC").fetchall()
    return [dict(r) for r in rows]


def create_task(payload) -> dict:
    with get_conn() as conn:
        cursor = conn.execute(
            "INSERT INTO tasks (server_id, name, action, payload, cron, enabled) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (
                payload.server_id,
                payload.name,
                payload.action,
                payload.payload,
                payload.cron,
                int(payload.enabled),
            ),
        )
        task_id = cursor.lastrowid
        row = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
    task = dict(row)
    if _scheduler:
        _add_job(task)
    return task


def delete_task(task_id: int) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
        deleted = cur.rowcount > 0
    if _scheduler and _scheduler.get_job(_job_id(task_id)):
        _scheduler.remove_job(_job_id(task_id))
    return deleted


def set_enabled(task_id: int, enabled: bool) -> None:
    with get_conn() as conn:
        conn.execute("UPDATE tasks SET enabled = ? WHERE id = ?", (int(enabled), task_id))
        row = conn.execute("SELECT * FROM tasks WHERE id = ?", (task_id,)).fetchone()
    if not _scheduler or not row:
        return
    if enabled:
        _add_job(dict(row))
    elif _scheduler.get_job(_job_id(task_id)):
        _scheduler.remove_job(_job_id(task_id))
