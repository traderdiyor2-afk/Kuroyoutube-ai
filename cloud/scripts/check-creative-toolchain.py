"""Report actual KURO creative-tool availability without pretending optional apps are installed.

Optional service endpoints are only checked when configured. No credentials are printed.
"""
import json
import os
import shutil
import urllib.request
from pathlib import Path

def command(name):
    return shutil.which(name) is not None

def endpoint(name, url):
    if not url:
        return {"configured": False, "reachable": False}
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "KURO-toolchain-probe/1.0"})
        with urllib.request.urlopen(req, timeout=3) as response:
            return {"configured": True, "reachable": 200 <= response.status < 500, "status": response.status}
    except Exception as exc:
        return {"configured": True, "reachable": False, "error": type(exc).__name__}

def main():
    report = {
        "blender": command("blender"),
        "manim": command("manim"),
        "ffmpeg": command("ffmpeg"),
        "node": command("node"),
        "threejs_package": Path("node_modules/three/package.json").is_file(),
        "vroid_studio": "desktop_asset_authoring",
        "mixamo": "account_based_asset_download",
        "blender_mcp": "local_optional_mcp_server_not_assumed",
        "sheepit": "optional_external_render_farm_not_assumed",
        "davinci_resolve": "optional_desktop_finishing_not_assumed",
        "comfyui": endpoint("comfyui", os.getenv("COMFYUI_URL", "").rstrip("/") + "/system_stats" if os.getenv("COMFYUI_URL") else ""),
    }
    print(json.dumps(report, indent=2, sort_keys=True))
    required = ("blender", "manim", "ffmpeg", "node")
    return 0 if all(report[key] for key in required) else 2

if __name__ == "__main__":
    raise SystemExit(main())
