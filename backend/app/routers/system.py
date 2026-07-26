"""System, network, Java, and dashboard metric endpoints."""
from __future__ import annotations

import asyncio
from dataclasses import asdict

from fastapi import APIRouter, HTTPException

from ..config import settings
from ..core import java_manager, monitor, network, process
from ..core import server_manager as svc

router = APIRouter(prefix="/api/system", tags=["system"])


@router.get("/stats")
def system_stats():
    """Host CPU/RAM/disk/network snapshot for the dashboard."""
    return monitor.get_system_stats(str(settings.data_dir)).dict()


@router.get("/network")
async def network_info():
    info = await asyncio.to_thread(network.get_network_info)
    return asdict(info)


@router.get("/port/{port}")
def port_status(port: int):
    return {"port": port, "free": network.is_port_free(port)}


@router.get("/ping/{host}")
async def ping_host(host: str):
    return await asyncio.to_thread(network.ping, host)


@router.get("/java")
def java_installs():
    installs = java_manager.detect_java()
    return {"installs": [asdict(i) for i in installs]}


@router.get("/java/recommend/{mc_version}")
def java_recommend(mc_version: str):
    return {"major": java_manager.recommended_java_major(mc_version)}


@router.post("/java/install/{major}")
async def java_install(major: int):
    """Download and install a Temurin JRE (blocking download in a thread)."""
    try:
        install = await asyncio.to_thread(java_manager.install_temurin, major)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001 - network/extract failures
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return asdict(install)


@router.get("/servers/metrics")
def servers_metrics():
    """Aggregate live runtime metrics for every running server."""
    metrics = []
    for server_id, proc in process.all_processes().items():
        proc.sample_resources()
        server = svc.get_server(server_id)
        metrics.append(
            {
                "server_id": server_id,
                "name": server["name"] if server else str(server_id),
                "status": proc.stats.status,
                "cpu_percent": proc.stats.cpu_percent,
                "memory_mb": proc.stats.memory_mb,
                "players": proc.stats.players,
                "player_count": len(proc.stats.players),
                "tps": proc.stats.tps,
                "mspt": proc.stats.mspt,
                "uptime_seconds": proc.stats.uptime_seconds,
                "port": server["port"] if server else None,
            }
        )
    return {"metrics": metrics}
