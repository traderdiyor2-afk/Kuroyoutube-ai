"""Vercel diagnostic API for KURO visual workers.

Rendering itself runs on the GitHub Actions worker, where Blender/FFmpeg are installed.
This lightweight API only reports capabilities of the hosted Python runtime.
"""
import importlib.util
import shutil
from fastapi import FastAPI

app = FastAPI(title="KURO Visual Workers", version="1.0.0")

@app.get("/")
@app.get("/health")
def health():
    return {"service": "kuro-visual-workers", "status": "ok", "rendering": "github-actions"}

@app.get("/engines")
def engines():
    return {
        "blender": shutil.which("blender") is not None,
        "manim": shutil.which("manim") is not None or importlib.util.find_spec("manim") is not None,
        "ffmpeg": shutil.which("ffmpeg") is not None,
        "renderExecution": "GitHub Actions runner (not Vercel serverless)",
        "note": "The production render workflow installs Blender, Manim and FFmpeg on its ephemeral runner."
    }
