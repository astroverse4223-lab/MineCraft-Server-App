"""Asynchronous Minecraft RCON client.

Implements the Source RCON protocol used by Minecraft servers. RCON gives us a
reliable command channel (independent of stdin) and lets us query live data
such as player lists and Paper/Purpur TPS that plain console scraping cannot.

Protocol reference: little-endian packets of
``length | request_id | type | payload\\0\\0`` where type is 3 (auth),
2 (command / auth response) or 0 (response value).
"""
from __future__ import annotations

import asyncio
import struct

_AUTH = 3
_AUTH_RESPONSE = 2
_EXEC = 2
_RESPONSE = 0


class RconError(Exception):
    """Raised on authentication failure or protocol errors."""


class RconClient:
    """Minimal async RCON client for a single request/response exchange."""

    def __init__(self, host: str, port: int, password: str, timeout: float = 5.0) -> None:
        self.host = host
        self.port = port
        self.password = password
        self.timeout = timeout
        self._reader: asyncio.StreamReader | None = None
        self._writer: asyncio.StreamWriter | None = None
        self._request_id = 0

    async def __aenter__(self) -> "RconClient":
        await self.connect()
        return self

    async def __aexit__(self, *_exc) -> None:
        await self.close()

    async def connect(self) -> None:
        self._reader, self._writer = await asyncio.wait_for(
            asyncio.open_connection(self.host, self.port), timeout=self.timeout
        )
        auth_id = await self._send(_AUTH, self.password)
        # A response id of -1 signals authentication failure.
        if auth_id == -1:
            raise RconError("RCON authentication failed")

    async def command(self, cmd: str) -> str:
        """Execute a command and return the server's textual response."""
        if not self._writer:
            raise RconError("Not connected")
        await self._write_packet(_EXEC, cmd)
        _, _, body = await self._read_packet()
        return body

    async def _send(self, packet_type: int, payload: str) -> int:
        await self._write_packet(packet_type, payload)
        response_id, _, _ = await self._read_packet()
        return response_id

    async def _write_packet(self, packet_type: int, payload: str) -> None:
        assert self._writer
        self._request_id += 1
        data = struct.pack("<ii", self._request_id, packet_type) + payload.encode("utf-8") + b"\x00\x00"
        self._writer.write(struct.pack("<i", len(data)) + data)
        await self._writer.drain()

    async def _read_packet(self) -> tuple[int, int, str]:
        assert self._reader
        raw_len = await asyncio.wait_for(self._reader.readexactly(4), timeout=self.timeout)
        (length,) = struct.unpack("<i", raw_len)
        data = await asyncio.wait_for(self._reader.readexactly(length), timeout=self.timeout)
        response_id, packet_type = struct.unpack("<ii", data[:8])
        body = data[8:-2].decode("utf-8", errors="replace")
        return response_id, packet_type, body

    async def close(self) -> None:
        if self._writer:
            self._writer.close()
            try:
                await self._writer.wait_closed()
            except (OSError, asyncio.TimeoutError):
                pass
            self._writer = None
            self._reader = None


async def rcon_command(host: str, port: int, password: str, command: str) -> str:
    """One-shot helper: connect, run a single command, and disconnect."""
    async with RconClient(host, port, password) as client:
        return await client.command(command)
