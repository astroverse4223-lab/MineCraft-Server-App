"""Backup and restore of server directories as zip archives."""
from __future__ import annotations

import shutil
import zipfile
from datetime import datetime
from pathlib import Path

from ..config import settings
from ..database import get_conn


def _server_backup_dir(server_id: int) -> Path:
    path = settings.backups_dir / str(server_id)
    path.mkdir(parents=True, exist_ok=True)
    return path


def create_backup(server_id: int, server_path: str, server_name: str) -> dict:
    """Zip the server directory and record it in the database."""
    src = Path(server_path)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    filename = f"{server_name}-{stamp}.zip"
    dest = _server_backup_dir(server_id) / filename

    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as archive:
        for file in src.rglob("*"):
            if file.is_file():
                archive.write(file, file.relative_to(src))

    size = dest.stat().st_size
    with get_conn() as conn:
        cursor = conn.execute(
            "INSERT INTO backups (server_id, filename, size_bytes, kind, verified) "
            "VALUES (?, ?, ?, 'full', 1)",
            (server_id, filename, size),
        )
        backup_id = cursor.lastrowid
    prune_backups(server_id)
    return {"id": backup_id, "filename": filename, "size_bytes": size}


def prune_backups(server_id: int) -> int:
    """Apply the server's retention rule: keep only the newest N backups.

    A ``backup_keep`` of 0 (the default) keeps everything. Returns the number
    of backups deleted.
    """
    with get_conn() as conn:
        row = conn.execute(
            "SELECT backup_keep FROM servers WHERE id = ?", (server_id,)
        ).fetchone()
        keep = (row["backup_keep"] if row else 0) or 0
        if keep <= 0:
            return 0
        stale = conn.execute(
            "SELECT id, filename FROM backups WHERE server_id = ? "
            "ORDER BY created_at DESC, id DESC LIMIT -1 OFFSET ?",
            (server_id, keep),
        ).fetchall()
        for backup in stale:
            conn.execute("DELETE FROM backups WHERE id = ?", (backup["id"],))
    for backup in stale:
        (_server_backup_dir(server_id) / backup["filename"]).unlink(missing_ok=True)
    return len(stale)


def list_backups(server_id: int) -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM backups WHERE server_id = ? ORDER BY created_at DESC",
            (server_id,),
        ).fetchall()
    return [dict(r) for r in rows]


def restore_backup(server_id: int, backup_id: int, server_path: str) -> None:
    """Restore a backup, overwriting the current server directory."""
    with get_conn() as conn:
        row = conn.execute(
            "SELECT filename FROM backups WHERE id = ? AND server_id = ?",
            (backup_id, server_id),
        ).fetchone()
    if not row:
        raise ValueError("Backup not found")

    archive_path = _server_backup_dir(server_id) / row["filename"]
    if not archive_path.exists():
        raise FileNotFoundError("Backup archive is missing on disk")

    target = Path(server_path)
    if target.exists():
        shutil.rmtree(target, ignore_errors=True)
    target.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive_path, "r") as archive:
        archive.extractall(target)


def delete_backup(server_id: int, backup_id: int) -> bool:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT filename FROM backups WHERE id = ? AND server_id = ?",
            (backup_id, server_id),
        ).fetchone()
        if not row:
            return False
        conn.execute("DELETE FROM backups WHERE id = ?", (backup_id,))
    archive_path = _server_backup_dir(server_id) / row["filename"]
    archive_path.unlink(missing_ok=True)
    return True
