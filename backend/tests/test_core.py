"""Unit tests for pure backend logic (no network or subprocess required)."""
from __future__ import annotations

import os
import tempfile

import pytest

from app.core import auth, config_schema, content, importer, java_manager, players, worlds
from app.database import get_conn, init_db


# ---- Java version recommendation -------------------------------------------

@pytest.mark.parametrize(
    "version,expected",
    [
        ("1.8.8", 8),
        ("1.16.5", 8),
        ("1.17.1", 16),
        ("1.18.2", 17),
        ("1.20.1", 17),
        ("1.20.6", 21),
        ("1.21.4", 21),
        ("26.2", 21),      # calendar versioning → latest LTS
        ("garbage", 21),   # unpar. fallback
    ],
)
def test_recommended_java_major(version, expected):
    assert java_manager.recommended_java_major(version) == expected


# ---- Content (plugin/mod) mapping ------------------------------------------

def test_content_dir_and_loader():
    assert content.content_dir("paper") == "plugins"
    assert content.content_dir("purpur") == "plugins"
    assert content.content_dir("fabric") == "mods"
    assert content.content_dir("neoforge") == "mods"
    assert content.loader_for("quilt") == "quilt"
    assert content.loader_for("unknown") == "paper"


# ---- Config schema describe ------------------------------------------------

def test_config_schema_describe_orders_known_first():
    props = {"unknown-key": "x", "difficulty": "hard", "pvp": "true"}
    fields = config_schema.describe(props)
    keys = [f["key"] for f in fields]
    # Known keys come before unknown ones.
    assert keys.index("difficulty") < keys.index("unknown-key")
    assert keys.index("pvp") < keys.index("unknown-key")
    pvp = next(f for f in fields if f["key"] == "pvp")
    assert pvp["type"] == "bool"
    assert pvp["known"] is True


# ---- Player list parsing ----------------------------------------------------

def test_player_list_regex():
    line = "There are 2 of a max of 20 players online: Steve, Alex"
    count = players._COUNT_RE.search(line)
    names = players._LIST_RE.search(line)
    assert count and int(count.group(2)) == 20
    assert names and [n.strip() for n in names.group(1).split(",")] == ["Steve", "Alex"]


# ---- Auth password hashing --------------------------------------------------

def test_password_hash_roundtrip():
    hashed = auth.hash_password("hunter2")
    assert "$" in hashed
    assert auth.verify_password("hunter2", hashed)
    assert not auth.verify_password("wrong", hashed)
    assert not auth.verify_password("hunter2", "")


# ---- Server import -----------------------------------------------------------

def test_inspect_folder_detects_paper():
    init_db()
    with tempfile.TemporaryDirectory() as tmp:
        open(os.path.join(tmp, "paper-1.21.4-131.jar"), "w").close()
        with open(os.path.join(tmp, "server.properties"), "w") as fh:
            fh.write("server-port=25599\nmotd=Hello\nlevel-name=myworld\n")
        with open(os.path.join(tmp, "eula.txt"), "w") as fh:
            fh.write("eula=true\n")

        info = importer.inspect_folder(tmp)
        assert info["valid"]
        assert info["server_type"] == "paper"
        assert info["mc_version"] == "1.21.4"
        assert info["port"] == 25599
        assert info["world_name"] == "myworld"
        assert info["eula_accepted"]
        assert info["already_imported"] is None


def test_inspect_folder_rejects_missing_dir():
    with pytest.raises(ValueError):
        importer.inspect_folder(os.path.join(tempfile.gettempdir(), "no-such-dir-xyz"))


def test_import_folder_registers_and_blocks_duplicates():
    init_db()
    with tempfile.TemporaryDirectory() as tmp:
        open(os.path.join(tmp, "server.jar"), "w").close()
        server_id = importer.import_folder(tmp, "Imported Test")
        try:
            info = importer.inspect_folder(tmp)
            assert info["already_imported"]["id"] == server_id
            with pytest.raises(ValueError):
                importer.import_folder(tmp)
        finally:
            with get_conn() as conn:
                conn.execute("DELETE FROM servers WHERE id = ?", (server_id,))


# ---- Backup retention ----------------------------------------------------------

def test_prune_backups_keeps_newest():
    from app.core import backups as backup_svc

    init_db()
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO servers (name, server_type, mc_version, path, backup_keep) "
            "VALUES ('prune-test', 'paper', '1.21', ?, 2)",
            (os.path.join(tempfile.gettempdir(), "prune-test-server"),),
        )
        server_id = cur.lastrowid
        for i in range(5):
            conn.execute(
                "INSERT INTO backups (server_id, filename, created_at) "
                "VALUES (?, ?, datetime('now', ?))",
                (server_id, f"backup-{i}.zip", f"-{5 - i} minutes"),
            )
    try:
        deleted = backup_svc.prune_backups(server_id)
        assert deleted == 3
        remaining = backup_svc.list_backups(server_id)
        assert [b["filename"] for b in remaining] == ["backup-4.zip", "backup-3.zip"]
    finally:
        with get_conn() as conn:
            conn.execute("DELETE FROM servers WHERE id = ?", (server_id,))


# ---- World detection --------------------------------------------------------

def test_is_world_detection():
    with tempfile.TemporaryDirectory() as tmp:
        world = os.path.join(tmp, "world")
        os.makedirs(world)
        # No level.dat yet → not a world.
        assert worlds.list_worlds(tmp) == []
        open(os.path.join(world, "level.dat"), "w").close()
        found = worlds.list_worlds(tmp)
        assert len(found) == 1 and found[0]["name"] == "world"
