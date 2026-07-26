"""Structured event logging into the SQLite ``logs`` table.

Categories: join, command, crash, backup, restore, update, admin, chat,
performance. Logs are searchable and exportable via the logs router.
"""
from __future__ import annotations

from ..database import get_conn


def record(category: str, message: str, server_id: int | None = None) -> None:
    """Persist a log entry. Never raises — logging must not break callers."""
    try:
        with get_conn() as conn:
            conn.execute(
                "INSERT INTO logs (server_id, category, message) VALUES (?, ?, ?)",
                (server_id, category, message),
            )
    except Exception:  # noqa: BLE001 - logging is best-effort
        pass


def query(
    server_id: int | None = None,
    category: str | None = None,
    search: str | None = None,
    limit: int = 200,
) -> list[dict]:
    clauses: list[str] = []
    params: list[object] = []
    if server_id is not None:
        clauses.append("server_id = ?")
        params.append(server_id)
    if category:
        clauses.append("category = ?")
        params.append(category)
    if search:
        clauses.append("message LIKE ?")
        params.append(f"%{search}%")
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    params.append(limit)
    with get_conn() as conn:
        rows = conn.execute(
            f"SELECT * FROM logs {where} ORDER BY created_at DESC, id DESC LIMIT ?",
            params,
        ).fetchall()
    return [dict(r) for r in rows]
