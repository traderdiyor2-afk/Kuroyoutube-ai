#!/usr/bin/env python3
"""Fail-closed validator for the KURO layered 2D production manifest."""
from __future__ import annotations
import argparse, json, struct, sys
from pathlib import Path

REQUIRED_HERO_LAYERS = ("head","face","eyes","brows","mouth","beard","hair_back","hair_front","ponytail","torso","arms","hands","legs","costume")
ALLOWED_STATUS = {"NOT_STARTED","IN_PROGRESS","BLOCKED","IMPLEMENTED","TESTED","APPROVED"}
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
CANVAS = (1080, 1920)

def _asset_path(root: Path, rel: str, label: str, errors: list[str]) -> Path | None:
    path = (root / rel).resolve()
    try:
        path.relative_to(root.resolve())
    except ValueError:
        errors.append(f"asset path escapes project root: {label}={rel}")
        return None
    if not path.is_file() or path.stat().st_size == 0:
        errors.append(f"asset not present yet: {label}={rel}")
        return None
    return path

def _png_dimensions(path: Path) -> tuple[int, int] | None:
    try:
        with path.open("rb") as stream:
            header = stream.read(24)
        if len(header) < 24 or header[:8] != PNG_SIGNATURE or header[12:16] != b"IHDR":
            return None
        return struct.unpack(">II", header[16:24])
    except OSError:
        return None

def _require_png(root: Path, rel: str, label: str, errors: list[str], canvas: tuple[int, int] | None = None) -> None:
    path = _asset_path(root, rel, label, errors)
    if path is None:
        return
    dimensions = _png_dimensions(path)
    if dimensions is None:
        errors.append(f"asset is not a readable PNG: {label}={rel}")
    elif canvas and dimensions != canvas:
        errors.append(f"asset canvas must be {canvas[0]}x{canvas[1]}: {label}={rel} is {dimensions[0]}x{dimensions[1]}")

def validate_manifest(manifest: dict, root: Path) -> list[str]:
    errors = []
    if manifest.get("schema_version") != 1: errors.append("schema_version must equal 1")
    delivery = manifest.get("delivery", {})
    if (delivery.get("width"), delivery.get("height"), delivery.get("fps")) != (1080,1920,30): errors.append("delivery must be 1080x1920 at 30 fps")
    if manifest.get("publish", {}).get("enabled") is not False: errors.append("publishing must remain explicitly disabled")
    assets = manifest.get("assets", {})
    for group in ("hero","environment","props"):
        if not isinstance(assets.get(group), dict): errors.append(f"missing assets.{group} map")
    hero = assets.get("hero", {}) if isinstance(assets.get("hero"), dict) else {}
    model_sheet = hero.get("approved_model_sheet")
    if not model_sheet:
        errors.append("missing approved hero model-sheet mapping")
    else:
        source_path = _asset_path(root, model_sheet, "hero.approved_model_sheet", errors)
        if source_path is not None:
            if source_path.suffix.lower() not in {".png", ".webp"}:
                errors.append("approved model-sheet must be PNG or WebP")
            elif source_path.suffix.lower() == ".png" and _png_dimensions(source_path) is None:
                errors.append(f"approved model-sheet is not a readable PNG: {model_sheet}")
    layers = hero.get("layers", {})
    if not isinstance(layers, dict): layers = {}
    for layer in REQUIRED_HERO_LAYERS:
        rel = layers.get(layer)
        if not rel:
            errors.append(f"missing hero layer mapping: {layer}")
            continue
        _require_png(root, rel, f"hero.layers.{layer}", errors, CANVAS)
    environment = assets.get("environment", {}) if isinstance(assets.get("environment"), dict) else {}
    background = environment.get("primary")
    if not background:
        errors.append("missing environment.primary mapping")
    else:
        _require_png(root, background, "environment.primary", errors, CANVAS)
    props = assets.get("props", {}) if isinstance(assets.get("props"), dict) else {}
    katana = props.get("katana")
    if not katana:
        errors.append("missing props.katana mapping")
    else:
        _require_png(root, katana, "props.katana", errors, CANVAS)
    shots = manifest.get("shots", [])
    if not shots: errors.append("at least one shot is required")
    previous_end = 0.0
    for i, shot in enumerate(shots, 1):
        start, end = shot.get("start_seconds"), shot.get("end_seconds")
        if not isinstance(start,(int,float)) or not isinstance(end,(int,float)) or end <= start:
            errors.append(f"shot {i}: invalid timing")
            continue
        if start < previous_end: errors.append(f"shot {i}: overlapping or out-of-order")
        previous_end = max(previous_end, end)
        if not shot.get("camera") or not shot.get("visual_action"): errors.append(f"shot {i}: camera and visual_action required")
    if manifest.get("status") not in ALLOWED_STATUS: errors.append("invalid production status")
    return errors

def main() -> int:
    p=argparse.ArgumentParser()
    p.add_argument("--manifest",default="production/trendkuro/short-01.json")
    p.add_argument("--root",default=".")
    p.add_argument("--report",default="")
    a=p.parse_args()
    root=Path(a.root).resolve()
    mp=(root/a.manifest).resolve()
    try: mp.relative_to(root)
    except ValueError:
        print("ERROR: manifest path escapes project root",file=sys.stderr)
        return 2
    try: data=json.loads(mp.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"ERROR: cannot read manifest: {exc}",file=sys.stderr)
        return 2
    errors=validate_manifest(data,root)
    report={"project":data.get("project"),"status":data.get("status"),"shots":len(data.get("shots",[])),"ready_to_render":not errors,"publish_enabled":data.get("publish",{}).get("enabled"),"errors":errors}
    rendered=json.dumps(report,indent=2)
    print(rendered)
    if a.report: Path(a.report).write_text(rendered+"\n",encoding="utf-8")
    return 0 if not errors else 2

if __name__=="__main__": raise SystemExit(main())
