"""Server orchestration: bridges SQLite records and live processes.

This module is the single source of truth for CRUD on servers plus start/stop/
restart control. It builds the Java launch command, keeps the persisted status
in sync with the running process, and provides helpers used by the routers.
"""
from __future__ import annotations

import asyncio
import re
import secrets
import shutil
from pathlib import Path
from typing import Optional

from ..config import settings
from ..database import get_conn
from . import java_manager, process
from .installer import install_server

_slug_re = re.compile(r"[^a-zA-Z0-9_-]+")


def _slug(name: str) -> str:
    slug = _slug_re.sub("-", name.strip().lower()).strip("-")
    return slug or "server"


def _row_to_dict(row) -> dict:
    data = dict(row)
    data["favorite"] = bool(data.get("favorite"))
    data["auto_restart"] = bool(data.get("auto_restart"))
    return data


# ---- persistence helpers ----------------------------------------------------

def list_servers() -> list[dict]:
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM servers ORDER BY favorite DESC, name").fetchall()
    servers = [_row_to_dict(r) for r in rows]
    # Overlay live status from the process registry.
    for server in servers:
        proc = process.get_process(server["id"])
        if proc:
            server["status"] = proc.stats.status
    return servers


def get_server(server_id: int) -> Optional[dict]:
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM servers WHERE id = ?", (server_id,)).fetchone()
    if not row:
        return None
    server = _row_to_dict(row)
    proc = process.get_process(server_id)
    if proc:
        server["status"] = proc.stats.status
    return server


def update_status(server_id: int, status: str) -> None:
    with get_conn() as conn:
        conn.execute(
            "UPDATE servers SET status = ?, updated_at = datetime('now') WHERE id = ?",
            (status, server_id),
        )


def unique_server_dir(name: str) -> Path:
    base = _slug(name)
    candidate = settings.servers_dir / base
    counter = 1
    while candidate.exists():
        candidate = settings.servers_dir / f"{base}-{counter}"
        counter += 1
    return candidate


# ---- creation / installation ------------------------------------------------

async def create_and_install(payload, progress=None) -> dict:
    """Create a server directory, install the jar, and persist the record."""
    target = unique_server_dir(payload.name)

    # Generate RCON credentials so we can query players/TPS and send reliable
    # commands. RCON binds to localhost and is not exposed externally.
    rcon_port = payload.port + 10
    rcon_password = secrets.token_hex(12)

    options = {
        "port": payload.port,
        "world_name": payload.world_name,
        "motd": payload.motd,
        "difficulty": payload.difficulty,
        "gamemode": payload.gamemode,
        "max_players": payload.max_players,
        "accept_eula": payload.accept_eula,
        "rcon_port": rcon_port,
        "rcon_password": rcon_password,
    }

    # Blocking network + disk work runs off the event loop.
    result = await asyncio.to_thread(
        install_server,
        payload.server_type,
        payload.mc_version,
        target,
        options,
        progress,
    )

    with get_conn() as conn:
        cursor = conn.execute(
            """
            INSERT INTO servers
                (name, server_type, mc_version, build, path, jar_name,
                 min_ram_mb, max_ram_mb, port, folder, status,
                 rcon_port, rcon_password)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'stopped', ?, ?)
            """,
            (
                payload.name,
                payload.server_type,
                payload.mc_version,
                result.resolved_build,
                str(target),
                result.jar_name,
                payload.min_ram_mb,
                payload.max_ram_mb,
                payload.port,
                payload.folder,
                rcon_port,
                rcon_password,
            ),
        )
        server_id = cursor.lastrowid
    return get_server(server_id)  # type: ignore[return-value]


def update_server(server_id: int, updates: dict) -> Optional[dict]:
    fields = {k: v for k, v in updates.items() if v is not None}
    if not fields:
        return get_server(server_id)
    if "favorite" in fields:
        fields["favorite"] = int(bool(fields["favorite"]))
    if "auto_restart" in fields:
        fields["auto_restart"] = int(bool(fields["auto_restart"]))

    assignments = ", ".join(f"{key} = ?" for key in fields)
    values = list(fields.values()) + [server_id]
    with get_conn() as conn:
        conn.execute(
            f"UPDATE servers SET {assignments}, updated_at = datetime('now') WHERE id = ?",
            values,
        )
    return get_server(server_id)


def delete_server(server_id: int, remove_files: bool = True) -> bool:
    server = get_server(server_id)
    if not server:
        return False
    with get_conn() as conn:
        conn.execute("DELETE FROM servers WHERE id = ?", (server_id,))
    process.unregister(server_id)
    if remove_files:
        shutil.rmtree(server["path"], ignore_errors=True)
    return True


def duplicate_server(server_id: int, new_name: str) -> Optional[dict]:
    server = get_server(server_id)
    if not server:
        return None
    target = unique_server_dir(new_name)
    shutil.copytree(server["path"], target)
    with get_conn() as conn:
        cursor = conn.execute(
            """
            INSERT INTO servers
                (name, server_type, mc_version, build, path, jar_name,
                 min_ram_mb, max_ram_mb, port, folder, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'stopped')
            """,
            (
                new_name,
                server["server_type"],
                server["mc_version"],
                server["build"],
                str(target),
                server["jar_name"],
                server["min_ram_mb"],
                server["max_ram_mb"],
                server["port"],
                server["folder"],
            ),
        )
        new_id = cursor.lastrowid
    return get_server(new_id)


# ---- process control --------------------------------------------------------

def build_command(server: dict) -> list[str]:
    """Assemble the Java launch command with sensible Aikar-style flags."""
    java = java_manager.pick_java(server["mc_version"], server.get("java_path"))
    xms = f"-Xms{server['min_ram_mb']}M"
    xmx = f"-Xmx{server['max_ram_mb']}M"
    flags = [
        xms,
        xmx,
        "-XX:+UseG1GC",
        "-XX:+ParallelRefProcEnabled",
        "-XX:MaxGCPauseMillis=200",
        "-XX:+UnlockExperimentalVMOptions",
        "-XX:+DisableExplicitGC",
    ]
    extra = (server.get("extra_flags") or "").split()
    return [java, *flags, *extra, "-jar", server["jar_name"], "nogui"]


def _get_or_create_process(server: dict) -> process.ServerProcess:
    proc = process.get_process(server["id"])
    if proc is None:
        proc = process.ServerProcess(
            server_id=server["id"],
            cwd=Path(server["path"]),
            command=build_command(server),
            on_status_change=update_status,
        )
        process.register(proc)
    else:
        # Refresh the command in case settings changed since last run.
        proc.command = build_command(server)
    return proc


async def start_server(server_id: int) -> None:
    server = get_server(server_id)
    if not server:
        raise ValueError("Server not found")
    proc = _get_or_create_process(server)
    await proc.start()


async def stop_server(server_id: int) -> None:
    proc = process.get_process(server_id)
    if proc:
        await proc.stop()


async def restart_server(server_id: int) -> None:
    server = get_server(server_id)
    if not server:
        raise ValueError("Server not found")
    proc = _get_or_create_process(server)
    await proc.restart()


async def kill_server(server_id: int) -> None:
    proc = process.get_process(server_id)
    if proc:
        await proc.kill()


async def send_command(server_id: int, command: str) -> None:
    proc = process.get_process(server_id)
    if not proc or not proc.is_running:
        raise RuntimeError("Server is not running")
    await proc.send(command)


async def rcon(server_id: int, command: str) -> str:
    """Execute a command via RCON and return the response text.

    Falls back to stdin (no captured output) if RCON is not configured.
    """
    from . import rcon as rcon_mod

    server = get_server(server_id)
    if not server:
        raise ValueError("Server not found")
    proc = process.get_process(server_id)
    if not proc or not proc.is_running:
        raise RuntimeError("Server is not running")

    port = server.get("rcon_port")
    password = server.get("rcon_password")
    if port and password:
        try:
            return await rcon_mod.rcon_command("127.0.0.1", port, password, command)
        except (rcon_mod.RconError, OSError, asyncio.TimeoutError):
            # Server may still be starting or RCON not yet up; fall through.
            pass
    await proc.send(command)
    return ""
