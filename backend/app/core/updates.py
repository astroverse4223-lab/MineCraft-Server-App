"""Update manager: check for newer server builds and update in place.

Reuses the installer's version resolution to compare a server's installed
version/build against the latest available, and can re-download the jar.
"""
from __future__ import annotations

from pathlib import Path

from ..database import get_conn
from . import installer
from . import server_manager as svc


def check_server(server_id: int) -> dict:
    """Report whether a newer build/version is available for a server."""
    server = svc.get_server(server_id)
    if not server:
        raise ValueError("Server not found")

    server_type = server["server_type"]
    versions = installer.list_versions(server_type)
    latest_version = versions[0] if versions else server["mc_version"]

    update_available = False
    detail = "Up to date"

    if server_type == "paper":
        try:
            import requests

            latest = requests.get(
                f"{installer.PAPER_API}/projects/paper/versions/{server['mc_version']}/builds/latest",
                timeout=15,
            ).json()
            latest_build = str(latest.get("id"))
            if server.get("build") and latest_build != server["build"]:
                update_available = True
                detail = f"Build {server['build']} → {latest_build}"
        except Exception:  # noqa: BLE001
            detail = "Could not reach Paper API"
    elif latest_version != server["mc_version"]:
        update_available = True
        detail = f"Version {server['mc_version']} → {latest_version} available"

    return {
        "server_id": server_id,
        "current_version": server["mc_version"],
        "current_build": server.get("build"),
        "latest_version": latest_version,
        "update_available": update_available,
        "detail": detail,
    }


async def update_server(server_id: int, target_version: str | None = None) -> dict:
    """Re-download the server jar (optionally to a new version). Backs up first."""
    import asyncio

    from . import backups as backup_svc

    server = svc.get_server(server_id)
    if not server:
        raise ValueError("Server not found")

    # Safety backup before mutating the install.
    await asyncio.to_thread(
        backup_svc.create_backup, server_id, server["path"], server["name"]
    )

    version = target_version or server["mc_version"]
    result = await asyncio.to_thread(
        installer.install_server,
        server["server_type"],
        version,
        Path(server["path"]),
        {},
        None,
        False,  # write_config=False → keep existing server.properties
    )

    with get_conn() as conn:
        conn.execute(
            "UPDATE servers SET mc_version = ?, build = ?, updated_at = datetime('now') WHERE id = ?",
            (version, result.resolved_build, server_id),
        )
    return {"ok": True, "version": version, "build": result.resolved_build}
