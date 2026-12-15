#!/usr/bin/env python3
"""Prepare reviewable KURO model-sheet reference crops.

This deliberately does NOT claim to create rig layers. It extracts clean reference
panels from the approved composite sheet so an artist/rigging step can build
occlusion-correct transparent layers without inventing missing anatomy.
"""
from __future__ import annotations
import argparse
import json
from pathlib import Path
from PIL import Image

# Normalized rectangles (left, top, right, bottom) measured against the supplied
# 1536x1405 character sheet. Slightly inset to avoid panel captions and dividers.
PANELS = {
    "front_full": (0.008, 0.000, 0.207, 0.527),
    "side_full": (0.209, 0.000, 0.365, 0.527),
    "back_full": (0.367, 0.000, 0.527, 0.527),
    "three_quarter_full": (0.529, 0.000, 0.704, 0.527),
    "face_closeup": (0.705, 0.000, 0.930, 0.344),
    "ponytail_back_detail": (0.705, 0.346, 0.922, 0.535),
    "expressions": (0.008, 0.536, 0.925, 0.766),
    "eyes_reference": (0.008, 0.770, 0.168, 0.998),
    "mouth_viseme_reference": (0.170, 0.770, 0.322, 0.998),
    "hands_reference": (0.640, 0.770, 0.890, 0.998),
    "costume_belt_reference": (0.475, 0.770, 0.640, 0.998),
    "katana_reference": (0.930, 0.300, 0.998, 0.765),
}

def crop_box(size: tuple[int, int], rect: tuple[float, float, float, float]):
    w, h = size
    l, t, r, b = rect
    return (round(l*w), round(t*h), round(r*w), round(b*h))

def prepare(source: Path, output: Path) -> dict:
    if not source.is_file():
        raise FileNotFoundError(f"Model-sheet not found: {source}")
    output.mkdir(parents=True, exist_ok=True)
    with Image.open(source) as image:
        image.load()
        source_format = image.format
        source_size = image.size
        if source_format not in {"PNG", "WEBP"}:
            raise ValueError(f"Expected PNG or WebP, got {source_format}")
        if source_size[0] < 1000 or source_size[1] < 900:
            raise ValueError(f"Unexpectedly small model-sheet: {source_size}")
        rgb = image.convert("RGB")
        outputs = {}
        for name, rect in PANELS.items():
            crop = rgb.crop(crop_box(rgb.size, rect))
            target = output / f"{name}.png"
            crop.save(target, format="PNG", optimize=True)
            outputs[name] = {
                "file": target.name,
                "width": crop.width,
                "height": crop.height,
                "role": "reference_only_not_rig_layer",
            }
    report = {
        "source_file": source.name,
        "source_format": source_format,
        "source_width": source_size[0],
        "source_height": source_size[1],
        "character_canon": {
            "hair": "long black ponytail with white/silver-grey strands",
            "facial_hair": "short neat black beard and moustache",
            "headwear": "none",
            "earrings": "none",
            "wardrobe": "dark samurai-inspired clothing",
            "visual_style": "premium hand-drawn 2D anime",
        },
        "panels": outputs,
        "warning": "Crops are reference panels only. Do not feed them to the layered compositor as transparent rig layers.",
        "next_required_step": "Create clean alpha-masked, occlusion-correct head/face/eyes/brows/mouth/beard/hair/torso/arms/hands/legs/costume layers and validate pivots before rigging.",
    }
    (output / "model-sheet-prep-report.json").write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output", default=Path("artifacts/kuro-model-sheet"), type=Path)
    args = parser.parse_args()
    print(json.dumps(prepare(args.input, args.output), indent=2))

if __name__ == "__main__":
    main()
