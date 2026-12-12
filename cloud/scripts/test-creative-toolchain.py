"""Static contract checks for KURO creative toolchain manifest."""
import json
from pathlib import Path
p=Path(__file__).resolve().parents[1]/"config"/"creative-toolchain.json"
data=json.loads(p.read_text(encoding="utf-8"))
required={"vroid","mixamo","blender","blender_mcp","eevee","manim","threejs","comfyui","animatediff","wan2gp","ltx_video","colab","kaggle","sheepit","resolve","remotion","ffmpeg"}
assert required.issubset(data["tools"])
assert data["policies"]["no_silent_paid_fallback"] is True
assert data["policies"]["no_public_blender_mcp_socket"] is True
assert data["policies"]["no_publishing_without_explicit_approval"] is True
print("PASS: all requested creative helpers are registered in one KURO toolchain.")
