"""Live server process management.

Each running Minecraft server is wrapped in a :class:`ServerProcess` that owns
the Java subprocess, buffers console output, parses interesting log lines (TPS,
players, crashes), and exposes an async stream consumed by the WebSocket
console. Processes are tracked in a module-level registry keyed by server id.
"""
from __future__ import annotations

import asyncio
import re
import time
from collections import deque
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Optional

import psutil

# Regexes for parsing common server log lines.
_JOIN_RE = re.compile(r"]: (\w{1,16}) joined the game")
_LEAVE_RE = re.compile(r"]: (\w{1,16}) left the game")
_DONE_RE = re.compile(r'Done \([\d.]+s\)! For help')
_CRASH_RE = re.compile(
    r"(Exception|OutOfMemoryError|crash|Failed to start|EXCEPTION_ACCESS_VIOLATION)",
    re.IGNORECASE,
)

MAX_LOG_LINES = 2000


def _log(category: str, message: str, server_id: int) -> None:
    """Best-effort structured logging (imported lazily to avoid import cycles)."""
    try:
        from . import logs

        logs.record(category, message, server_id)
    except Exception:  # noqa: BLE001
        pass


@dataclass
class ConsoleLine:
    timestamp: str
    text: str


@dataclass
class RuntimeStats:
    status: str = "stopped"
    pid: Optional[int] = None
    cpu_percent: float = 0.0
    memory_mb: float = 0.0
    started_at: Optional[float] = None
    players: list[str] = field(default_factory=list)
    tps: float = 20.0
    mspt: float = 0.0

    @property
    def uptime_seconds(self) -> int:
        if self.started_at is None:
            return 0
        return int(time.time() - self.started_at)


class ServerProcess:
    """Owns and supervises a single Minecraft server subprocess."""

    def __init__(
        self,
        server_id: int,
        cwd: Path,
        command: list[str],
        on_status_change=None,
    ) -> None:
        self.server_id = server_id
        self.cwd = cwd
        self.command = command
        self.on_status_change = on_status_change

        self._proc: Optional[asyncio.subprocess.Process] = None
        self._ps: Optional[psutil.Process] = None
        self._buffer: deque[ConsoleLine] = deque(maxlen=MAX_LOG_LINES)
        self._subscribers: set[asyncio.Queue] = set()
        self._reader_task: Optional[asyncio.Task] = None
        self._crashed = False
        # Set True once the crash has been acted on (e.g. auto-restart) so the
        # background service does not restart repeatedly.
        self.crash_handled = False
        self.stats = RuntimeStats()

    # ---- lifecycle -----------------------------------------------------

    @property
    def is_running(self) -> bool:
        return self._proc is not None and self._proc.returncode is None

    async def start(self) -> None:
        if self.is_running:
            return
        self._crashed = False
        self.crash_handled = False
        self._set_status("starting")
        self._proc = await asyncio.create_subprocess_exec(
            *self.command,
            cwd=str(self.cwd),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT,
        )
        self.stats.pid = self._proc.pid
        self.stats.started_at = time.time()
        try:
            self._ps = psutil.Process(self._proc.pid)
        except psutil.NoSuchProcess:
            self._ps = None
        self._reader_task = asyncio.create_task(self._read_output())

    async def _read_output(self) -> None:
        assert self._proc and self._proc.stdout
        try:
            async for raw in self._proc.stdout:
                line = raw.decode("utf-8", errors="replace").rstrip("\r\n")
                self._handle_line(line)
        except Exception as exc:  # pragma: no cover - defensive
            self._handle_line(f"[MineControl] output reader error: {exc}")
        finally:
            await self._proc.wait()
            code = self._proc.returncode
            if self._crashed or (code not in (0, None)):
                self._set_status("crashed")
            else:
                self._set_status("stopped")
            self.stats.pid = None
            self.stats.started_at = None
            self.stats.players = []

    def _handle_line(self, text: str) -> None:
        line = ConsoleLine(timestamp=datetime.now().strftime("%H:%M:%S"), text=text)
        self._buffer.append(line)

        if _DONE_RE.search(text):
            self._set_status("running")
        if (m := _JOIN_RE.search(text)) and m.group(1) not in self.stats.players:
            self.stats.players.append(m.group(1))
            _log("join", f"{m.group(1)} joined", self.server_id)
        if (m := _LEAVE_RE.search(text)) and m.group(1) in self.stats.players:
            self.stats.players.remove(m.group(1))
            _log("join", f"{m.group(1)} left", self.server_id)
        if _CRASH_RE.search(text):
            self._crashed = True

        for queue in list(self._subscribers):
            try:
                queue.put_nowait(line)
            except asyncio.QueueFull:
                pass

    # ---- control -------------------------------------------------------

    async def send(self, command: str) -> None:
        """Write a command to the server's stdin."""
        if not self.is_running or not self._proc or not self._proc.stdin:
            raise RuntimeError("Server is not running")
        self._proc.stdin.write((command.strip() + "\n").encode("utf-8"))
        await self._proc.stdin.drain()

    async def stop(self, timeout: float = 30.0) -> None:
        """Gracefully stop via the ``stop`` command, then force kill on timeout."""
        if not self.is_running:
            return
        self._set_status("stopping")
        try:
            await self.send("stop")
        except RuntimeError:
            pass
        try:
            await asyncio.wait_for(self._proc.wait(), timeout=timeout)  # type: ignore[union-attr]
        except asyncio.TimeoutError:
            await self.kill()

    async def kill(self) -> None:
        """Forcefully terminate the process tree."""
        if not self._proc:
            return
        try:
            if self._ps and self._ps.is_running():
                for child in self._ps.children(recursive=True):
                    child.kill()
            self._proc.kill()
        except (psutil.NoSuchProcess, ProcessLookupError):
            pass

    async def restart(self) -> None:
        await self.stop()
        await asyncio.sleep(1)
        await self.start()

    # ---- monitoring ----------------------------------------------------

    def sample_resources(self) -> None:
        """Refresh CPU/memory usage for the process tree."""
        if not self._ps or not self._ps.is_running():
            self.stats.cpu_percent = 0.0
            self.stats.memory_mb = 0.0
            return
        try:
            cpu = self._ps.cpu_percent(interval=None)
            mem = self._ps.memory_info().rss
            for child in self._ps.children(recursive=True):
                try:
                    cpu += child.cpu_percent(interval=None)
                    mem += child.memory_info().rss
                except psutil.Error:
                    continue
            self.stats.cpu_percent = round(cpu, 1)
            self.stats.memory_mb = round(mem / (1024 * 1024), 1)
        except psutil.Error:
            self.stats.cpu_percent = 0.0
            self.stats.memory_mb = 0.0

    # ---- console streaming ---------------------------------------------

    def snapshot(self, limit: int = 500) -> list[ConsoleLine]:
        lines = list(self._buffer)
        return lines[-limit:]

    def subscribe(self) -> asyncio.Queue:
        queue: asyncio.Queue = asyncio.Queue(maxsize=1000)
        self._subscribers.add(queue)
        return queue

    def unsubscribe(self, queue: asyncio.Queue) -> None:
        self._subscribers.discard(queue)

    # ---- helpers -------------------------------------------------------

    def _set_status(self, status: str) -> None:
        self.stats.status = status
        if self.on_status_change:
            self.on_status_change(self.server_id, status)


# Registry of live processes keyed by server id.
_registry: dict[int, ServerProcess] = {}


def get_process(server_id: int) -> Optional[ServerProcess]:
    return _registry.get(server_id)


def register(proc: ServerProcess) -> None:
    _registry[proc.server_id] = proc


def unregister(server_id: int) -> None:
    _registry.pop(server_id, None)


def all_processes() -> dict[int, ServerProcess]:
    return dict(_registry)
