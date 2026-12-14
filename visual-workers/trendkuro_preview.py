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
try: scene.render.engine="BLENDER_EEVEE_NEXT"
except Exception: scene.render.engine="BLENDER_EEVEE"
scene.render.resolution_x=540; scene.render.resolution_y=960; scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
scene.render.fps=12
scene.frame_start=1; scene.frame_end=300
scene.world.color=(0.055,0.07,0.085)
scene.view_settings.view_transform="Standard"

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

# Deliberately simple proxy seated samurai: long tied black hair and silver strands.
torso=uv("Torso",(0,1.0,1.22),(0.52,0.38,0.72),robe)
head=uv("Head",(0,0.98,2.15),(0.28,0.27,0.34),skin)
uv("Hair",(0,1.0,2.38),(0.31,0.3,0.2),hair)
pony=uv("Long tied ponytail",(0.06,1.28,2.12),(0.12,0.16,0.72),hair); pony.rotation_euler[0]=-0.22
for i in range(3):
 s=uv("Silver strand",(0.15+i*0.035,1.29,2.2-i*0.22),(0.018,0.025,0.36),silver); s.rotation_euler[0]=-0.22
legs=[]
for x in [-0.32,0.32]:
 leg=uv("Folded leg",(x,0.82,0.55),(0.42,0.3,0.18),robe); leg.rotation_euler[1]=(-0.1 if x<0 else 0.1); legs.append(leg)
leaf=uv("Fallen leaf",(0.8,-2.1,0.08),(0.12,0.045,0.018),leafmat)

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
 cam.data.dof.use_dof=True; cam.data.dof.focus_distance=6.0; cam.data.dof.aperture_fstop=5.6
 scene.timeline_markers.new(f"SHOT_{idx}",frame=fr).camera=cam
 # Slow, subtle camera drift within each 5-second beat.
 cam.keyframe_insert(data_path="location",frame=fr)
 cam.location.x += (0.12 if idx%2 else -0.10); cam.location.z += 0.05
 cam.keyframe_insert(data_path="location",frame=min(fr+60,300))
 # shot 2 pond insert, shot 3 character profile, shot 4 path, shot 5 closing wide

# Soft dawn lighting
bpy.ops.object.light_add(type="AREA",location=(-4,-3,7)); light=bpy.context.object; light.name="Warm dawn"; light.data.energy=900; light.data.shape="DISK"; light.data.size=6; aim(light,(0,0,0))
bpy.ops.object.light_add(type="AREA",location=(3,4,4)); fill=bpy.context.object; fill.name="Cool sky fill"; fill.data.energy=260; fill.data.color=(0.62,0.72,1.0); fill.data.size=5; aim(fill,(0,1,1))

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
scene.render.ffmpeg.constant_rate_factor="MEDIUM"
scene.render.ffmpeg.ffmpeg_preset="GOOD"
scene.render.filepath=os.path.join(OUT,"trendkuro_25s_animatic.mp4")
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,"trendkuro_25s_animatic.blend"))
bpy.ops.render.render(animation=True)
print("TRENDKURO_ANIMATIC_OK",scene.render.filepath)
