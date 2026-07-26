"""One-click server installation.

Downloads the correct server jar for the selected software and version from the
official distribution APIs, writes ``server.properties`` and ``eula.txt``, and
reports progress via an optional callback. Network calls are executed in a
thread pool by the caller so the event loop is never blocked.
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Optional

import requests

ProgressCb = Optional[Callable[[str, float], None]]

# Public distribution endpoints.
# PaperMC migrated from the deprecated v2 API to the "Fill" v3 API.
PAPER_API = "https://fill.papermc.io/v3"
PURPUR_API = "https://api.purpurmc.org/v2/purpur"
FABRIC_API = "https://meta.fabricmc.net/v2"
VANILLA_MANIFEST = "https://launchermeta.mojang.com/mc/game/version_manifest_v2.json"

_TIMEOUT = 30


@dataclass
class InstallResult:
    jar_name: str
    resolved_build: Optional[str]


def _report(cb: ProgressCb, message: str, pct: float) -> None:
    if cb:
        cb(message, pct)


def _download(url: str, dest: Path, cb: ProgressCb, base_pct: float = 40.0) -> None:
    """Stream a file to disk, emitting progress between base_pct and 95%."""
    with requests.get(url, stream=True, timeout=_TIMEOUT) as resp:
        resp.raise_for_status()
        total = int(resp.headers.get("content-length", 0))
        done = 0
        dest.parent.mkdir(parents=True, exist_ok=True)
        with open(dest, "wb") as fh:
            for chunk in resp.iter_content(chunk_size=1 << 16):
                if not chunk:
                    continue
                fh.write(chunk)
                done += len(chunk)
                if total:
                    pct = base_pct + (done / total) * (95 - base_pct)
                    _report(cb, f"Downloading… {done // (1024*1024)}MB", pct)


# ---- version listing --------------------------------------------------------

def list_versions(server_type: str) -> list[str]:
    """Return available Minecraft versions for a server type (newest first)."""
    try:
        if server_type == "paper":
            data = requests.get(f"{PAPER_API}/projects/paper", timeout=_TIMEOUT).json()
            # v3 groups versions by major release: {"1.21": ["1.21.4", ...], ...}.
            # Flatten to a flat, newest-first list of stable releases only.
            flat: list[str] = []
            for group in data.get("versions", {}).values():
                flat.extend(v for v in group if "-" not in v)
            return flat
        if server_type == "purpur":
            data = requests.get(PURPUR_API, timeout=_TIMEOUT).json()
            return list(reversed(data.get("versions", [])))
        if server_type in ("fabric", "quilt"):
            data = requests.get(f"{FABRIC_API}/versions/game", timeout=_TIMEOUT).json()
            return [v["version"] for v in data if v.get("stable")]
        # vanilla / spigot / bukkit / forge / neoforge fall back to Mojang list
        data = requests.get(VANILLA_MANIFEST, timeout=_TIMEOUT).json()
        return [v["id"] for v in data.get("versions", []) if v["type"] == "release"]
    except requests.RequestException:
        return []


# ---- per-software installers ------------------------------------------------

def _install_paper(version: str, path: Path, cb: ProgressCb) -> InstallResult:
    _report(cb, "Resolving Paper build…", 20)
    latest = requests.get(
        f"{PAPER_API}/projects/paper/versions/{version}/builds/latest", timeout=_TIMEOUT
    ).json()
    download = latest["downloads"]["server:default"]
    _download(download["url"], path / "server.jar", cb)
    return InstallResult(jar_name="server.jar", resolved_build=str(latest.get("id")))


def _install_purpur(version: str, path: Path, cb: ProgressCb) -> InstallResult:
    _report(cb, "Resolving Purpur build…", 20)
    url = f"{PURPUR_API}/{version}/latest/download"
    _download(url, path / "server.jar", cb)
    return InstallResult(jar_name="server.jar", resolved_build="latest")


def _install_fabric(version: str, path: Path, cb: ProgressCb) -> InstallResult:
    _report(cb, "Resolving Fabric loader…", 20)
    loaders = requests.get(f"{FABRIC_API}/versions/loader/{version}", timeout=_TIMEOUT).json()
    loader = loaders[0]["loader"]["version"]
    installers = requests.get(f"{FABRIC_API}/versions/installer", timeout=_TIMEOUT).json()
    installer = installers[0]["version"]
    url = (
        f"{FABRIC_API}/versions/loader/{version}/{loader}/{installer}/server/jar"
    )
    _download(url, path / "server.jar", cb)
    return InstallResult(jar_name="server.jar", resolved_build=loader)


def _install_vanilla(version: str, path: Path, cb: ProgressCb) -> InstallResult:
    _report(cb, "Resolving vanilla jar…", 20)
    manifest = requests.get(VANILLA_MANIFEST, timeout=_TIMEOUT).json()
    entry = next((v for v in manifest["versions"] if v["id"] == version), None)
    if not entry:
        raise ValueError(f"Unknown Minecraft version: {version}")
    meta = requests.get(entry["url"], timeout=_TIMEOUT).json()
    server = meta.get("downloads", {}).get("server")
    if not server:
        raise ValueError(f"No server jar published for {version}")
    _download(server["url"], path / "server.jar", cb)
    return InstallResult(jar_name="server.jar", resolved_build=None)


_INSTALLERS = {
    "paper": _install_paper,
    "purpur": _install_purpur,
    "fabric": _install_fabric,
    "quilt": _install_fabric,  # Quilt server jars share Fabric's server bootstrap
    "vanilla": _install_vanilla,
    # spigot/bukkit/forge/neoforge require build tools/installers; we fall back
    # to vanilla jars as a working baseline that users can replace.
    "spigot": _install_vanilla,
    "bukkit": _install_vanilla,
    "forge": _install_vanilla,
    "neoforge": _install_vanilla,
}


# ---- config generation ------------------------------------------------------

def write_server_properties(path: Path, opts: dict) -> None:
    props = {
        "server-port": opts.get("port", 25565),
        "level-name": opts.get("world_name", "world"),
        "motd": opts.get("motd", "A MineControl Pro server"),
        "difficulty": opts.get("difficulty", "normal"),
        "gamemode": opts.get("gamemode", "survival"),
        "max-players": opts.get("max_players", 20),
        "online-mode": "true",
        "enable-command-block": "false",
        "spawn-protection": 16,
        "view-distance": 10,
    }
    # Enable RCON so MineControl can query players/TPS and send reliable commands.
    if opts.get("rcon_port") and opts.get("rcon_password"):
        props["enable-rcon"] = "true"
        props["rcon.port"] = opts["rcon_port"]
        props["rcon.password"] = opts["rcon_password"]
        props["broadcast-rcon-to-ops"] = "false"
    lines = ["# Generated by MineControl Pro"]
    lines += [f"{key}={value}" for key, value in props.items()]
    (path / "server.properties").write_text("\n".join(lines) + "\n", encoding="utf-8")


def write_eula(path: Path, accepted: bool) -> None:
    value = "true" if accepted else "false"
    (path / "eula.txt").write_text(
        f"# EULA acceptance recorded by MineControl Pro\neula={value}\n",
        encoding="utf-8",
    )


# ---- public entry point -----------------------------------------------------

def install_server(
    server_type: str,
    version: str,
    path: Path,
    options: dict,
    progress: ProgressCb = None,
    write_config: bool = True,
) -> InstallResult:
    """Install a server jar and (optionally) generate baseline config files.

    ``write_config`` is set False by the update manager so an in-place update
    replaces only the jar and preserves the user's existing configuration.
    """
    path.mkdir(parents=True, exist_ok=True)
    _report(progress, "Starting installation…", 5)

    installer = _INSTALLERS.get(server_type)
    if installer is None:
        raise ValueError(f"Unsupported server type: {server_type}")

    result = installer(version, path, progress)

    if write_config:
        _report(progress, "Writing configuration…", 96)
        write_server_properties(path, options)
        write_eula(path, options.get("accept_eula", True))

    # Persist install metadata for later reference.
    (path / "minecontrol.json").write_text(
        json.dumps(
            {"server_type": server_type, "mc_version": version, "build": result.resolved_build},
            indent=2,
        ),
        encoding="utf-8",
    )
    _report(progress, "Installation complete", 100)
    return result
