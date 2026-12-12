import bpy, math
from mathutils import Vector
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.render.engine='BLENDER_EEVEE_NEXT'
scene.render.resolution_x=720; scene.render.resolution_y=1280; scene.render.resolution_percentage=100
scene.render.fps=24; scene.frame_start=1; scene.frame_end=120
scene.render.image_settings.file_format='FFMPEG'; scene.render.ffmpeg.format='MPEG4'; scene.render.ffmpeg.codec='H264'; scene.render.ffmpeg.constant_rate_factor='MEDIUM'
scene.world.color=(0.008,0.015,0.04)
def mat(name,color,metal=0,emit=0):
 m=bpy.data.materials.new(name); m.diffuse_color=(*color,1); m.use_nodes=True
 bs=m.node_tree.nodes.get('Principled BSDF'); bs.inputs['Base Color'].default_value=(*color,1); bs.inputs['Metallic'].default_value=metal; bs.inputs['Emission Color'].default_value=(*color,1); bs.inputs['Emission Strength'].default_value=emit
 return m
blue=mat('Kuro electric blue',(0.015,0.18,0.8),.45,.8); black=mat('Obsidian armor',(.018,.03,.08),.8,.1); gold=mat('Portal gold',(1,.22,.025),.25,4); white=mat('Eye glow',(.25,.8,1),.1,3)
def uv(name,loc,scale,ma):
 bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=20,location=loc); o=bpy.context.object;o.name=name;o.scale=scale;o.data.materials.append(ma); bpy.ops.object.shade_smooth(); return o
# anime-inspired original chibi hero: oversized head, compact body, spiky hair, glowing eyes
body=uv('Kuro body',(0,0,1.35),(.48,.35,.72),black)
head=uv('Kuro head',(0,0,2.45),(.62,.48,.62),blue)
uv('Left eye',(-.24,-.44,2.52),(.11,.055,.075),white); uv('Right eye',(.24,-.44,2.52),(.11,.055,.075),white)
for i in range(7):
 a=(i/6)*math.pi-math.pi/2
 p=uv('Spiky hair',(math.sin(a)*.42,-.01,2.92+math.cos(a)*.15),(.16,.18,.43),black); p.rotation_euler[1]=a*.6
for x in [-.63,.63]:
 arm=uv('Arm',(x,-.02,1.55),(.19,.2,.55),blue); arm.rotation_euler[1]=x*.5
# ground platform
bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=4, depth=.15, location=(0,0,.1)); bpy.context.object.data.materials.append(black)
# portal rings
for radius,minor,ma in [(1.45,.09,gold),(1.2,.035,white)]:
 bpy.ops.mesh.primitive_torus_add(major_radius=radius,minor_radius=minor,major_segments=96,minor_segments=16,location=(0,1.1,2.25),rotation=(math.pi/2,0,0)); ring=bpy.context.object;ring.data.materials.append(ma)
 ring.rotation_euler[2]=0
 ring.keyframe_insert(data_path='rotation_euler',frame=1); ring.rotation_euler[1]=math.pi*2;ring.keyframe_insert(data_path='rotation_euler',frame=120)
# mechanical shadow creature
monster=uv('Portal beast',(1.7,.3,1.75),(.55,.45,.75),black)
for x in [1.45,1.95]: uv('Beast eye',(x,-.13,2.0),(.1,.06,.09),gold)
# camera
bpy.ops.object.camera_add(location=(0,-10,3.0)); cam=bpy.context.object; cam.data.lens=48; cam.rotation_euler=(math.radians(80),0,0); scene.camera=cam
cam.keyframe_insert(data_path='location',frame=1);cam.location=(.2,-7.2,2.8);cam.keyframe_insert(data_path='location',frame=120)
# lighting
for loc,power,size,color in [((2,-4,6),1800,5,(.08,.3,1)),((-4,-1,3),1200,4,(1,.12,.025)),((0,3,5),2200,3,(.2,.4,1))]:
 bpy.ops.object.light_add(type='AREA',location=loc); l=bpy.context.object;l.data.energy=power;l.data.shape='DISK';l.data.size=size;l.data.color=color;l.rotation_euler=(Vector((0,0,1.5))-l.location).to_track_quat('-Z','Y').to_euler()
scene.view_settings.view_transform='AgX'
scene.render.filepath='/tmp/kuro-blender.mp4'
bpy.ops.render.render(animation=True)
