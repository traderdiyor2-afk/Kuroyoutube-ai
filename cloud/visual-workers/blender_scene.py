"""CPU-capable Blender scene worker for topic-specific procedural 3D shots.

Run: blender -b --python blender_scene.py -- spec.json output.mp4
The spec must describe actual scene objects/actions; empty/generic scenes are rejected.
"""
import json
import math
import os
import sys
import subprocess
import tempfile
from pathlib import Path

def args_after_separator():
    values = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(values) != 2:
        raise SystemExit("usage: blender -b --python blender_scene.py -- spec.json output.mp4")
    return values

def hex_rgba(value):
    raw = value.lstrip("#")
    if len(raw) != 6:
        raise ValueError(f"Invalid hex color: {value}")
    rgb = tuple(int(raw[i:i+2], 16) / 255 for i in (0, 2, 4))
    return (*rgb, 1.0)

def material(name, color, metallic=0.0, roughness=0.45):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = hex_rgba(color)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_rgba(color)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    return mat

def main():
    global bpy
    import bpy
    spec_path, output_path = args_after_separator()
    spec = json.loads(Path(spec_path).read_text(encoding="utf-8"))
    objects = spec.get("objects", [])
    if not objects:
        raise ValueError("A scene needs at least one topic-specific object; generic filler is forbidden.")
    if len(objects) > 40:
        raise ValueError("Scene object limit is 40.")
    scene = bpy.context.scene
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    requested_engine = str(spec.get("renderEngine", "BLENDER_EEVEE")).upper()
    # Blender's render-engine enum can be context-dependent; trust assignment, not RNA's
    # cached enum list. Try the requested engine, then known engines supported by this build.
    render_engine = None
    for candidate in dict.fromkeys((requested_engine, "BLENDER_EEVEE", "BLENDER_WORKBENCH", "CYCLES")):
        try:
            scene.render.engine = candidate
            render_engine = candidate
            break
        except TypeError:
            continue
    if render_engine is None:
        raise RuntimeError("This Blender build exposes no supported render engine.")

    if render_engine == "BLENDER_WORKBENCH":
        scene.display.shading.light = "STUDIO"
        scene.display.shading.color_type = "MATERIAL"
        scene.display.shading.show_shadows = True
        scene.display.shading.show_cavity = True
    scene.render.resolution_x = int(spec.get("width", 1080))
    scene.render.resolution_y = int(spec.get("height", 1920))
    scene.render.resolution_percentage = max(10, min(100, int(spec.get("renderPercentage", 100))))
    scene.render.fps = int(spec.get("fps", 30))
    frames = max(48, min(int(spec.get("frames", 180)), 900))
    scene.frame_end = frames
    # Keep preview/CI renders bounded on CPU-only hosted runners.
    if hasattr(scene, "eevee") and hasattr(scene.eevee, "taa_render_samples"):
        scene.eevee.taa_render_samples = max(1, min(16, int(spec.get("renderSamples", 8))))
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGB"
    scene.render.film_transparent = False
    scene.world.color = (0.82, 0.79, 0.72)
    scene.view_settings.view_transform = "AgX"

    bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -1.2))
    floor = bpy.context.object
    floor.name = "Environment floor"
    floor.data.materials.append(material("Environment", spec.get("environmentColor", "#E8E0D0"), 0.25, 0.72))

    for index, item in enumerate(objects):
        kind = item.get("shape", "cube")
        location = item.get("location", [0, index * 1.4, 0])
        scale = item.get("scale", [1, 1, 1])
        if kind == "sphere":
            bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, location=location)
        elif kind == "cylinder":
            bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=1, depth=2, location=location)
        elif kind == "torus":
            bpy.ops.mesh.primitive_torus_add(major_segments=32, minor_segments=8, location=location)
        else:
            bpy.ops.mesh.primitive_cube_add(size=2, location=location)
        obj = bpy.context.object
        obj.name = str(item.get("name", f"Subject {index + 1}"))[:80]
        obj.scale = scale
        obj.rotation_euler = item.get("rotation", [0, 0, 0])
        obj.data.materials.append(material(obj.name + " material", item.get("color", "#B99A58"), 0.35, 0.28))
        bevel = obj.modifiers.new("Edge highlights", "BEVEL")
        bevel.width = 0.08
        bevel.segments = 2
        obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
        motion = item.get("motion", {})
        start = motion.get("from", location)
        end = motion.get("to", [location[0], location[1], location[2] + 0.8])
        for frame, pos in ((1, start), (frames, end)):
            obj.location = pos
            obj.keyframe_insert(data_path="location", frame=frame)
        if motion.get("rotate", True):
            obj.rotation_euler[2] = 0
            obj.keyframe_insert(data_path="rotation_euler", frame=1)
            obj.rotation_euler[2] = math.radians(float(motion.get("rotationDegrees", 120)))
            obj.keyframe_insert(data_path="rotation_euler", frame=frames)

    for name, loc, power, size, color in [
        ("Key", (5, -7, 8), 1500, 6, (1.0, 0.91, 0.76)),
        ("Rim", (-6, 3, 5), 1100, 5, (0.78, 0.72, 0.58)),
        ("Fill", (2, 5, 3), 650, 7, (0.62, 0.38, 0.28)),
    ]:
        bpy.ops.object.light_add(type="AREA", location=loc)
        light = bpy.context.object
        light.name = name
        light.data.energy = power
        light.data.shape = "DISK"
        light.data.size = size
        light.data.color = color
        light.rotation_euler = (math.radians(25), 0, math.radians(25))

    camera_spec = spec.get("camera", {})
    bpy.ops.object.camera_add(location=camera_spec.get("location", [7, -11, 6]))
    camera = bpy.context.object
    camera.rotation_euler = tuple(math.radians(v) for v in camera_spec.get("rotationDegrees", [62, 0, 32]))
    camera.data.lens = float(camera_spec.get("lens", 48))
    scene.camera = camera
    camera.keyframe_insert(data_path="location", frame=1)
    camera.location.x -= float(camera_spec.get("dolly", 1.8))
    camera.keyframe_insert(data_path="location", frame=frames)
    scene.frame_set(1)
    output = Path(output_path).resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="kuro-blender-") as frame_dir:
        scene.render.filepath = str(Path(frame_dir) / "frame_")
        bpy.ops.render.render(animation=True)
        command = ["ffmpeg", "-y", "-framerate", str(scene.render.fps), "-i", str(Path(frame_dir) / "frame_%04d.png"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output)]
        subprocess.run(command, check=True, capture_output=True, text=True)
    if not output.is_file() or output.stat().st_size < 1000:
        raise RuntimeError("FFmpeg did not produce a valid Blender MP4.")

if __name__ == "__main__":
    import bpy
    main()
