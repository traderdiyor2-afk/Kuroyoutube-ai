"""Headless Blender regression test for Mixamo-to-VRM humanoid retargeting."""
import importlib.util
import sys
from pathlib import Path

SCRIPT = Path(__file__).with_name("blender_character_pipeline.py")
spec = importlib.util.spec_from_file_location("kuro_character_pipeline", SCRIPT)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

import bpy

# Build two minimal humanoid rigs with canonical Mixamo and VRM-like bone names.
def make_rig(name, names):
    data = bpy.data.armatures.new(name + "Data")
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    previous = None
    for bone_name in names:
        bone = data.edit_bones.new(bone_name)
        bone.head = (0, 0, len(data.edit_bones) * 0.2)
        bone.tail = (0, 0, len(data.edit_bones) * 0.2 + 0.15)
        if previous:
            bone.parent = previous
        previous = bone
    bpy.ops.object.mode_set(mode="OBJECT")
    obj.select_set(False)
    return obj

mixamo_names = [
    "mixamorig:Hips", "mixamorig:Spine", "mixamorig:Spine2", "mixamorig:Neck",
    "mixamorig:Head", "mixamorig:LeftArm", "mixamorig:LeftForeArm", "mixamorig:LeftHand",
    "mixamorig:RightArm", "mixamorig:RightForeArm", "mixamorig:RightHand",
    "mixamorig:LeftUpLeg", "mixamorig:LeftLeg", "mixamorig:LeftFoot",
    "mixamorig:RightUpLeg", "mixamorig:RightLeg", "mixamorig:RightFoot",
]
vrm_names = [
    "J_Bip_C_Hips", "J_Bip_C_Spine", "J_Bip_C_Chest", "J_Bip_C_Neck",
    "J_Bip_C_Head", "J_Bip_L_UpperArm", "J_Bip_L_LowerArm", "J_Bip_L_Hand",
    "J_Bip_R_UpperArm", "J_Bip_R_LowerArm", "J_Bip_R_Hand",
    "J_Bip_L_UpperLeg", "J_Bip_L_LowerLeg", "J_Bip_L_Foot",
    "J_Bip_R_UpperLeg", "J_Bip_R_LowerLeg", "J_Bip_R_Foot",
]
source = make_rig("MixamoFixture", mixamo_names)
target = make_rig("KuroVRMFixture", vrm_names)
source.animation_data_create()
action = bpy.data.actions.new("MixamoFixtureWalk")
source.animation_data.action = action
for frame, angle in ((1, 0.0), (12, 0.35), (24, 0.0)):
    bpy.context.scene.frame_set(frame)
    pb = source.pose.bones["mixamorig:LeftArm"]
    pb.rotation_mode = "XYZ"
    pb.rotation_euler.x = angle
    pb.keyframe_insert(data_path="rotation_euler", frame=frame, group=pb.name)
result = module.retarget_mixamo(source.name, target.name, bake=True)
assert result["count"] >= 7, result
assert result["baked"] is True, result
assert target.animation_data and target.animation_data.action, "No baked target action"
assert not any(c.name.startswith("KURO Mixamo ") for b in target.pose.bones for c in b.constraints), "Constraints were not baked/cleared"
print("KURO_RETARGET_TEST=PASS " + str(result))
