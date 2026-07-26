"""Application configuration and filesystem layout.

All user data (database, servers, backups, logs) lives under a single
data directory so the application is fully portable. The location can be
overridden with the ``MINECONTROL_DATA_DIR`` environment variable, which the
Electron main process sets to the OS user-data folder in production.
"""
from __future__ import annotations

import os
from pathlib import Path


def _default_data_dir() -> Path:
    """Return the default data directory.

    On Windows we use ``%APPDATA%/MineControl Pro``; otherwise a folder in the
    user's home directory. In development, ``MINECONTROL_DATA_DIR`` is set to a
    local ``./data`` folder by the dev tooling.
    """
    env = os.environ.get("MINECONTROL_DATA_DIR")
    if env:
        return Path(env).expanduser().resolve()

    if os.name == "nt":
        base = os.environ.get("APPDATA", str(Path.home()))
        return Path(base) / "MineControl Pro"
    return Path.home() / ".minecontrol-pro"


class Settings:
    """Centralised runtime settings and derived paths."""

    APP_NAME = "MineControl Pro"
    API_HOST = os.environ.get("MINECONTROL_HOST", "127.0.0.1")
    API_PORT = int(os.environ.get("MINECONTROL_PORT", "8770"))

    def __init__(self) -> None:
        self.data_dir: Path = _default_data_dir()
        self.servers_dir: Path = self.data_dir / "servers"
        self.backups_dir: Path = self.data_dir / "backups"
        self.logs_dir: Path = self.data_dir / "logs"
        self.cache_dir: Path = self.data_dir / "cache"
        self.db_path: Path = self.data_dir / "minecontrol.db"
        self._ensure_dirs()

    def _ensure_dirs(self) -> None:
        for path in (
            self.data_dir,
            self.servers_dir,
            self.backups_dir,
            self.logs_dir,
            self.cache_dir,
        ):
            path.mkdir(parents=True, exist_ok=True)


settings = Settings()
