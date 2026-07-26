"""Java detection and version recommendation.

Minecraft versions require specific Java runtimes. This module locates Java
installations on the machine and maps a Minecraft version to the recommended
major Java version so servers launch with a compatible runtime.
"""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import tarfile
import zipfile
from dataclasses import dataclass
from pathlib import Path

import requests

from ..config import settings


@dataclass
class JavaInstall:
    path: str
    version: str
    major: int


_VERSION_RE = re.compile(r'version "?(\d+)(?:\.(\d+))?')


def _probe(java_exe: str) -> JavaInstall | None:
    """Run ``java -version`` and parse the reported version string."""
    try:
        result = subprocess.run(
            [java_exe, "-version"],
            capture_output=True,
            text=True,
            timeout=10,
        )
        output = (result.stderr or "") + (result.stdout or "")
        match = _VERSION_RE.search(output)
        if not match:
            return None
        first = int(match.group(1))
        # Legacy scheme "1.8" -> major 8; modern scheme "17" -> major 17.
        if first == 1 and match.group(2):
            major = int(match.group(2))
        else:
            major = first
        version = output.splitlines()[0].strip() if output else str(major)
        return JavaInstall(path=java_exe, version=version, major=major)
    except (OSError, subprocess.SubprocessError):
        return None


def managed_java_dir() -> Path:
    """Directory where MineControl keeps runtimes it installed itself."""
    return settings.data_dir / "java"


def _candidate_paths() -> list[str]:
    """Collect likely Java executable locations on Windows and Unix."""
    candidates: list[str] = []

    # Runtimes installed by MineControl take priority over system installs.
    exe_name = "java.exe" if os.name == "nt" else "java"
    if managed_java_dir().exists():
        for exe in managed_java_dir().glob(f"*/bin/{exe_name}"):
            candidates.append(str(exe))

    on_path = shutil.which("java")
    if on_path:
        candidates.append(on_path)

    java_home = os.environ.get("JAVA_HOME")
    if java_home:
        exe = Path(java_home) / "bin" / ("java.exe" if os.name == "nt" else "java")
        if exe.exists():
            candidates.append(str(exe))

    if os.name == "nt":
        roots = [
            Path(os.environ.get("ProgramFiles", r"C:\\Program Files")),
            Path(os.environ.get("ProgramFiles(x86)", r"C:\\Program Files (x86)")),
        ]
        vendors = ["Java", "Eclipse Adoptium", "Microsoft", "Zulu", "Amazon Corretto"]
        for root in roots:
            for vendor in vendors:
                base = root / vendor
                if not base.exists():
                    continue
                for jdk in base.glob("*/bin/java.exe"):
                    candidates.append(str(jdk))
    else:
        for base in (Path("/usr/lib/jvm"), Path("/Library/Java/JavaVirtualMachines")):
            if base.exists():
                for exe in base.glob("*/bin/java"):
                    candidates.append(str(exe))

    # De-duplicate while preserving order.
    seen: set[str] = set()
    unique: list[str] = []
    for candidate in candidates:
        norm = os.path.normcase(os.path.abspath(candidate))
        if norm not in seen:
            seen.add(norm)
            unique.append(candidate)
    return unique


def detect_java() -> list[JavaInstall]:
    """Return all discovered Java installations."""
    installs: list[JavaInstall] = []
    seen_majors: set[tuple[int, str]] = set()
    for path in _candidate_paths():
        info = _probe(path)
        if info and (info.major, info.path) not in seen_majors:
            seen_majors.add((info.major, info.path))
            installs.append(info)
    return installs


def recommended_java_major(mc_version: str) -> int:
    """Recommend a Java major version for a given Minecraft version.

    Handles both the classic ``1.MINOR.PATCH`` scheme and the newer calendar
    versioning (e.g. ``26.2``) that Mojang adopted, which always targets a
    modern Java runtime.
    """
    try:
        parts = mc_version.split("-")[0].split(".")
        major = int(parts[0])
        minor = int(parts[1]) if len(parts) > 1 else 0
        patch = int(parts[2]) if len(parts) > 2 else 0
    except (ValueError, IndexError):
        return 21

    # Calendar-versioned releases (major != 1) require the latest LTS.
    if major != 1:
        return 21

    if minor >= 21:
        return 21
    if minor == 20 and patch >= 5:
        return 21
    if minor >= 18:
        return 17
    if minor == 17:
        return 16
    return 8


_ADOPTIUM_API = "https://api.adoptium.net/v3"


def install_temurin(major: int) -> JavaInstall:
    """Download and install an Eclipse Temurin JRE into the managed directory.

    Blocking (network + disk); callers should run it in a thread. Returns the
    resulting install after verifying it runs.
    """
    if major not in (8, 11, 16, 17, 21):
        raise ValueError(f"Unsupported Java version: {major}")

    import platform

    system = platform.system()
    os_name = {"Windows": "windows", "Darwin": "mac"}.get(system, "linux")
    resp = requests.get(
        f"{_ADOPTIUM_API}/assets/latest/{major}/hotspot",
        params={"os": os_name, "architecture": "x64", "image_type": "jre"},
        timeout=30,
    )
    resp.raise_for_status()
    assets = resp.json()
    if not assets:
        raise RuntimeError(f"No Temurin {major} JRE available for {os_name} x64")

    package = assets[0]["binary"]["package"]
    release = assets[0].get("release_name", f"temurin-{major}")
    dest_root = managed_java_dir()
    dest_root.mkdir(parents=True, exist_ok=True)

    exe_name = "java.exe" if os.name == "nt" else "java"
    existing = dest_root / release / "bin" / exe_name
    if existing.exists():
        info = _probe(str(existing))
        if info:
            return info

    archive = settings.cache_dir / package["name"]
    with requests.get(package["link"], stream=True, timeout=60) as download:
        download.raise_for_status()
        with open(archive, "wb") as fh:
            for chunk in download.iter_content(chunk_size=1 << 16):
                fh.write(chunk)

    # Archives contain a single top-level folder named after the release.
    if archive.suffix == ".zip":
        with zipfile.ZipFile(archive) as zf:
            zf.extractall(dest_root)
    else:
        with tarfile.open(archive) as tf:
            tf.extractall(dest_root, filter="data")
    archive.unlink(missing_ok=True)

    java_exe = next(dest_root.glob(f"{release}*/bin/{exe_name}"), None)
    if java_exe is None:
        # Fall back to any newly created folder containing a java executable.
        java_exe = next(dest_root.glob(f"*/bin/{exe_name}"), None)
    if java_exe is None:
        raise RuntimeError("Downloaded archive did not contain a Java runtime")

    info = _probe(str(java_exe))
    if info is None:
        raise RuntimeError("Installed Java runtime failed to run")
    return info


def pick_java(mc_version: str, explicit: str | None = None) -> str:
    """Choose the best Java executable for a server.

    Prefers an explicit path, then the closest install that meets the
    recommended major version, then anything available, then ``java`` on PATH.
    """
    if explicit and Path(explicit).exists():
        return explicit

    installs = detect_java()
    if not installs:
        return "java"

    target = recommended_java_major(mc_version)
    eligible = [i for i in installs if i.major >= target]
    if eligible:
        return min(eligible, key=lambda i: i.major).path
    return max(installs, key=lambda i: i.major).path
