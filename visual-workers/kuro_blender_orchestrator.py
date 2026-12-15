#!/usr/bin/env python3
"""KURO 2D Blender scene orchestrator.
Loads one approved portrait plate, creates a 2.5D camera move and animated sakura
petals, renders a silent image sequence, then FFmpeg adds narration/music/captions.
This is a deterministic motion-comic stage, NOT a substitute for a layered character rig.
"""
import bpy, math, random, sys, os
from mathutils import Vector

def arg_after_sep():
    return sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []

args=arg_after_sep()
if len(args)<3:
    raise SystemExit("usage: blender -b --python kuro_blender_orchestrator.py -- input.png output_dir duration_seconds")
src,outdir,duration=args[0],args[1],int(args[2])
if not os.path.isfile(src): raise SystemExit("BLOCKED: approved hero/background image missing: "+src)
os.makedirs(outdir,exist_ok=True)
bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.render.engine="BLENDER_EEVEE_NEXT"
scene.render.resolution_x=720; scene.render.resolution_y=1280; scene.render.resolution_percentage=100
scene.render.fps=24; scene.frame_start=1; scene.frame_end=duration*24
scene.render.image_settings.file_format="PNG"; scene.render.film_transparent=False
scene.world.color=(0.008,0.012,0.03)
# Orthographic 2D camera
bpy.ops.object.camera_add(location=(0,0,20))
cam=bpy.context.object; cam.name="KURO_2D_Camera"; cam.data.type="ORTHO"; cam.data.ortho_scale=12.8
scene.camera=cam
cam.keyframe_insert(data_path="location",frame=1); cam.location.x=0.10; cam.location.y=0.08; cam.keyframe_insert(data_path="location",frame=scene.frame_end)
cam.data.keyframe_insert(data_path="ortho_scale",frame=1); cam.data.ortho_scale=12.35; cam.data.keyframe_insert(data_path="ortho_scale",frame=scene.frame_end)
# Image plate on an emissive plane
img=bpy.data.images.load(src,check_existing=True)
mat=bpy.data.materials.new("KURO_Illustration_Emission"); mat.use_nodes=True
nodes=mat.node_tree.nodes; nodes.clear()
out=nodes.new("ShaderNodeOutputMaterial"); em=nodes.new("ShaderNodeEmission"); tex=nodes.new("ShaderNodeTexImage"); tex.image=img
mat.node_tree.links.new(tex.outputs["Color"],em.inputs["Color"]); mat.node_tree.links.new(em.outputs[0],out.inputs["Surface"])
bpy.ops.mesh.primitive_plane_add(size=2,location=(0,0,0))
plate=bpy.context.object; plate.name="KURO_HandDrawn_Illustration_Plate"; plate.scale=(3.6,6.4,1); plate.data.materials.append(mat)
# Sakura petal sprites as flat ellipses, animated with rotation and falling motion
random.seed(19)
petalmat=bpy.data.materials.new("Sakura_Petal"); petalmat.diffuse_color=(0.95,0.48,0.72,0.8)
for i in range(28):
    x=random.uniform(-3.7,3.7); y=random.uniform(-6.5,6.5)
    bpy.ops.mesh.primitive_circle_add(vertices=16, radius=1, fill_type="NGON", location=(x,y,0.25))
    p=bpy.context.object; p.name=f"Sakura_Petal_{i:02d}"; p.scale=(random.uniform(.035,.075),random.uniform(.018,.04),1); p.data.materials.append(petalmat)
    p.rotation_euler.z=random.uniform(0,6.28); p.keyframe_insert(data_path="location",frame=1); p.keyframe_insert(data_path="rotation_euler",frame=1)
    p.location.x += random.uniform(-1.0,1.0); p.location.y -= random.uniform(2.0,5.0); p.rotation_euler.z += random.uniform(2,7)
    p.keyframe_insert(data_path="location",frame=scene.frame_end); p.keyframe_insert(data_path="rotation_euler",frame=scene.frame_end)
# Linear movement, eased camera
for obj in [cam]+[o for o in scene.objects if o.name.startswith("Sakura_Petal_")]:
    if obj.animation_data and obj.animation_data.action:
        for fc in obj.animation_data.action.fcurves:
            for kp in fc.keyframe_points: kp.interpolation="BEZIER"
scene.render.image_settings.file_format="FFMPEG"; scene.render.ffmpeg.format="MPEG4"; scene.render.ffmpeg.codec="H264"; scene.render.ffmpeg.constant_rate_factor="MEDIUM"
scene.render.filepath=os.path.join(outdir,"kuro_blender_motion.mp4")
bpy.ops.render.render(animation=True)
print("KURO_BLENDER_RENDER=PASS")
