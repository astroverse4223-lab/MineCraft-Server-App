"""Plugin & mod management via the Modrinth API.

A single integration covers both server plugins (Paper/Spigot/Bukkit/Purpur)
and mods (Fabric/Forge/NeoForge/Quilt). Modrinth exposes loader + game-version
facets so we can surface only compatible content and resolve dependencies.
"""
from __future__ import annotations

from pathlib import Path

import requests

API = "https://api.modrinth.com/v2"
_HEADERS = {"User-Agent": "MineControlPro/0.1 (local desktop app)"}
_TIMEOUT = 20

# Server software → Modrinth loader facet.
_LOADER = {
    "paper": "paper",
    "purpur": "purpur",
    "spigot": "spigot",
    "bukkit": "bukkit",
    "fabric": "fabric",
    "forge": "forge",
    "neoforge": "neoforge",
    "quilt": "quilt",
}

# Loaders whose content installs into plugins/ rather than mods/.
_PLUGIN_LOADERS = {"paper", "purpur", "spigot", "bukkit"}


def content_dir(server_type: str) -> str:
    return "plugins" if _LOADER.get(server_type) in _PLUGIN_LOADERS else "mods"


def loader_for(server_type: str) -> str:
    return _LOADER.get(server_type, "paper")


def _has_known_version(mc_version: str | None) -> bool:
    """Imported servers may have an unknown MC version; skip version filters then."""
    return bool(mc_version) and mc_version.lower() != "unknown"


def search(server_type: str, mc_version: str, query: str = "", limit: int = 20) -> list[dict]:
    """Search Modrinth for content compatible with the server."""
    loader = loader_for(server_type)
    facets = [[f"categories:{loader}"]]
    if _has_known_version(mc_version):
        facets.append([f"versions:{mc_version}"])
    project_type = "plugin" if loader in _PLUGIN_LOADERS else "mod"
    facets.append([f"project_type:{project_type}"])
    params = {
        "query": query,
        "limit": limit,
        "index": "relevance",
        "facets": _json(facets),
    }
    try:
        resp = requests.get(f"{API}/search", params=params, headers=_HEADERS, timeout=_TIMEOUT)
        resp.raise_for_status()
        hits = resp.json().get("hits", [])
    except requests.RequestException:
        return []
    return [
        {
            "project_id": h["project_id"],
            "slug": h["slug"],
            "title": h["title"],
            "description": h["description"],
            "downloads": h.get("downloads", 0),
            "icon_url": h.get("icon_url"),
            "author": h.get("author"),
            "categories": h.get("categories", []),
        }
        for h in hits
    ]


def _json(value) -> str:
    import json

    return json.dumps(value)


def get_versions(project_id: str, server_type: str, mc_version: str) -> list[dict]:
    """List compatible versions of a project, stable releases first, newest first."""
    loader = loader_for(server_type)
    params = {"loaders": _json([loader])}
    if _has_known_version(mc_version):
        params["game_versions"] = _json([mc_version])
    try:
        resp = requests.get(
            f"{API}/project/{project_id}/version",
            params=params,
            headers=_HEADERS,
            timeout=_TIMEOUT,
        )
        resp.raise_for_status()
        versions = resp.json()
    except requests.RequestException:
        return []
    # Modrinth returns newest first; prefer full releases over beta/alpha builds
    # while preserving recency within each group.
    versions.sort(key=lambda v: 0 if v.get("version_type") == "release" else 1)
    return [
        {
            "id": v["id"],
            "name": v["name"],
            "version_number": v["version_number"],
            "version_type": v.get("version_type", "release"),
            "dependencies": v.get("dependencies", []),
            "files": v.get("files", []),
        }
        for v in versions
    ]


def install(
    server_path: str,
    server_type: str,
    mc_version: str,
    project_id: str,
    resolve_deps: bool = True,
) -> dict:
    """Download the latest compatible file for a project into the server.

    When ``resolve_deps`` is set, required dependencies are installed too.
    """
    versions = get_versions(project_id, server_type, mc_version)
    if not versions:
        raise ValueError("No compatible version found for this server")

    target_dir = Path(server_path) / content_dir(server_type)
    target_dir.mkdir(parents=True, exist_ok=True)

    installed: list[str] = []
    _install_version(versions[0], target_dir, installed)

    if resolve_deps:
        for dep in versions[0].get("dependencies", []):
            if dep.get("dependency_type") == "required" and dep.get("project_id"):
                dep_versions = get_versions(dep["project_id"], server_type, mc_version)
                if dep_versions:
                    _install_version(dep_versions[0], target_dir, installed)

    return {"installed": installed}


def _install_version(version: dict, target_dir: Path, installed: list[str]) -> None:
    primary = next((f for f in version["files"] if f.get("primary")), None) or (
        version["files"][0] if version["files"] else None
    )
    if not primary:
        return
    dest = target_dir / primary["filename"]
    with requests.get(primary["url"], stream=True, headers=_HEADERS, timeout=_TIMEOUT) as resp:
        resp.raise_for_status()
        with open(dest, "wb") as fh:
            for chunk in resp.iter_content(chunk_size=1 << 16):
                fh.write(chunk)
    installed.append(primary["filename"])


def list_installed(server_path: str, server_type: str) -> list[dict]:
    """List installed jar files in the plugins/mods directory."""
    directory = Path(server_path) / content_dir(server_type)
    if not directory.exists():
        return []
    items = []
    for jar in sorted(directory.iterdir()):
        if jar.suffix.lower() in (".jar", ".disabled"):
            items.append(
                {
                    "filename": jar.name,
                    "size": jar.stat().st_size,
                    "enabled": jar.suffix.lower() == ".jar",
                }
            )
    return items


def toggle(server_path: str, server_type: str, filename: str) -> bool:
    """Enable/disable a jar via the .disabled suffix. Returns the new enabled state."""
    directory = Path(server_path) / content_dir(server_type)
    target = directory / filename
    if not target.exists():
        raise FileNotFoundError(filename)
    if filename.endswith(".disabled"):
        target.rename(directory / filename[: -len(".disabled")])
        return True
    target.rename(directory / f"{filename}.disabled")
    return False


def remove(server_path: str, server_type: str, filename: str) -> None:
    directory = Path(server_path) / content_dir(server_type)
    target = directory / filename
    if target.exists():
        target.unlink()
