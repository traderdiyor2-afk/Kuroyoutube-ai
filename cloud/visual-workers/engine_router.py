"""Free-only specialist visual worker router.

This dispatches Blender and Manim subprocess scenes. Three.js renders directly inside the
Remotion/Chromium composition and is intentionally not exposed as a Python subprocess engine.
No paid provider is contacted by this router.
"""
import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent

def available():
    return {
        "blender": shutil.which("blender") is not None,
        "manim": shutil.which("manim") is not None,
        "threejs": False,
        "remotion": shutil.which("node") is not None,
        "ffmpeg": shutil.which("ffmpeg") is not None,
    }

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--probe", action="store_true")
    parser.add_argument("--engine", choices=("blender", "manim", "threejs"))
    parser.add_argument("--spec")
    parser.add_argument("--output")
    args = parser.parse_args()
    engines = available()
    if args.probe:
        print(json.dumps(engines, sort_keys=True))
        return 0
    if not args.engine or not args.spec or not args.output:
        parser.error("--engine, --spec and --output are required unless --probe is used")
    if not engines.get(args.engine, False):
        raise SystemExit(f"{args.engine} worker is unavailable on this runner; no paid fallback will be attempted")
    spec = Path(args.spec)
    output = Path(args.output)
    if not spec.is_file():
        raise SystemExit(f"Scene specification not found: {spec}")
    data = json.loads(spec.read_text(encoding="utf-8"))
    if args.engine == "blender":
        if not data.get("objects"):
            raise SystemExit("Blender requires topic-specific objects; refusing generic filler.")
        worker = ROOT / ("blender_character_worker.py" if data.get("characterBlend") else "blender_scene.py")
        command = ["blender", "-b", "--python", str(worker), "--", str(spec), str(output)]
    elif args.engine == "manim":
        if not data.get("title") or not data.get("steps"):
            raise SystemExit("Manim requires a specific title and explanatory steps.")
        import os
        import tempfile
        env = dict(os.environ)
        env["KURO_SCENE_SPEC"] = json.dumps(data, ensure_ascii=False)
        media_dir = tempfile.mkdtemp(prefix="kuro-manim-")
        command = ["manim", "-qh", "--format", "mp4", "-r", f"{data.get('width', 1920)},{data.get('height', 1080)}", "--media_dir", media_dir, str(ROOT / "manim_scene.py"), "ExplainerScene"]
        result = subprocess.run(command, env=env, check=False)
        if result.returncode:
            raise SystemExit(result.returncode)
        candidates = list(Path(media_dir).rglob("ExplainerScene.mp4"))
        if not candidates:
            raise SystemExit("Manim completed without producing an MP4 artifact.")
        output.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(candidates[0], output)
        if output.stat().st_size == 0:
            raise SystemExit("Manim output file is empty.")
        print(str(output))
        return 0
    else:
        raise SystemExit("Three.js is not enabled yet: headless-WebGL capture and artifact tests are required.")
    completed = subprocess.run(command, check=False)
    if completed.returncode:
        raise SystemExit(completed.returncode)
    if not output.is_file() or output.stat().st_size == 0:
        raise SystemExit("Worker returned without a non-empty output file.")
    print(str(output))
    return 0

if __name__ == "__main__":
    sys.exit(main())
