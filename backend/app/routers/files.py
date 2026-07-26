"""Server file manager and configuration editor endpoints.

All paths are validated to stay inside the target server directory to prevent
path-traversal attacks (OWASP A01/A05).
"""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..core import server_manager as svc
from ..schemas import IconUpload

router = APIRouter(prefix="/api/servers", tags=["files"])

# Files we will never expose through the text editor for safety.
_TEXT_EXTENSIONS = {
    ".txt", ".properties", ".json", ".yml", ".yaml", ".toml",
    ".log", ".md", ".conf", ".cfg", ".sh", ".bat",
}


class FileWrite(BaseModel):
    content: str


class PropsUpdate(BaseModel):
    updates: dict[str, str]


def _server_root(server_id: int) -> Path:
    server = svc.get_server(server_id)
    if not server:
        raise HTTPException(status_code=404, detail="Server not found")
    return Path(server["path"]).resolve()


def _safe_join(root: Path, relative: str) -> Path:
    """Resolve ``relative`` under ``root`` and reject escapes."""
    target = (root / relative).resolve()
    if root != target and root not in target.parents:
        raise HTTPException(status_code=400, detail="Invalid path")
    return target


@router.get("/{server_id}/files")
def list_files(server_id: int, path: str = ""):
    root = _server_root(server_id)
    target = _safe_join(root, path)
    if not target.exists() or not target.is_dir():
        raise HTTPException(status_code=404, detail="Directory not found")

    entries = []
    for item in sorted(target.iterdir(), key=lambda p: (p.is_file(), p.name.lower())):
        stat = item.stat()
        entries.append(
            {
                "name": item.name,
                "path": str(item.relative_to(root)).replace("\\", "/"),
                "is_dir": item.is_dir(),
                "size": stat.st_size,
                "modified": stat.st_mtime,
                "editable": item.suffix.lower() in _TEXT_EXTENSIONS,
            }
        )
    return {"path": path, "entries": entries}


@router.get("/{server_id}/files/read")
def read_file(server_id: int, path: str):
    root = _server_root(server_id)
    target = _safe_join(root, path)
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    if target.suffix.lower() not in _TEXT_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Not a text file")
    try:
        return {"path": path, "content": target.read_text(encoding="utf-8", errors="replace")}
    except OSError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@router.put("/{server_id}/files/write")
def write_file(server_id: int, path: str, payload: FileWrite):
    root = _server_root(server_id)
    target = _safe_join(root, path)
    if target.suffix.lower() not in _TEXT_EXTENSIONS:
        raise HTTPException(status_code=415, detail="Not an editable text file")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(payload.content, encoding="utf-8")
    return {"ok": True}


@router.delete("/{server_id}/files")
def delete_file(server_id: int, path: str):
    import shutil

    root = _server_root(server_id)
    target = _safe_join(root, path)
    if target == root:
        raise HTTPException(status_code=400, detail="Cannot delete server root")
    if not target.exists():
        raise HTTPException(status_code=404, detail="Not found")
    if target.is_dir():
        shutil.rmtree(target, ignore_errors=True)
    else:
        target.unlink()
    return {"ok": True}


def _parse_properties(text: str) -> dict[str, str]:
    result: dict[str, str] = {}
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        result[key.strip()] = value.strip()
    return result


# ---- server icon --------------------------------------------------------------

@router.get("/{server_id}/icon")
def get_icon(server_id: int):
    """Return the server icon as a base64 data URL, or null if unset."""
    import base64

    icon = _server_root(server_id) / "server-icon.png"
    if not icon.exists():
        return {"icon": None}
    encoded = base64.b64encode(icon.read_bytes()).decode("ascii")
    return {"icon": f"data:image/png;base64,{encoded}"}


@router.put("/{server_id}/icon")
def set_icon(server_id: int, payload: IconUpload):
    """Accept any common image, resize to the required 64×64 PNG."""
    import base64
    import io

    from PIL import Image, UnidentifiedImageError

    root = _server_root(server_id)
    # Tolerate both raw base64 and full data URLs.
    data = payload.data.split(",", 1)[-1]
    try:
        raw = base64.b64decode(data)
        image = Image.open(io.BytesIO(raw))
        image = image.convert("RGBA").resize((64, 64), Image.LANCZOS)
    except (ValueError, UnidentifiedImageError, OSError) as exc:
        raise HTTPException(status_code=400, detail="Not a valid image") from exc
    image.save(root / "server-icon.png", format="PNG")
    return {"ok": True}


@router.delete("/{server_id}/icon")
def delete_icon(server_id: int):
    icon = _server_root(server_id) / "server-icon.png"
    icon.unlink(missing_ok=True)
    return {"ok": True}


# ---- raw log files (logs/ and crash-reports/) ----------------------------------

_LOG_DIRS = ("logs", "crash-reports")


@router.get("/{server_id}/logfiles")
def list_log_files(server_id: int):
    """Enumerate server log files and crash reports, newest first."""
    root = _server_root(server_id)
    entries = []
    for dirname in _LOG_DIRS:
        folder = root / dirname
        if not folder.is_dir():
            continue
        for file in folder.iterdir():
            if not file.is_file():
                continue
            stat = file.stat()
            entries.append(
                {
                    "name": f"{dirname}/{file.name}",
                    "size": stat.st_size,
                    "modified": stat.st_mtime,
                    "kind": "crash" if dirname == "crash-reports" else "log",
                }
            )
    entries.sort(key=lambda e: e["modified"], reverse=True)
    return {"files": entries}


@router.get("/{server_id}/logfiles/read")
def read_log_file(server_id: int, name: str, tail: int = 500):
    """Read the last ``tail`` lines of a log file; transparently gunzips."""
    import gzip

    root = _server_root(server_id)
    target = _safe_join(root, name)
    relative = target.relative_to(root).as_posix()
    if not any(relative.startswith(f"{d}/") for d in _LOG_DIRS):
        raise HTTPException(status_code=400, detail="Not a log file")
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="File not found")

    tail = max(1, min(tail, 5000))
    try:
        if target.suffix == ".gz":
            with gzip.open(target, "rt", encoding="utf-8", errors="replace") as fh:
                lines = fh.readlines()
        else:
            lines = target.read_text(encoding="utf-8", errors="replace").splitlines(
                keepends=True
            )
    except OSError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return {
        "name": name,
        "total_lines": len(lines),
        "content": "".join(lines[-tail:]),
    }


# ---- server.properties structured editing -----------------------------------


@router.get("/{server_id}/properties")
def get_properties(server_id: int):
    root = _server_root(server_id)
    props_file = root / "server.properties"
    if not props_file.exists():
        return {"properties": {}}
    return {"properties": _parse_properties(props_file.read_text(encoding="utf-8"))}


@router.put("/{server_id}/properties")
def update_properties(server_id: int, payload: PropsUpdate):
    root = _server_root(server_id)
    props_file = root / "server.properties"
    current = _parse_properties(props_file.read_text(encoding="utf-8")) if props_file.exists() else {}
    current.update(payload.updates)
    lines = ["# Edited by MineControl Pro"]
    lines += [f"{key}={value}" for key, value in sorted(current.items())]
    props_file.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return {"properties": current}
