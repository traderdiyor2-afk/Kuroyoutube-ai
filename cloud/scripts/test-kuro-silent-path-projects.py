#!/usr/bin/env python3
"""Validate the KURO Silent Path sample episodes and daily production pack."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
projects = [
    ROOT / "projects/kuro-silent-path/short-001-endless-scroll/production.json",
    ROOT / "projects/kuro-silent-path/short-002-first-step/production.json",
]
manifest = json.loads((ROOT / "projects/kuro-silent-path/channel-production.json").read_text(encoding="utf-8"))
assert manifest["dailyShortsTarget"] == 2
assert manifest["weeklyLongFormTarget"] == 1
assert manifest["productionPolicy"]["publishToYoutube"] is False
assert manifest["productionPolicy"]["paidFallback"] is False

for path in projects:
    data = json.loads(path.read_text(encoding="utf-8"))
    project = data["project"]
    scenes = data["scenes"]
    duration = project["durationSeconds"]
    assert project["format"] == "SHORT"
    assert project["aspectRatio"] == "9:16"
    assert project["width"] == 1080 and project["height"] == 1920
    assert project["fps"] == 24
    assert project["frameCount"] == duration * project["fps"]
    assert project["delivery"]["privatePreviewOnly"] is True
    assert project["delivery"]["publishToYoutube"] is False
    assert data["voiceover"]["script"].strip()
    assert data["voiceover"]["captions"] == "word-for-word, timed to narration"
    assert scenes and scenes[0]["startSeconds"] == 0
    cursor = 0
    for scene in scenes:
        assert scene["startSeconds"] == cursor, f"{path}: gap/overlap before {scene['id']}"
        assert scene["durationSeconds"] > 0
        assert scene.get("needsCharacterRig") is True
        assert scene.get("preferredEngine") == "blender"
        cursor += scene["durationSeconds"]
    assert cursor == duration, f"{path}: scenes do not cover the full duration"
    assert scenes[-1].get("finalText", {}).get("headline"), f"{path}: missing end card"
    assert project["characterContinuity"]["lockIdentityAcrossShots"] is True
    assert project["characterContinuity"]["assetRequirement"]
    mode = data["editorial"]["sourcePackRequired"]
    if data["project"]["editorialMode"] == "modern-life-reflection":
        assert "currentContext" in data["editorial"]
        assert mode is False, "Everyday observation must not pretend to be a sourced breaking-news claim."
    else:
        assert data["project"]["editorialMode"] == "timeless-wisdom"

print("KURO Silent Path: both sample Shorts and daily production pack validated.")
