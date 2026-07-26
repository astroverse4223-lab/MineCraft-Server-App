"""SQLite persistence layer.

We use the standard-library ``sqlite3`` module (no ORM) to keep the backend
dependency-light and easy to package. A thin connection factory plus a schema
initialiser gives us structured storage for servers, backups, scheduled tasks,
and logs.
"""
from __future__ import annotations

import sqlite3
import threading
from contextlib import contextmanager
from typing import Iterator

from .config import settings

# A single lock serialises writes; SQLite handles concurrent reads well but we
# want to avoid "database is locked" errors under the async server.
_write_lock = threading.Lock()


def _connect() -> sqlite3.Connection:
    conn = sqlite3.connect(
        settings.db_path,
        check_same_thread=False,
        timeout=30.0,
    )
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    return conn


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    """Yield a connection, committing on success and rolling back on error."""
    conn = _connect()
    try:
        with _write_lock:
            yield conn
            conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


SCHEMA = """
CREATE TABLE IF NOT EXISTS servers (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT NOT NULL,
    server_type     TEXT NOT NULL,          -- vanilla, paper, purpur, fabric, ...
    mc_version      TEXT NOT NULL,
    build           TEXT,                   -- loader/build identifier when relevant
    path            TEXT NOT NULL UNIQUE,   -- absolute install directory
    jar_name        TEXT DEFAULT 'server.jar',
    java_path       TEXT,                   -- explicit java executable, else auto
    min_ram_mb      INTEGER DEFAULT 1024,
    max_ram_mb      INTEGER DEFAULT 2048,
    port            INTEGER DEFAULT 25565,
    extra_flags     TEXT DEFAULT '',
    folder          TEXT DEFAULT '',        -- organisational folder/group
    favorite        INTEGER DEFAULT 0,
    auto_restart    INTEGER DEFAULT 0,
    status          TEXT DEFAULT 'stopped', -- stopped, starting, running, stopping, crashed
    created_at      TEXT DEFAULT (datetime('now')),
    updated_at      TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS backups (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    server_id   INTEGER NOT NULL REFERENCES servers(id) ON DELETE CASCADE,
    filename    TEXT NOT NULL,
    size_bytes  INTEGER DEFAULT 0,
    kind        TEXT DEFAULT 'full',        -- full, incremental
    verified    INTEGER DEFAULT 0,
    created_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tasks (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    server_id   INTEGER REFERENCES servers(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    action      TEXT NOT NULL,              -- restart, stop, backup, command, announce
    payload     TEXT DEFAULT '',
    cron        TEXT NOT NULL,              -- cron expression
    enabled     INTEGER DEFAULT 1,
    last_run    TEXT,
    created_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS logs (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    server_id   INTEGER REFERENCES servers(id) ON DELETE CASCADE,
    category    TEXT NOT NULL,             -- join, command, crash, backup, update, admin
    message     TEXT NOT NULL,
    created_at  TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS app_settings (
    key   TEXT PRIMARY KEY,
    value TEXT
);

CREATE INDEX IF NOT EXISTS idx_logs_server  ON logs(server_id, category);
CREATE INDEX IF NOT EXISTS idx_backups_srv  ON backups(server_id);
CREATE INDEX IF NOT EXISTS idx_tasks_server ON tasks(server_id);
"""

# Columns added after the initial release. Applied idempotently at startup so
# existing databases upgrade in place without a migration framework.
_MIGRATIONS: dict[str, list[tuple[str, str]]] = {
    "servers": [
        ("rcon_port", "INTEGER DEFAULT 0"),
        ("rcon_password", "TEXT DEFAULT ''"),
        ("auto_backup_cron", "TEXT DEFAULT ''"),
        ("backup_keep", "INTEGER DEFAULT 0"),  # 0 = keep all backups
    ],
}


def _apply_migrations(conn) -> None:
    for table, columns in _MIGRATIONS.items():
        existing = {row["name"] for row in conn.execute(f"PRAGMA table_info({table})")}
        for name, ddl in columns:
            if name not in existing:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}")


def init_db() -> None:
    """Create tables if they do not exist and seed default settings."""
    with get_conn() as conn:
        conn.executescript(SCHEMA)
        _apply_migrations(conn)
        defaults = {
            "theme": "dark",
            "accent": "#4ade80",
            "notifications": "1",
            "role": "owner",
            "password_hash": "",
        }
        for key, value in defaults.items():
            conn.execute(
                "INSERT OR IGNORE INTO app_settings(key, value) VALUES(?, ?)",
                (key, value),
            )
