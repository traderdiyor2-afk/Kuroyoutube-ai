#!/usr/bin/env python3
"""Render a layered, full-canvas 2D KURO shot in Blender.

Each PNG layer must use the same transparent 1080x1920 canvas so all parts
remain registered. The renderer deliberately refuses missing artwork.
Run with:
  blender -b --python visual-workers/blender_2d_compositor.py -- \
    --manifest production/trendkuro/short-01.json --root . --output /tmp/kuro-shot.mp4
"""
from __future__ import annotations
import argparse
import json
import sys
from pathlib import Path

LAYER_ORDER = [
    ("background", "environment"),
    ("katana", "props"),
    ("legs", "hero"),
    ("torso", "hero"),
    ("arms", "hero"),
    ("hands", "hero"),
    ("head", "hero"),
    ("hair_back", "hero"),
    ("face", "hero"),
    ("eyes", "hero"),
    ("brows", "hero"),
    ("mouth", "hero"),
    ("beard", "hero"),
    ("hair_front", "hero"),
    ("ponytail", "hero"),
    ("costume", "hero"),
]

def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--manifest", required=True)
    p.add_argument("--root", default=".")
    p.add_argument("--output", required=True)
    p.add_argument("--shot", default="S01")
    return p.parse_args(argv)

def resolve_assets(data, root):
    assets = data["assets"]
    resolved = {}
    for layer, group in LAYER_ORDER:
        if group == "environment":
            rel = assets[group].get("primary")
        elif group == "props":
            rel = assets[group].get("katana")
        else:
            rel = assets[group]["layers"].get(layer)
        if not rel:
            if layer in ("katana",):
                continue
            raise RuntimeError(f"Missing asset mapping for {group}.{layer}")
        path = (root / rel).resolve()
        try:
            path.relative_to(root.resolve())
        except ValueError:
            raise RuntimeError(f"Asset path escapes project root: {rel}")
        if not path.is_file() or path.stat().st_size == 0:
            raise RuntimeError(f"Artwork not ready: {rel}")
        resolved[layer] = path
    return resolved

def make_image_plane(bpy, name, image_path, z, width, height):
    image = bpy.data.images.load(str(image_path), check_existing=True)
    mesh = bpy.data.meshes.new(name + "_mesh")
    verts = [(-width/2, -height/2, z), (width/2, -height/2, z),
             (width/2, height/2, z), (-width/2, height/2, z)]
    mesh.from_pydata(verts, [], [(0, 1, 2, 3)])
    mesh.update()
    uv = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for loop_index, uv_co in zip(poly.loop_indices, ((0,0),(1,0),(1,1),(0,1))):
            uv.data[loop_index].uv = uv_co
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    mat = bpy.data.materials.new(name + "_material")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    nodes.clear()
    tex = nodes.new("ShaderNodeTexImage")
    tex.image = image
    shader = nodes.new("ShaderNodeBsdfPrincipled")
    shader.inputs["Roughness"].default_value = 1.0
    out = nodes.new("ShaderNodeOutputMaterial")
    mat.node_tree.links.new(tex.outputs["Color"], shader.inputs["Base Color"])
    mat.node_tree.links.new(tex.outputs["Alpha"], shader.inputs["Alpha"])
    mat.node_tree.links.new(shader.outputs["BSDF"], out.inputs["Surface"])
    if hasattr(mat, "surface_render_method"):
        mat.surface_render_method = "DITHERED"
    obj.data.materials.append(mat)
    return obj

def main():
    import bpy
    args = parse_args()
    root = Path(args.root).resolve()
    manifest_path = (root / args.manifest).resolve()
    manifest_path.relative_to(root)
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    if data.get("publish", {}).get("enabled") is not False:
        raise RuntimeError("Publishing must remain explicitly disabled")
    width, height, fps = (data["delivery"][k] for k in ("width", "height", "fps"))
    if (width, height, fps) != (1080, 1920, 30):
        raise RuntimeError("Expected vertical 1080x1920 at 30 fps")
    shot = next((s for s in data["shots"] if s["id"] == args.shot), None)
    if shot is None:
        raise RuntimeError(f"Shot not found: {args.shot}")
    assets = resolve_assets(data, root)

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE_NEXT"
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.fps = fps
    start = round(shot["start_seconds"] * fps) + 1
    end = round(shot["end_seconds"] * fps)
    scene.frame_start, scene.frame_end = start, end
    scene.render.image_settings.file_format = "FFMPEG"
    scene.render.ffmpeg.format = "MPEG4"
    scene.render.ffmpeg.codec = "H264"
    scene.render.ffmpeg.constant_rate_factor = "HIGH"
    scene.render.filepath = str(Path(args.output).resolve())

    # All source PNGs are full-canvas, aligned transparent layers.
    # Camera looks straight down the Z axis; nearer layers have larger Z.
    plane_w, plane_h = 10.8, 19.2
    for index, (layer, _group) in enumerate(LAYER_ORDER):
        if layer not in assets:
            continue
        z = index * 0.012
        obj = make_image_plane(bpy, "KURO_" + layer, assets[layer], z,
                               plane_w, plane_h)
        if layer in ("ponytail", "hair_front", "arms", "costume"):
            obj.rotation_euler[2] = 0.0
            obj.keyframe_insert(data_path="rotation_euler", frame=start)
            obj.rotation_euler[2] = 0.012 if layer == "ponytail" else 0.003
            obj.keyframe_insert(data_path="rotation_euler", frame=(start + end)//2)
            obj.rotation_euler[2] = 0.0
            obj.keyframe_insert(data_path="rotation_euler", frame=end)

    bpy.ops.object.camera_add(location=(0, 0, 30))
    camera = bpy.context.object
    camera.name = "KURO_2D_Camera"
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = plane_h
    scene.camera = camera
    camera.data.ortho_scale = plane_h * 1.04
    camera.data.keyframe_insert(data_path="ortho_scale", frame=start)
    camera.data.ortho_scale = plane_h
    camera.data.keyframe_insert(data_path="ortho_scale", frame=end)
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Standard"
    scene.frame_set(start)
    Path(args.output).resolve().parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.render.render(animation=True)
    print("KURO_2D_RENDER=SUCCESS", args.output)

if __name__ == "__main__":
    main()
