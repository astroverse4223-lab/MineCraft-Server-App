"""Pydantic schemas for request/response validation."""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

ServerType = Literal[
    "vanilla",
    "paper",
    "purpur",
    "spigot",
    "bukkit",
    "fabric",
    "forge",
    "neoforge",
    "quilt",
    "bedrock",
]

Difficulty = Literal["peaceful", "easy", "normal", "hard"]
Gamemode = Literal["survival", "creative", "adventure", "spectator"]


class ServerCreate(BaseModel):
    """Payload for one-click server creation."""

    name: str = Field(..., min_length=1, max_length=64)
    server_type: ServerType
    mc_version: str
    build: Optional[str] = None
    min_ram_mb: int = 1024
    max_ram_mb: int = 2048
    port: int = 25565
    world_name: str = "world"
    difficulty: Difficulty = "normal"
    gamemode: Gamemode = "survival"
    max_players: int = 20
    motd: str = "A MineControl Pro server"
    folder: str = ""
    accept_eula: bool = True


class ServerUpdate(BaseModel):
    name: Optional[str] = None
    min_ram_mb: Optional[int] = None
    max_ram_mb: Optional[int] = None
    port: Optional[int] = None
    java_path: Optional[str] = None
    extra_flags: Optional[str] = None
    folder: Optional[str] = None
    favorite: Optional[bool] = None
    auto_restart: Optional[bool] = None
    backup_keep: Optional[int] = Field(None, ge=0, le=500)


class ServerImport(BaseModel):
    """Payload for adopting an existing server folder."""

    path: str = Field(..., min_length=1)
    name: Optional[str] = Field(None, max_length=64)


class IconUpload(BaseModel):
    """Base64-encoded image data for the server icon (any common format)."""

    data: str = Field(..., min_length=1)


class ServerOut(BaseModel):
    id: int
    name: str
    server_type: str
    mc_version: str
    build: Optional[str]
    path: str
    jar_name: str
    java_path: Optional[str]
    min_ram_mb: int
    max_ram_mb: int
    port: int
    extra_flags: str
    folder: str
    favorite: bool
    auto_restart: bool
    status: str
    created_at: str
    updated_at: str


class CommandIn(BaseModel):
    command: str = Field(..., min_length=1)


class ConfigPropertyUpdate(BaseModel):
    updates: dict[str, str]


class TaskCreate(BaseModel):
    server_id: Optional[int] = None
    name: str
    action: Literal["restart", "stop", "backup", "command", "announce"]
    payload: str = ""
    cron: str
    enabled: bool = True


class PlayerAction(BaseModel):
    verb: Literal[
        "kick", "ban", "pardon", "op", "deop", "whitelist_add", "whitelist_remove",
        "gamemode", "kill", "heal", "feed", "tp", "give", "message",
    ]
    player: str
    extra: str = ""


class ContentInstall(BaseModel):
    project_id: str
    resolve_deps: bool = True


class WorldOp(BaseModel):
    name: str
    new_name: Optional[str] = None


class PasswordSet(BaseModel):
    password: str


class PasswordCheck(BaseModel):
    password: str

