"""Render actual Blender and Manim test scenes and verify MP4 outputs."""
import json
import os
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix="kuro-worker-ci-") as tmp:
    temp = Path(tmp)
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
        "blender", "-b", "--python", str(ROOT / "visual-workers" / "blender_scene.py"),
        "--", str(blender_spec), str(blender_out)
    ], check=True, timeout=240, stdout=subprocess.DEVNULL)
    assert blender_out.is_file() and blender_out.stat().st_size > 1000, "Blender did not produce an MP4"

    manim_spec = {
        "title": "How a trend spreads",
        "steps": ["First signal appears", "Creators amplify the story", "Audience reaction grows"],
        "width": 640, "height": 360
    }
    manim_env = dict(os.environ)
    manim_env["KURO_SCENE_SPEC"] = json.dumps(manim_spec)
    media_dir = temp / "manim-media"
    subprocess.run([
        "manim", "-ql", "--format", "mp4", "-r", "640,360",
        "--media_dir", str(media_dir), str(ROOT / "visual-workers" / "manim_scene.py"),
        "ExplainerScene"
    ], check=True, timeout=240, env=manim_env, stdout=subprocess.DEVNULL)
    manim_files = list(media_dir.rglob("ExplainerScene.mp4"))
    assert manim_files and manim_files[0].stat().st_size > 1000, "Manim did not produce an MP4"
    for path in (blender_out, manim_files[0]):
        probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                "-of", "default=noprint_wrappers=1:nokey=1", str(path)],
                               check=True, capture_output=True, text=True)
        assert float(probe.stdout.strip()) > 0.5, f"Invalid duration for {path.name}"
    print("PASS: Blender and Manim produced verified moving MP4 scenes.")
