"""Player management via RCON: live list, TPS/MSPT, and moderation actions."""
from __future__ import annotations

import re

from . import process
from . import server_manager as svc

# "There are 2 of a max of 20 players online: Steve, Alex"
_LIST_RE = re.compile(r"players online:?\s*(.*)$", re.IGNORECASE)
_COUNT_RE = re.compile(r"are\s+(\d+)\s+of\s+a\s+max\s+of\s+(\d+)", re.IGNORECASE)
# Paper/Purpur "tps": "TPS from last 1m, 5m, 15m: 20.0, 20.0, 20.0"
_TPS_RE = re.compile(r"([\d.]+),?\s*([\d.]+)?,?\s*([\d.]+)?")


async def _rcon(server_id: int, command: str) -> str:
    return await svc.rcon(server_id, command)


async def get_players(server_id: int) -> dict:
    """Return online players and counts, preferring RCON, then log parsing."""
    proc = process.get_process(server_id)
    online: list[str] = []
    max_players = 0
    try:
        response = await _rcon(server_id, "list")
        if response:
            count = _COUNT_RE.search(response)
            if count:
                max_players = int(count.group(2))
            names = _LIST_RE.search(response)
            if names and names.group(1).strip():
                online = [n.strip() for n in names.group(1).split(",") if n.strip()]
    except Exception:  # noqa: BLE001 - fall back to log-parsed list
        pass

    if not online and proc:
        online = list(proc.stats.players)

    # Cache back onto the process stats for the dashboard.
    if proc:
        proc.stats.players = online
    return {"online": online, "count": len(online), "max": max_players}


async def refresh_tps(server_id: int) -> None:
    """Query Paper/Purpur TPS + MSPT and cache onto the process stats."""
    proc = process.get_process(server_id)
    if not proc or not proc.is_running:
        return
    try:
        tps_resp = await _rcon(server_id, "tps")
        if tps_resp:
            # Strip color codes and grab the first number after the colon.
            clean = re.sub(r"§.|\x1b\[[0-9;]*m", "", tps_resp)
            after = clean.split(":", 1)[-1]
            m = _TPS_RE.search(after)
            if m:
                proc.stats.tps = min(float(m.group(1)), 20.0)
    except Exception:  # noqa: BLE001
        pass
    try:
        mspt_resp = await _rcon(server_id, "mspt")
        if mspt_resp:
            clean = re.sub(r"§.|\x1b\[[0-9;]*m", "", mspt_resp)
            nums = re.findall(r"[\d.]+", clean)
            if nums:
                proc.stats.mspt = float(nums[0])
    except Exception:  # noqa: BLE001
        pass


# ---- moderation actions -----------------------------------------------------

async def action(server_id: int, verb: str, player: str, extra: str = "") -> str:
    """Run a moderation command for a player and return the RCON response."""
    commands = {
        "kick": f"kick {player} {extra}".strip(),
        "ban": f"ban {player} {extra}".strip(),
        "pardon": f"pardon {player}",
        "op": f"op {player}",
        "deop": f"deop {player}",
        "whitelist_add": f"whitelist add {player}",
        "whitelist_remove": f"whitelist remove {player}",
        "gamemode": f"gamemode {extra} {player}",
        "kill": f"kill {player}",
        "heal": f"effect give {player} minecraft:instant_health 1 10",
        "feed": f"effect give {player} minecraft:saturation 1 10",
        "tp": f"tp {player} {extra}",
        "give": f"give {player} {extra}",
        "message": f"tell {player} {extra}",
    }
    cmd = commands.get(verb)
    if cmd is None:
        raise ValueError(f"Unknown player action: {verb}")
    return await _rcon(server_id, cmd)
