"""Human-friendly metadata for ``server.properties`` keys.

Drives a graphical config editor: each entry provides a label, description,
input type, and (for enums) options, so users edit toggles/dropdowns instead
of raw text.
"""
from __future__ import annotations

# type: bool | int | string | enum
PROPERTY_SCHEMA: dict[str, dict] = {
    "motd": {"label": "MOTD", "type": "string", "desc": "Message shown in the server list."},
    "gamemode": {
        "label": "Default Gamemode",
        "type": "enum",
        "options": ["survival", "creative", "adventure", "spectator"],
        "desc": "Gamemode assigned to players when they join.",
    },
    "difficulty": {
        "label": "Difficulty",
        "type": "enum",
        "options": ["peaceful", "easy", "normal", "hard"],
        "desc": "World difficulty affecting mobs and hunger.",
    },
    "max-players": {"label": "Max Players", "type": "int", "desc": "Maximum simultaneous players."},
    "pvp": {"label": "PvP", "type": "bool", "desc": "Allow players to damage each other."},
    "online-mode": {
        "label": "Online Mode",
        "type": "bool",
        "desc": "Authenticate players against Mojang. Disable only for offline/LAN.",
    },
    "white-list": {"label": "Whitelist", "type": "bool", "desc": "Only allow whitelisted players."},
    "hardcore": {"label": "Hardcore", "type": "bool", "desc": "Permanent death; ban on death."},
    "allow-flight": {"label": "Allow Flight", "type": "bool", "desc": "Permit flight (anti-cheat aware)."},
    "allow-nether": {"label": "Allow Nether", "type": "bool", "desc": "Enable Nether portals/dimension."},
    "spawn-protection": {"label": "Spawn Protection", "type": "int", "desc": "Radius protected from non-ops."},
    "view-distance": {"label": "View Distance", "type": "int", "desc": "Chunks sent to clients (2–32)."},
    "simulation-distance": {"label": "Simulation Distance", "type": "int", "desc": "Chunks that tick around players."},
    "enable-command-block": {"label": "Command Blocks", "type": "bool", "desc": "Allow command blocks."},
    "level-name": {"label": "World Name", "type": "string", "desc": "Folder name of the active world."},
    "level-seed": {"label": "World Seed", "type": "string", "desc": "Seed used when generating a new world."},
    "level-type": {
        "label": "World Type",
        "type": "enum",
        "options": ["minecraft:normal", "minecraft:flat", "minecraft:large_biomes", "minecraft:amplified"],
        "desc": "Terrain generation preset.",
    },
    "server-port": {"label": "Server Port", "type": "int", "desc": "TCP port players connect to."},
    "spawn-monsters": {"label": "Spawn Monsters", "type": "bool", "desc": "Allow hostile mob spawning."},
    "spawn-animals": {"label": "Spawn Animals", "type": "bool", "desc": "Allow passive mob spawning."},
    "spawn-npcs": {"label": "Spawn Villagers", "type": "bool", "desc": "Allow villager spawning."},
    "force-gamemode": {"label": "Force Gamemode", "type": "bool", "desc": "Reset players to default gamemode on join."},
}


def describe(properties: dict[str, str]) -> list[dict]:
    """Merge raw property values with schema metadata for the UI."""
    result = []
    for key, value in properties.items():
        meta = PROPERTY_SCHEMA.get(key, {"label": key, "type": "string", "desc": ""})
        result.append(
            {
                "key": key,
                "value": value,
                "label": meta["label"],
                "type": meta["type"],
                "desc": meta.get("desc", ""),
                "options": meta.get("options", []),
                "known": key in PROPERTY_SCHEMA,
            }
        )
    # Known keys first (nicer default ordering), then the rest alphabetically.
    result.sort(key=lambda r: (not r["known"], r["label"].lower()))
    return result
