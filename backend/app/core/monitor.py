"""Host system resource monitoring."""
from __future__ import annotations

import shutil
from dataclasses import asdict, dataclass

import psutil


@dataclass
class SystemStats:
    cpu_percent: float
    ram_used_mb: float
    ram_total_mb: float
    ram_percent: float
    disk_used_gb: float
    disk_total_gb: float
    disk_percent: float
    net_sent_mb: float
    net_recv_mb: float

    def dict(self) -> dict:
        return asdict(self)


def get_system_stats(path: str = "/") -> SystemStats:
    """Snapshot CPU, RAM, disk, and cumulative network counters."""
    vm = psutil.virtual_memory()
    try:
        usage = shutil.disk_usage(path)
        disk_total = usage.total
        disk_used = usage.used
    except OSError:
        disk_total = disk_used = 0

    net = psutil.net_io_counters()
    return SystemStats(
        cpu_percent=psutil.cpu_percent(interval=None),
        ram_used_mb=round(vm.used / (1024**2), 1),
        ram_total_mb=round(vm.total / (1024**2), 1),
        ram_percent=vm.percent,
        disk_used_gb=round(disk_used / (1024**3), 1),
        disk_total_gb=round(disk_total / (1024**3), 1),
        disk_percent=round((disk_used / disk_total * 100) if disk_total else 0, 1),
        net_sent_mb=round(net.bytes_sent / (1024**2), 1),
        net_recv_mb=round(net.bytes_recv / (1024**2), 1),
    )
