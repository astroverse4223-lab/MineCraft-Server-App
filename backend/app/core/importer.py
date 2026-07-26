"""Adopt existing Minecraft server folders into MineControl.

``inspect_folder`` detects the server software, Minecraft version, jar file,
and key properties from an arbitrary directory so the UI can show a preview.
``import_folder`` registers the folder in the database in place — files are
never moved or copied, so an imported server keeps working exactly as before.
"""
from __future__ import annotations

import json
import re
import sqlite3
from pathlib import Path

from ..database import get_conn

# Jar filename patterns mapped to server type; version captured when present.
_JAR_PATTERNS: list[tuple[re.Pattern, str]] = [
    (re.compile(r"^paper-([\d.]+)-\d+\.jar$", re.I), "paper"),
    (re.compile(r"^purpur-([\d.]+)-.*\.jar$", re.I), "purpur"),
    (re.compile(r"^spigot-([\d.]+)\.jar$", re.I), "spigot"),
    (re.compile(r"^craftbukkit-([\d.]+)\.jar$", re.I), "bukkit"),
    (re.compile(r"^fabric-server-mc\.([\d.]+)-.*\.jar$", re.I), "fabric"),
    (re.compile(r"^(?:forge|neoforge)-([\d.]+)-.*\.jar$", re.I), "forge"),
    (re.compile(r"^minecraft_server\.?([\d.]*)\.jar$", re.I), "vanilla"),
]

# version_history.json (Paper/Purpur): {"currentVersion": "git-Paper-123 (MC: 1.21.4)"}
_HISTORY_MC_RE = re.compile(r"MC:\s*([\d.]+)")


def _parse_properties(path: Path) -> dict[str, str]:
    props: dict[str, str] = {}
    if not path.exists():
        return props
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        props[key.strip()] = value.strip()
    return props


def _find_jar(root: Path) -> Path | None:
    """Pick the most likely server jar: known names first, then the largest."""
    jars = [j for j in root.glob("*.jar") if j.is_file()]
    if not jars:
        return None
    for jar in jars:
        if any(pattern.match(jar.name) for pattern, _ in _JAR_PATTERNS):
            return jar
    for jar in jars:
        if jar.name.lower() == "server.jar":
            return jar
    return max(jars, key=lambda j: j.stat().st_size)


def _detect_type_and_version(root: Path, jar: Path | None) -> tuple[str, str]:
    """Best-effort detection of (server_type, mc_version)."""
    server_type, mc_version = "vanilla", ""

    # 1. Our own metadata from a previous MineControl install.
    meta_file = root / "minecontrol.json"
    if meta_file.exists():
        try:
            meta = json.loads(meta_file.read_text(encoding="utf-8"))
            return meta.get("server_type", "vanilla"), meta.get("mc_version", "")
        except (json.JSONDecodeError, OSError):
            pass

    # 2. Jar filename patterns (paper-1.21.4-123.jar and friends).
    if jar:
        for pattern, jar_type in _JAR_PATTERNS:
            match = pattern.match(jar.name)
            if match:
                server_type = jar_type
                mc_version = match.group(1) or mc_version
                break

    # 3. Paper-family version_history.json pins the exact MC version and also
    #    identifies the software ("git-Paper-…", "git-Purpur-…").
    history_file = root / "version_history.json"
    if history_file.exists():
        try:
            current = json.loads(history_file.read_text(encoding="utf-8")).get(
                "currentVersion", ""
            )
            match = _HISTORY_MC_RE.search(current)
            if match:
                mc_version = match.group(1)
            lowered = current.lower()
            for known in ("purpur", "paper", "spigot", "fabric"):
                if known in lowered:
                    server_type = known
                    break
        except (json.JSONDecodeError, OSError):
            pass

    # 4. Loader directories are a strong signal for modded servers.
    if server_type == "vanilla":
        if (root / "mods").is_dir() and (root / ".fabric").is_dir():
            server_type = "fabric"
        elif (root / "plugins").is_dir():
            server_type = "paper"

    return server_type, mc_version


def inspect_folder(path: str) -> dict:
    """Analyse a folder and report what we would import. Raises ValueError."""
    root = Path(path).expanduser().resolve()
    if not root.is_dir():
        raise ValueError("Folder does not exist")

    jar = _find_jar(root)
    props = _parse_properties(root / "server.properties")
    server_type, mc_version = _detect_type_and_version(root, jar)

    eula_file = root / "eula.txt"
    eula_accepted = eula_file.exists() and "eula=true" in eula_file.read_text(
        encoding="utf-8", errors="replace"
    ).replace(" ", "").lower()

    def _int(value: str | None, default: int) -> int:
        try:
            return int(value)  # type: ignore[arg-type]
        except (TypeError, ValueError):
            return default

    with get_conn() as conn:
        already = conn.execute(
            "SELECT id, name FROM servers WHERE path = ?", (str(root),)
        ).fetchone()

    return {
        "path": str(root),
        "valid": jar is not None,
        "jar_name": jar.name if jar else None,
        "server_type": server_type,
        "mc_version": mc_version,
        "port": _int(props.get("server-port"), 25565),
        "motd": props.get("motd", ""),
        "world_name": props.get("level-name", "world"),
        "max_players": _int(props.get("max-players"), 20),
        "eula_accepted": eula_accepted,
        "has_properties": bool(props),
        "rcon_enabled": props.get("enable-rcon", "").lower() == "true",
        "already_imported": dict(already) if already else None,
    }


def import_folder(path: str, name: str | None = None) -> int:
    """Register an existing server folder and return the new server id."""
    info = inspect_folder(path)
    if not info["valid"]:
        raise ValueError("No server jar found in that folder")
    if info["already_imported"]:
        raise ValueError(
            f"Folder is already registered as '{info['already_imported']['name']}'"
        )

    root = Path(info["path"])
    props = _parse_properties(root / "server.properties")
    rcon_port = 0
    rcon_password = ""
    if info["rcon_enabled"]:
        try:
            rcon_port = int(props.get("rcon.port", 0))
        except ValueError:
            rcon_port = 0
        rcon_password = props.get("rcon.password", "")

    try:
        with get_conn() as conn:
            cursor = conn.execute(
                """
                INSERT INTO servers
                    (name, server_type, mc_version, build, path, jar_name,
                     min_ram_mb, max_ram_mb, port, folder, status,
                     rcon_port, rcon_password)
                VALUES (?, ?, ?, NULL, ?, ?, 1024, 2048, ?, 'imported', 'stopped', ?, ?)
                """,
                (
                    name or root.name,
                    info["server_type"],
                    info["mc_version"] or "unknown",
                    str(root),
                    info["jar_name"],
                    info["port"],
                    rcon_port,
                    rcon_password,
                ),
            )
            server_id = cursor.lastrowid
    except sqlite3.IntegrityError as exc:
        raise ValueError("Folder is already registered") from exc
    return server_id
