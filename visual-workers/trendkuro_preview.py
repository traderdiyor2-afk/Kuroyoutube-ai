""""TrendKuro five-shot Blender animatic (free-first preview render).
Builds a 25-second vertical cinematic blocking animatic. Character remains a
procedural proxy; this is not the final hero model or final-quality animation.
Run: blender -b -noaudio --python visual-workers/trendkuro_preview.py
"""
import bpy, math, os
from mathutils import Vector

OUT = os.environ.get("TRENDKURO_OUTPUT", "/tmp/trendkuro-preview")
os.makedirs(OUT, exist_ok=True)
bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
# Fast deterministic headless rendering: Workbench avoids software-Eevee
# per-frame lighting costs on CPU-only hosted runners while preserving materials.
scene.render.engine="BLENDER_WORKBENCH"
scene.display.shading.light="STUDIO"
scene.display.shading.color_type="MATERIAL"
scene.display.shading.show_shadows=True
scene.display.shading.show_cavity=True
scene.display.shading.cavity_type="BOTH"
scene.display.shading.curvature_ridge_factor=1.25
scene.display.shading.curvature_valley_factor=1.0
scene.render.resolution_x=1080; scene.render.resolution_y=1920; scene.render.resolution_percentage=100
scene.render.image_settings.color_mode="RGBA"
scene.render.film_transparent=False
scene.render.use_motion_blur=True
scene.render.image_settings.compression=20
scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
scene.render.fps=12  # 25s blocking timeline; delivery stage converts to 30fps
scene.frame_start=1; scene.frame_end=300
scene.world.color=(0.055,0.07,0.085)
scene.world.use_nodes=True
scene.world.node_tree.nodes["Background"].inputs["Color"].default_value=(0.035,0.045,0.065,1)
scene.world.node_tree.nodes["Background"].inputs["Strength"].default_value=0.28
scene.view_settings.view_transform="AgX"
scene.view_settings.look="AgX - Medium High Contrast"

def mat(name,color,rough=0.8,metal=0):
 m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
 bs=m.node_tree.nodes.get("Principled BSDF"); bs.inputs["Base Color"].default_value=(*color,1); bs.inputs["Roughness"].default_value=rough; bs.inputs["Metallic"].default_value=metal
 return m
earth=mat("Warm dark earth",(0.105,0.12,0.105)); wood=mat("Weathered cedar",(0.19,0.105,0.06)); robe=mat("Charcoal robe",(0.025,0.032,0.04)); skin=mat("Muted skin",(0.32,0.23,0.18)); hair=mat("Black hair",(0.012,0.014,0.018)); silver=mat("Silver hair strands",(0.42,0.44,0.46)); water=mat("Still pond",(0.055,0.105,0.12),0.22,0.25); leafmat=mat("Maple muted green",(0.12,0.19,0.12))
def cube(name,loc,scale,material,bevel=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.object; o.name=name; o.dimensions=scale; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); o.data.materials.append(material)
 if bevel: mod=o.modifiers.new("Soft edges","BEVEL"); mod.width=bevel; mod.segments=3
 return o
def uv(name,loc,scale,material):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=1,location=loc); o=bpy.context.object; o.name=name; o.scale=scale; o.data.materials.append(material); bpy.ops.object.shade_smooth(); return o
def cyl(name,loc,radius,depth,material):
 bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=radius,depth=depth,location=loc); o=bpy.context.object; o.name=name; o.data.materials.append(material); return o
def aim(obj,target):
 obj.rotation_euler=(Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()
def key_loc(obj,frame,loc):
 obj.location=loc; obj.keyframe_insert(data_path="location",frame=frame)

# Environment
cube("Garden ground",(0,0,-0.25),(18,24,0.5),earth)
pond=uv("Pond",(0,-2,-0.05),(4.5,2.4,0.09),water)
cube("Engawa platform",(0,1.3,0.18),(6,2.3,0.32),wood,0.08)
for x in [-2.7,2.7]: cube("Veranda post",(x,2.1,1.5),(0.16,0.16,3),wood,0.025)
for x,y,h in [(-5,1,4.5),(5,2,5.2),(-5,-4,3.8),(5,-4,4.2)]:
 cyl("Tree trunk",(x,y,h/2),0.18,h,wood)
 for dx,dz in [(-0.7,0.55),(0.7,0.85),(0,1.25)]: uv("Soft foliage",(x+dx,y,h+dz),(1.15,0.85,0.75),leafmat)

# Standing articulated samurai proxy: recognizable silhouette, ponytail, silver strands,
# articulated limbs, a sheathed katana, and a short grounded draw/turn beat.
# This remains an animatic proxy, not a finished hero character rig.
def limb(name,loc,scale,material):
 o=uv(name,loc,scale,material)
 return o
def pose(o,frame,loc,rot=None):
 o.location=loc
 if rot is not None: o.rotation_euler=rot
 o.keyframe_insert(data_path="location",frame=frame)
 if rot is not None: o.keyframe_insert(data_path="rotation_euler",frame=frame)
torso=limb("Samurai torso",(0,1.0,1.55),(0.43,0.30,0.67),robe)
head=limb("Samurai head",(0,0.98,2.38),(0.25,0.24,0.31),skin)
# Readable anime-inspired face: eye whites, irises, brows, nose and a mouth
# placed on the forward (-Y) plane. Facial elements are separate controls.
eye_white=mat("Warm ivory eyes",(0.88,0.84,0.72),0.45)
iris=mat("Deep umber iris",(0.10,0.075,0.055),0.35)
ink=mat("Facial ink",(0.018,0.014,0.013),0.55)
eyeL=limb("Left eye white",(-0.105,0.755,2.405),(0.067,0.035,0.035),eye_white)
eyeR=limb("Right eye white",(0.105,0.755,2.405),(0.067,0.035,0.035),eye_white)
irisL=limb("Left iris",(-0.105,0.720,2.405),(0.025,0.018,0.027),iris)
irisR=limb("Right iris",(0.105,0.720,2.405),(0.025,0.018,0.027),iris)
browL=limb("Left eyebrow",(-0.105,0.735,2.475),(0.075,0.025,0.014),hair)
browR=limb("Right eyebrow",(0.105,0.735,2.475),(0.075,0.025,0.014),hair)
nose=limb("Nose bridge",(0,0.735,2.355),(0.026,0.028,0.055),skin)
mouth=limb("Mouth phoneme control",(0,0.724,2.285),(0.045,0.018,0.009),ink)
# Mouth scale keys are aligned to the five spoken caption beats; the subtle
# open/close cycle is a first phoneme proxy, to be replaced by viseme analysis.
for fr,amount in [(1,0.15),(18,1.0),(34,0.18),(61,0.15),(78,0.95),(94,0.15),(121,0.15),(139,1.0),(155,0.15),(181,0.15),(199,0.95),(215,0.15),(241,0.15),(259,1.0),(275,0.15),(300,0.15)]:
 mouth.scale.z=0.009*(0.6+amount); mouth.keyframe_insert(data_path="scale",frame=fr)
# Blinks at natural pauses; eyelid motion is represented by narrowing the eyes.
for fr in (54,116,176,236,292):
 for eye in (eyeL,eyeR):
  eye.scale.z=0.035; eye.keyframe_insert(data_path="scale",frame=fr)
  eye.scale.z=0.004; eye.keyframe_insert(data_path="scale",frame=fr+2)
  eye.scale.z=0.035; eye.keyframe_insert(data_path="scale",frame=fr+4)
haircap=limb("Black hair",(0,1.0,2.58),(0.28,0.27,0.18),hair)
pony=limb("Long tied ponytail",(0.06,1.28,2.28),(0.105,0.14,0.58),hair)
pony.rotation_euler[0]=-0.22
for i in range(4):
 strand=limb("Silver grey hair strand",(0.17+i*0.025,1.30,2.40-i*0.16),(0.014,0.02,0.30),silver)
 strand.rotation_euler[0]=-0.22
# Upper/lower arms and legs are separate objects so their poses can change.
armL=limb("Left upper arm",(-0.49,0.98,1.72),(0.16,0.18,0.43),robe)
foreL=limb("Left forearm",(-0.63,0.75,1.40),(0.13,0.14,0.38),robe)
armR=limb("Right upper arm",(0.49,0.98,1.72),(0.16,0.18,0.43),robe)
foreR=limb("Right forearm",(0.63,0.75,1.40),(0.13,0.14,0.38),robe)
legL=limb("Left trouser leg",(-0.23,1.0,0.75),(0.20,0.22,0.55),robe)
legR=limb("Right trouser leg",(0.23,1.0,0.75),(0.20,0.22,0.55),robe)
footL=limb("Left sandal",(-0.25,0.72,0.18),(0.24,0.34,0.10),wood)
footR=limb("Right sandal",(0.25,0.72,0.18),(0.24,0.34,0.10),wood)
# Katana at the waist: dark scabbard, guard, and visible steel blade.
scabbard=cube("Katana scabbard",(0.42,0.77,1.12),(0.10,0.72,0.10),wood,0.025)
guard=cyl("Katana guard",(0.42,0.39,1.12),0.105,0.035,silver); guard.rotation_euler[0]=math.pi/2
blade=cube("Katana steel blade",(0.42,0.05,1.12),(0.055,0.72,0.035),silver,0.012)
leaf=uv("Fallen leaf",(0.8,-2.1,0.08),(0.12,0.045,0.018),leafmat)
# Short walk-in, stop, turn and controlled draw gesture. Repeated keys keep the
# figure grounded while giving the five-shot edit visible character motion.
walk_parts=[torso,head,eye_white,iris,ink,eyeL,eyeR,irisL,irisR,browL,browR,nose,mouth,haircap,pony,armL,foreL,armR,foreR,legL,legR,footL,footR,scabbard,guard,blade]+[o for o in bpy.data.objects if o.name.startswith("Silver grey hair strand")]
walk_base={obj:obj.location.copy() for obj in walk_parts}
for fr,x in [(1,-1.15),(36,-0.55),(72,0.0),(120,0.0),(180,0.0),(240,0.0),(300,0.0)]:
 for obj in walk_parts:
  p=walk_base[obj].copy(); p.x += x
  obj.location=p
  obj.keyframe_insert(data_path="location",frame=fr)
for fr,angle in [(1,-0.12),(60,0.0),(120,0.0),(180,0.38),(240,0.12),(300,0.0)]:
 torso.rotation_euler[2]=angle; torso.keyframe_insert(data_path="rotation_euler",frame=fr)
 head.rotation_euler[2]=angle*0.65; head.keyframe_insert(data_path="rotation_euler",frame=fr)
# Alternating step poses on the approach.
for fr,off in [(1,0.0),(30,0.18),(60,0.0),(90,-0.16),(120,0.0),(300,0.0)]:
 pose(legL,fr,(-0.23+(-1.15 if fr==1 else -0.55 if fr==30 else 0),1.0+off,0.75),(off*0.45,0,0))
 pose(legR,fr,(0.23+(-1.15 if fr==1 else -0.55 if fr==30 else 0),1.0-off,0.75),(-off*0.45,0,0))
# Right hand moves to the hilt; left arm steadies the scabbard.
for fr,loc,rot in [
 (1,(0.49,0.98,1.72),(0,0,-0.10)),
 (120,(0.49,0.98,1.72),(0,0,-0.10)),
 (170,(0.56,0.67,1.38),(0.25,0,-0.55)),
 (205,(0.72,0.40,1.62),(0.65,0,-0.85)),
 (240,(0.62,0.62,1.42),(0.25,0,-0.45)),
 (300,(0.49,0.98,1.72),(0,0,-0.10))]:
 pose(armR,fr,loc,rot)
for fr,loc,rot in [(1,(-0.49,0.98,1.72),(0,0,0)),(170,(-0.48,0.74,1.40),(0.2,0,0.25)),(205,(-0.45,0.72,1.42),(0.2,0,0.25)),(300,(-0.49,0.98,1.72),(0,0,0))]:
 pose(armL,fr,loc,rot)
for fr,loc,rot in [(1,(0.63,0.75,1.40),(0,0,0)),(170,(0.65,0.54,1.28),(0.2,0,-0.35)),(205,(0.84,0.25,1.58),(0.65,0,-0.55)),(240,(0.72,0.50,1.38),(0.25,0,-0.25)),(300,(0.63,0.75,1.40),(0,0,0))]:
 pose(foreR,fr,loc,rot)
for fr,loc,rot in [(1,(-0.63,0.75,1.40),(0,0,0)),(170,(-0.62,0.55,1.28),(0.2,0,0.25)),(205,(-0.60,0.55,1.28),(0.2,0,0.25)),(300,(-0.63,0.75,1.40),(0,0,0))]:
 pose(foreL,fr,loc,rot)
# Blade rises briefly into frame during the draw, then settles in a safe,
# non-contact ready pose. This is a visual storytelling beat, not combat.
for fr,loc,rot in [(1,(0.42,0.05,1.12),(0,0,0)),(165,(0.42,0.05,1.12),(0,0,0)),(205,(0.72,-0.12,1.68),(0.45,0.0,-0.62)),(240,(0.62,-0.05,1.55),(0.25,0.0,-0.35)),(300,(0.42,0.05,1.12),(0,0,0))]:
 pose(blade,fr,loc,rot)
# Hair follows the turn with restrained secondary motion.
for fr,angle in [(1,0.0),(120,0.0),(180,0.10),(240,-0.04),(300,0.0)]:
 pony.rotation_euler[1]=angle; pony.keyframe_insert(data_path="rotation_euler",frame=fr)

# Five camera setups; timeline markers create intentional cuts between story beats.
shots=[
 (1,(5,7,3.1),(0,0.1,1.1),48),
 (61,(0,-5,1.0),(0,-2,0.0),58),
 (121,(1.9,3.5,2.5),(0,1.0,1.9),62),
 (181,(-3.2,4.2,2.1),(0,0.2,1.0),48),
 (241,(0,7,3.0),(0,0.0,1.0),42)
]
for idx,(fr,pos,target,lens) in enumerate(shots,1):
 bpy.ops.object.camera_add(location=pos); cam=bpy.context.object; cam.name=f"Shot {idx} Camera"; aim(cam,target); cam.data.lens=lens
 cam.data.dof.use_dof=False
 scene.timeline_markers.new(f"SHOT_{idx}",frame=fr).camera=cam
 # Slow, subtle camera drift within each 5-second beat.
 cam.keyframe_insert(data_path="location",frame=fr)
 cam.location.x += (0.12 if idx%2 else -0.10); cam.location.z += 0.05
 cam.keyframe_insert(data_path="location",frame=min(fr+60,300))
 # shot 2 pond insert, shot 3 character profile, shot 4 path, shot 5 closing wide

# Cinematic dawn lighting: warm key, cool fill, and a hair/shoulder rim.
# Eevee contact shadows and high-quality area lights improve separation.
# Soft dawn lighting
bpy.ops.object.light_add(type="AREA",location=(-4,-3,7)); light=bpy.context.object; light.name="Warm dawn"; light.data.energy=1700; light.data.shape="DISK"; light.data.size=5; aim(light,(0,0,0))
bpy.ops.object.light_add(type="AREA",location=(3,4,4)); fill=bpy.context.object; fill.name="Cool sky fill"; fill.data.energy=520; fill.data.color=(0.62,0.72,1.0); fill.data.size=5; aim(fill,(0,1,1))
bpy.ops.object.light_add(type="AREA",location=(1,3,5)); rim=bpy.context.object; rim.name="Silver hair rim"; rim.data.energy=1100; rim.data.color=(0.72,0.82,1.0); rim.data.size=3; aim(rim,(0,1,2))

# Secondary motion: quiet breathing, ponytail sway, and leaf drift across the pond.
for frame,scale in [(1,1.0),(36,1.012),(72,1.0),(108,1.012),(144,1.0),(180,1.012),(216,1.0),(252,1.012),(300,1.0)]:
 torso.scale.z=0.72*scale; torso.keyframe_insert(data_path="scale",frame=frame)
 pony.rotation_euler[1]=0.0 if frame%72==0 else 0.035; pony.keyframe_insert(data_path="rotation_euler",frame=frame)
for frame,loc in [(1,(1.0,-2.1,0.08)),(61,(0.2,-2.0,0.08)),(121,(-0.8,-2.0,0.08)),(181,(-1.4,-1.7,0.08)),(241,(-1.8,-1.4,0.08)),(300,(-2.0,-1.2,0.08))]:
 key_loc(leaf,frame,loc)

# Linear camera drift, smooth breathing.
# Blender 5.x stores animation curves in layered Actions; retain Blender's
# default keyframe interpolation here for cross-version compatibility.

# Render MP4 animatic; no voice/music is embedded until real audio assets exist.
# Use Blender's own FFmpeg encoder. Fail early if this Blender build lacks it.
# Blender 5 separates still-image and video output modes.
scene.render.image_settings.media_type="VIDEO"
file_formats = {item.identifier for item in scene.render.image_settings.bl_rna.properties["file_format"].enum_items}
if "FFMPEG" not in file_formats:
 raise RuntimeError("Blender video output mode did not expose its built-in FFmpeg encoder.")
scene.render.image_settings.file_format="FFMPEG"
scene.render.ffmpeg.format="MPEG4"
scene.render.ffmpeg.codec="H264"
scene.render.ffmpeg.constant_rate_factor="HIGH"
scene.render.ffmpeg.ffmpeg_preset="GOOD"
scene.render.filepath=os.path.join(OUT,"trendkuro_25s_animatic.mp4")
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,"trendkuro_25s_animatic.blend"))
bpy.ops.render.render(animation=True)
print("TRENDKURO_ANIMATIC_OK",scene.render.filepath)
