"""Render actual Blender and Manim scenes through the same router used by production."""
import json
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ROUTER = ROOT / "visual-workers" / "engine_router.py"

with tempfile.TemporaryDirectory(prefix="kuro-worker-ci-") as tmp:
    temp = Path(tmp)
    probe = subprocess.run(
        ["python3", str(ROUTER), "--probe"], check=True, capture_output=True, text=True
    )
    engines = json.loads(probe.stdout)
    assert engines.get("blender") and engines.get("manim"), f"Missing specialist runtime: {engines}"

    blender_spec = temp / "blender.json"
    blender_out = temp / "blender.mp4"
    blender_spec.write_text(json.dumps({
        "width": 360, "height": 640, "renderPercentage": 20,
        "renderSamples": 2, "fps": 12, "frames": 48,
        "environmentColor": "#101827",
        "objects": [{
            "name": "Animated orbit planet", "shape": "sphere",
            "color": "#2878D0", "location": [0, 0, 0],
            "scale": [1.5, 1.5, 1.5],
            "motion": {"from": [0, 0, 0], "to": [0.4, 0, 0.2], "rotationDegrees": 45}
        }],
        "camera": {"location": [7, -11, 6], "rotationDegrees": [62, 0, 32], "dolly": 1.0}
    }), encoding="utf-8")
    subprocess.run([
        "python3", str(ROUTER), "--engine", "blender",
        "--spec", str(blender_spec), "--output", str(blender_out)
    ], check=True, timeout=300, stdout=subprocess.DEVNULL)
    assert blender_out.is_file() and blender_out.stat().st_size > 1000, "Blender router did not produce an MP4"

    manim_spec = temp / "manim.json"
    manim_out = temp / "manim.mp4"
    manim_spec.write_text(json.dumps({
        "title": "How a trend spreads",
        "steps": ["First signal appears", "Creators amplify the story", "Audience reaction grows"],
        "width": 640, "height": 360
    }), encoding="utf-8")
    subprocess.run([
        "python3", str(ROUTER), "--engine", "manim",
        "--spec", str(manim_spec), "--output", str(manim_out)
    ], check=True, timeout=300, stdout=subprocess.DEVNULL)
    assert manim_out.is_file() and manim_out.stat().st_size > 1000, "Manim router did not produce an MP4"

    for path in (blender_out, manim_out):
        probe = subprocess.run([
            "ffprobe", "-v", "error", "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1", str(path)
        ], check=True, capture_output=True, text=True)
        assert float(probe.stdout.strip()) > 0.5, f"Invalid duration for {path.name}"
    print("PASS: Blender and Manim production router paths produced verified moving MP4 scenes.")
