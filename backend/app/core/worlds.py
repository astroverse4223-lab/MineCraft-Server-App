"""World management: list, create, clone, rename, delete, export, import."""
from __future__ import annotations

import shutil
import zipfile
from pathlib import Path

_DIM_SUFFIXES = ("_nether", "_the_end")


def _is_world(path: Path) -> bool:
    return path.is_dir() and (path / "level.dat").exists()


def _dir_size(path: Path) -> int:
    return sum(f.stat().st_size for f in path.rglob("*") if f.is_file())


def list_worlds(server_path: str) -> list[dict]:
    """List world folders (those containing level.dat), excluding dimension dirs."""
    root = Path(server_path)
    worlds = []
    for item in root.iterdir():
        if not _is_world(item):
            continue
        # Skip Paper's split dimension folders; report them as part of overworld.
        if item.name.endswith(_DIM_SUFFIXES):
            continue
        has_nether = (root / f"{item.name}_nether").exists() or (item / "DIM-1").exists()
        has_end = (root / f"{item.name}_the_end").exists() or (item / "DIM1").exists()
        worlds.append(
            {
                "name": item.name,
                "size_bytes": _dir_size(item),
                "has_nether": has_nether,
                "has_end": has_end,
            }
        )
    return worlds


def delete_world(server_path: str, name: str) -> None:
    root = Path(server_path)
    for suffix in ("", *_DIM_SUFFIXES):
        target = root / f"{name}{suffix}"
        if target.exists():
            shutil.rmtree(target, ignore_errors=True)


def clone_world(server_path: str, name: str, new_name: str) -> None:
    root = Path(server_path)
    src = root / name
    if not _is_world(src):
        raise ValueError("Source world not found")
    dest = root / new_name
    if dest.exists():
        raise ValueError("A world with that name already exists")
    shutil.copytree(src, dest)
    for suffix in _DIM_SUFFIXES:
        dim_src = root / f"{name}{suffix}"
        if dim_src.exists():
            shutil.copytree(dim_src, root / f"{new_name}{suffix}")


def rename_world(server_path: str, name: str, new_name: str) -> None:
    root = Path(server_path)
    for suffix in ("", *_DIM_SUFFIXES):
        src = root / f"{name}{suffix}"
        if src.exists():
            src.rename(root / f"{new_name}{suffix}")


def export_world(server_path: str, name: str, dest_zip: str) -> str:
    """Zip a world (with its dimension folders) to ``dest_zip``."""
    root = Path(server_path)
    src = root / name
    if not _is_world(src):
        raise ValueError("World not found")
    dest = Path(dest_zip)
    dest.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as archive:
        for suffix in ("", *_DIM_SUFFIXES):
            folder = root / f"{name}{suffix}"
            if not folder.exists():
                continue
            for file in folder.rglob("*"):
                if file.is_file():
                    archive.write(file, file.relative_to(root))
    return str(dest)


def import_world(server_path: str, zip_path: str) -> None:
    """Extract a world zip into the server directory."""
    root = Path(server_path)
    with zipfile.ZipFile(zip_path, "r") as archive:
        archive.extractall(root)
