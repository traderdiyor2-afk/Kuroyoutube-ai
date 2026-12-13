"""TrendKuro Blender previsualization scene.
Creates a low-cost cinematic garden + samurai silhouette for blocking/render tests.
This is intentionally a proxy character, not the final production VRM asset.
Run: blender -b -noaudio --python visual-workers/trendkuro_preview.py
"""
import bpy, math, os
from mathutils import Vector

OUT = os.environ.get("TRENDKURO_OUTPUT", "/tmp/trendkuro-preview")
os.makedirs(OUT, exist_ok=True)
bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
# Blender 4.2+ and 5.x use EEVEE_NEXT; retain a fallback for older releases.
try:
 scene.render.engine="BLENDER_EEVEE_NEXT"
except Exception:
 scene.render.engine="BLENDER_EEVEE"
scene.render.resolution_x=540; scene.render.resolution_y=960; scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
scene.render.film_transparent=False
scene.render.fps=12
scene.world.color=(0.055,0.07,0.085)
scene.view_settings.view_transform="Standard"
# Set a look only when this Blender build exposes it.
try:
 looks=scene.view_settings.bl_rna.properties["look"].enum_items.keys()
 preferred="AgX - Medium High Contrast"
 if preferred in looks: scene.view_settings.look=preferred
except Exception:
 pass

def mat(name,color,rough=0.8,metal=0):
 m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
 bs=m.node_tree.nodes.get("Principled BSDF"); bs.inputs["Base Color"].default_value=(*color,1); bs.inputs["Roughness"].default_value=rough; bs.inputs["Metallic"].default_value=metal
 return m
earth=mat("Warm dark earth",(0.105,0.12,0.105)); wood=mat("Weathered cedar",(0.19,0.105,0.06)); robe=mat("Charcoal robe",(0.025,0.032,0.04)); skin=mat("Muted skin",(0.32,0.23,0.18)); hair=mat("Black hair",(0.012,0.014,0.018)); silver=mat("Silver hair strands",(0.42,0.44,0.46)); water=mat("Still pond",(0.055,0.105,0.12),0.22,0.25); leafmat=mat("Maple muted green",(0.12,0.19,0.12))
def cube(name,loc,scale,material,bevel=0):
 bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o=bpy.context.object; o.name=name; o.dimensions=scale; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True); o.data.materials.append(material)
 if bevel: mod=o.modifiers.new("Soft edges","BEVEL"); mod.width=bevel; mod.segments=3
 return o
def uv(name,loc,scale,material):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=1,location=loc); o=bpy.context.object; o.name=name; o.scale=scale; o.data.materials.append(material); bpy.ops.object.shade_smooth(); return o
def cyl(name,loc,radius,depth,material):
 bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=radius,depth=depth,location=loc); o=bpy.context.object; o.name=name; o.data.materials.append(material); return o
# ground + pond
cube("Garden ground",(0,0,-0.25),(18,24,0.5),earth)
p=uv("Pond",(0,-2,-0.05),(4.5,2.4,0.09),water)
# veranda
cube("Engawa platform",(0,1.3,0.18),(6,2.3,0.32),wood,0.08)
for x in [-2.7,2.7]:
 cube("Veranda post",(x,2.1,1.5),(0.16,0.16,3),wood,0.025)
# trees, branches and foliage
for x,y,h in [(-5,1,4.5),(5,2,5.2),(-5,-4,3.8),(5,-4,4.2)]:
 cyl("Tree trunk",(x,y,h/2),0.18,h,wood)
 for dx,dz in [(-0.7,0.55),(0.7,0.85),(0,1.25)]:
  uv("Soft foliage",(x+dx,y,h+dz),(1.15,0.85,0.75),leafmat)
# proxy seated samurai: seated body, head, legs, tied hair ponytail
uv("Torso",(0,1.0,1.22),(0.52,0.38,0.72),robe)
uv("Head",(0,0.98,2.15),(0.28,0.27,0.34),skin)
# hair cap + back ponytail
uv("Hair",(0,1.0,2.38),(0.31,0.3,0.2),hair)
pony=uv("Long tied ponytail",(0.06,1.28,2.12),(0.12,0.16,0.72),hair); pony.rotation_euler[0]=-0.22
for i in range(3):
 strand=uv("Silver strand",(0.15+i*0.035,1.29,2.2-i*0.22),(0.018,0.025,0.36),silver); strand.rotation_euler[0]=-0.22
# legs folded silhouette
for x in [-0.32,0.32]:
 leg=uv("Folded leg",(x,0.82,0.55),(0.42,0.3,0.18),robe); leg.rotation_euler[1]=(-0.1 if x<0 else 0.1)
# symbolic floating leaf
leaf=uv("Fallen leaf",(0.8,-2.1,0.08),(0.12,0.045,0.018),leafmat)
# camera
bpy.ops.object.camera_add(location=(5,7,3.1)); cam=bpy.context.object; cam.name="Slow cinematic camera"; scene.camera=cam
def aim(obj,target): obj.rotation_euler=(Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()
aim(cam,(0,0.1,1.1)); cam.data.lens=48; cam.data.dof.use_dof=True; cam.data.dof.focus_object=bpy.data.objects.get("Torso"); cam.data.dof.aperture_fstop=5.6
# sunrise area light
bpy.ops.object.light_add(type="AREA",location=(-4,-3,7)); light=bpy.context.object; light.name="Warm dawn"; light.data.energy=900; light.data.shape="DISK"; light.data.size=6; aim(light,(0,0,0))
bpy.ops.object.light_add(type="AREA",location=(3,4,4)); fill=bpy.context.object; fill.name="Cool sky fill"; fill.data.energy=260; fill.data.color=(0.62,0.72,1.0); fill.data.size=5; aim(fill,(0,1,1))
# Render a single approval frame first; no expensive animation until look is approved.
scene.render.image_settings.file_format="PNG"; scene.render.filepath=os.path.join(OUT,"trendkuro_blocking.png")
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,"trendkuro_blocking.blend"))
bpy.ops.render.render(write_still=True)
print("TRENDKURO_PREVIEW_OK",scene.render.filepath)
