"""MineControl Pro backend – FastAPI application entry point.

Exposes a local REST + WebSocket API consumed by the Electron/React frontend.
On startup it initialises the SQLite schema and launches a background task that
periodically samples resource usage for every running server so the dashboard
always has fresh data.
"""
from __future__ import annotations

import asyncio
import contextlib
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .core import process, scheduler, service
from .database import init_db
from .routers import (
    console,
    content,
    files,
    install,
    misc,
    players,
    scheduler as scheduler_router,
    servers,
    system,
    worlds,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    scheduler.start()
    task = asyncio.create_task(service.run())
    try:
        yield
    finally:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task
        scheduler.shutdown()
        # Best-effort graceful shutdown of any running servers.
        for proc in process.all_processes().values():
            if proc.is_running:
                await proc.kill()


app = FastAPI(title=settings.APP_NAME, version="0.1.0", lifespan=lifespan)

# The renderer runs on a vite dev server (http://localhost:5173) in dev and on
# the file:// protocol in production; allow both to reach the local API.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(servers.router)
app.include_router(console.router)
app.include_router(install.router)
app.include_router(system.router)
app.include_router(files.router)
app.include_router(players.router)
app.include_router(content.router)
app.include_router(scheduler_router.router)
app.include_router(worlds.router)
app.include_router(misc.router)


@app.get("/api/health")
def health():
    return {"status": "ok", "app": settings.APP_NAME, "data_dir": str(settings.data_dir)}
