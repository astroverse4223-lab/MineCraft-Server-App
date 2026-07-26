"""Network tools: local/public IP, port availability, ping."""
from __future__ import annotations

import socket
import subprocess
from dataclasses import dataclass

import requests


@dataclass
class NetworkInfo:
    local_ip: str
    public_ip: str | None
    hostname: str


def get_local_ip() -> str:
    """Determine the primary LAN IP by opening a throwaway UDP socket."""
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.connect(("8.8.8.8", 80))
        return sock.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        sock.close()


def get_public_ip(timeout: float = 4.0) -> str | None:
    """Fetch the public IP from a lightweight external service."""
    for url in ("https://api.ipify.org", "https://ifconfig.me/ip"):
        try:
            resp = requests.get(url, timeout=timeout)
            if resp.ok:
                ip = resp.text.strip()
                if ip:
                    return ip
        except requests.RequestException:
            continue
    return None


def is_port_free(port: int, host: str = "0.0.0.0") -> bool:
    """Return True if the TCP port can be bound (i.e. is not in use)."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            sock.bind((host, port))
            return True
        except OSError:
            return False


def check_port_open(host: str, port: int, timeout: float = 3.0) -> bool:
    """Return True if a TCP connection to ``host:port`` succeeds."""
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


def ping(host: str, count: int = 4) -> dict:
    """Ping a host and return the raw output plus reachability."""
    import os

    flag = "-n" if os.name == "nt" else "-c"
    try:
        result = subprocess.run(
            ["ping", flag, str(count), host],
            capture_output=True,
            text=True,
            timeout=15,
        )
        return {"reachable": result.returncode == 0, "output": result.stdout}
    except (OSError, subprocess.SubprocessError) as exc:
        return {"reachable": False, "output": str(exc)}


def get_network_info() -> NetworkInfo:
    return NetworkInfo(
        local_ip=get_local_ip(),
        public_ip=get_public_ip(),
        hostname=socket.gethostname(),
    )
