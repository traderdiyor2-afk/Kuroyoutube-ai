"""Character-aware Blender shot worker for KURO's reusable VRM/Mixamo asset pipeline.

The input .blend must already contain a licensed imported character and, when needed,
retargeted/baked actions. This worker builds a simple reusable environment, applies a named
action when available, and renders a finite MP4. It does not fake an absent character.
Usage:
 blender -b --python cloud/visual-workers/blender_character_worker.py -- shot.json output.mp4
"""
import json, math, subprocess, sys, tempfile
from pathlib import Path

def cli():
 args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
 if len(args)!=2: raise SystemExit("usage: ... -- shot.json output.mp4")
 return Path(args[0]),Path(args[1])

def main():
 import bpy
 spec_path,out=cli()
 spec=json.loads(spec_path.read_text(encoding="utf-8"))
 asset=Path(spec["characterBlend"]).resolve()
 if not asset.is_file(): raise SystemExit(f"Character .blend asset missing: {asset}")
 bpy.ops.wm.open_mainfile(filepath=str(asset))
 scene=bpy.context.scene
 armatures=[o for o in scene.objects if o.type=="ARMATURE"]
 meshes=[o for o in scene.objects if o.type=="MESH"]
 if not armatures or not meshes: raise SystemExit("Character asset must contain at least one armature and mesh.")
 arm=armatures[0]
 action_name=spec.get("actionName")
 actions=[a for a in bpy.data.actions]
 if action_name:
  action=bpy.data.actions.get(action_name)
  if action is None: raise SystemExit(f"Requested retargeted action not found: {action_name}")
  if arm.animation_data is None: arm.animation_data_create()
  arm.animation_data.action=action
 elif not (arm.animation_data and arm.animation_data.action):
  print("WARNING: no action assigned; rendering a held character pose.")
 # Keep character source geometry and armature; add a simple, deterministic stair environment.
 bpy.ops.object.select_all(action="DESELECT")
 steps=int(spec.get("environment",{}).get("stairCount",18))
 stair_mat=bpy.data.materials.new("KURO wet stone"); stair_mat.diffuse_color=(0.12,0.17,0.23,1)
 for i in range(steps):
  bpy.ops.mesh.primitive_cube_add(size=1, location=(0,(i-steps/2)*0.82,-0.4+i*0.19))
  step=bpy.context.object; step.name=f"Mountain stair {i+1}"
  step.scale=(4.8,0.42,0.18); step.data.materials.append(stair_mat)
  bevel=step.modifiers.new("Soft stone edges","BEVEL"); bevel.width=0.07; bevel.segments=2
 # Scene camera and lights
 for obj in list(scene.objects):
  if obj.type in {"CAMERA","LIGHT"}: bpy.data.objects.remove(obj,do_unlink=True)
 camera_cfg=spec.get("camera",{})
 bpy.ops.object.camera_add(location=camera_cfg.get("location",[7,-13,7]))
 cam=bpy.context.object; cam.name="KURO shot camera"
 target=camera_cfg.get("target",[0,0,1.2])
 direction=(target[0]-cam.location.x,target[1]-cam.location.y,target[2]-cam.location.z)
 from mathutils import Vector
 cam.rotation_euler=Vector(direction).to_track_quat("-Z","Y").to_euler()
 cam.data.lens=float(camera_cfg.get("lens",48)); scene.camera=cam
 for name,loc,power,color in [("Key",(4,-7,9),1800,(0.65,0.78,1.0)),("Rim",(-5,3,6),2300,(0.22,0.48,1.0))]:
  bpy.ops.object.light_add(type="AREA",location=loc)
  light=bpy.context.object; light.name=name; light.data.energy=power; light.data.color=color; light.data.shape="DISK"; light.data.size=6
  light.rotation_euler=(Vector((0,0,1))-light.location).to_track_quat("-Z","Y").to_euler()
 try:
  scene.render.engine="BLENDER_EEVEE_NEXT"
 except TypeError:
  scene.render.engine="BLENDER_EEVEE"
 scene.render.resolution_x=int(spec.get("width",1080)); scene.render.resolution_y=int(spec.get("height",1920))
 scene.render.resolution_percentage=int(spec.get("renderPercentage",60))
 scene.render.fps=int(spec.get("fps",24))
 start=int(spec.get("frameStart",1)); end=int(spec.get("frameEnd",120))
 if end<=start: raise SystemExit("frameEnd must be greater than frameStart.")
 scene.frame_start=start; scene.frame_end=end
 scene.render.image_settings.file_format="PNG"; scene.render.image_settings.color_mode="RGB"
 scene.view_settings.view_transform="AgX"
 out=out.resolve(); out.parent.mkdir(parents=True,exist_ok=True)
 with tempfile.TemporaryDirectory(prefix="kuro-character-") as tmp:
  scene.render.filepath=str(Path(tmp)/"frame_")
  bpy.ops.render.render(animation=True)
  subprocess.run(["ffmpeg","-y","-framerate",str(scene.render.fps),"-i",str(Path(tmp)/"frame_%04d.png"),"-c:v","libx264","-pix_fmt","yuv420p","-movflags","+faststart",str(out)],check=True)
 if not out.is_file() or out.stat().st_size<1000: raise RuntimeError("Character render did not produce a valid MP4.")
 print(json.dumps({"output":str(out),"frames":end-start+1,"characterArmatures":len(armatures),"meshes":len(meshes),"action":action_name or "existing/default pose"}))
if __name__=="__main__": main()
