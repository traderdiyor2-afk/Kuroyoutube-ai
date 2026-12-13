"""Blender-side VRM character import and Mixamo FBX retarget helpers.

Requires the VRM Add-on for Blender for .vrm import. Mixamo FBX import uses Blender's
built-in FBX importer. Run inside Blender with --python; never execute arbitrary code.
"""
import json
import sys
from pathlib import Path

HUMANOID_ALIASES = {
    "hips": ("hips", "pelvis", "root"),
    "spine": ("spine", "spine1", "spine_01"),
    "chest": ("chest", "spine2", "spine_02"),
    "neck": ("neck", "neck1"),
    "head": ("head",),
    "leftUpperArm": ("leftarm", "upperarm_l", "upper_arm.l", "jbiplupperarm"),
    "leftLowerArm": ("leftforearm", "lowerarm_l", "forearm.l", "jbipllowerarm"),
    "leftHand": ("lefthand", "hand_l", "hand.l", "jbiplhand"),
    "rightUpperArm": ("rightarm", "upperarm_r", "upper_arm.r", "jbiprupperarm"),
    "rightLowerArm": ("rightforearm", "lowerarm_r", "forearm.r", "jbiprlowerarm"),
    "rightHand": ("righthand", "hand_r", "hand.r", "jbiprhand"),
    "leftUpperLeg": ("leftupleg", "thigh_l", "thigh.l", "jbiplupperleg"),
    "leftLowerLeg": ("leftleg", "calf_l", "shin.l", "jbipllowerleg"),
    "leftFoot": ("leftfoot", "foot_l", "foot.l", "jbiplfoot"),
    "rightUpperLeg": ("rightupleg", "thigh_r", "thigh.r", "jbiprupperleg"),
    "rightLowerLeg": ("rightleg", "calf_r", "shin.r", "jbiprlowerleg"),
    "rightFoot": ("rightfoot", "foot_r", "foot.r", "jbiprfoot"),
}

def _args():
    values = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(values) != 1:
        raise SystemExit("usage: blender -b --python blender_character_pipeline.py -- job.json")
    return json.loads(Path(values[0]).read_text(encoding="utf-8"))

def _safe_file(value, suffixes):
    path = Path(value).expanduser().resolve()
    if not path.is_file() or path.suffix.lower() not in suffixes:
        raise ValueError("Asset file missing or unsupported extension.")
    if path.stat().st_size > 500 * 1024 * 1024:
        raise ValueError("Asset exceeds 500 MB safety limit.")
    return path

def import_vrm(path):
    import bpy
    asset = _safe_file(path, {".vrm"})
    before = set(bpy.data.objects)
    # VRM Add-on registers this operator. Fail clearly if it is not installed.
    operator = getattr(getattr(bpy.ops, "import_scene", None), "vrm", None)
    if operator is None:
        raise RuntimeError("VRM Add-on for Blender is not installed/enabled; install the official VRM Add-on.")
    operator(filepath=str(asset))
    imported = [obj for obj in bpy.data.objects if obj not in before]
    armatures = [obj for obj in imported if obj.type == "ARMATURE"]
    if not armatures:
        raise RuntimeError("VRM import completed but no armature was found.")
    return {"armature": armatures[0].name, "objects": [obj.name for obj in imported]}

def import_mixamo_fbx(path):
    import bpy
    asset = _safe_file(path, {".fbx"})
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=str(asset), automatic_bone_orientation=True)
    imported = [obj for obj in bpy.data.objects if obj not in before]
    armatures = [obj for obj in imported if obj.type == "ARMATURE"]
    if not armatures:
        raise RuntimeError("Mixamo FBX import completed but no armature was found.")
    return {"armature": armatures[0].name, "objects": [obj.name for obj in imported]}

def _normal(name):
    return "".join(ch.lower() for ch in name if ch.isalnum())

def _bone_map(armature):
    result = {}
    names = {_normal(b.name): b.name for b in armature.data.bones}
    for humanoid, aliases in HUMANOID_ALIASES.items():
        match = next((actual for alias in aliases for actual in names.values() if _normal(actual).endswith(_normal(alias))), None)
        if match:
            result[humanoid] = match
    return result

def retarget_mixamo(source_name, target_name, bake=True):
    import bpy
    source = bpy.data.objects.get(source_name)
    target = bpy.data.objects.get(target_name)
    if not source or source.type != "ARMATURE" or not target or target.type != "ARMATURE":
        raise ValueError("Source and target must be existing armature objects.")
    source_map, target_map = _bone_map(source), _bone_map(target)
    common = sorted(set(source_map) & set(target_map))
    required = {"hips", "spine", "head", "leftUpperArm", "rightUpperArm", "leftUpperLeg", "rightUpperLeg"}
    if not required.issubset(common):
        raise RuntimeError("Humanoid rig mapping incomplete. Missing: " + ", ".join(sorted(required - set(common))))
    # Remove stale KURO constraints before applying a fresh retarget.
    for pose_bone in target.pose.bones:
        for constraint in list(pose_bone.constraints):
            if constraint.name.startswith("KURO Mixamo "):
                pose_bone.constraints.remove(constraint)
    bpy.context.view_layer.objects.active = target
    bpy.ops.object.select_all(action="DESELECT")
    target.select_set(True)
    action = source.animation_data.action if source.animation_data else None
    if not action:
        raise RuntimeError("The Mixamo armature has no active animation action.")
    start = int(action.frame_range[0])
    end = int(action.frame_range[1])
    for humanoid in common:
        constraint = target.pose.bones[target_map[humanoid]].constraints.new("COPY_ROTATION")
        constraint.name = "KURO Mixamo " + humanoid
        constraint.target = source
        constraint.subtarget = source_map[humanoid]
        constraint.owner_space = "LOCAL"
        constraint.target_space = "LOCAL"
        constraint.mix_mode = "REPLACE"
    bpy.context.scene.frame_start = start
    bpy.context.scene.frame_end = end
    if bake:
        # Bake evaluated constraint motion into a native target action so the source rig can be removed.
        bpy.ops.object.mode_set(mode="POSE")
        # Blender 5.x removed Bone.select; bake all target bones. Only mapped bones
        # carry retarget constraints; unmapped bones retain their evaluated pose.
        bpy.ops.nla.bake(frame_start=start, frame_end=end, only_selected=False,
        target.data.bones.active = target.data.bones.get(target_map["hips"])
        bpy.ops.nla.bake(frame_start=start, frame_end=end, only_selected=True,
                         visual_keying=True, clear_constraints=True,
                         clear_parents=False, use_current_action=True,
                         bake_types={"POSE"})
        bpy.ops.object.mode_set(mode="OBJECT")
        if not target.animation_data or not target.animation_data.action:
            raise RuntimeError("Retarget bake produced no animation action.")
        target.animation_data.action.name = "KURO_Retarget_" + action.name
    return {"mapped_bones": common, "count": len(common), "source": source.name,
            "target": target.name, "frame_start": start, "frame_end": end,
            "baked": bake, "action": target.animation_data.action.name if target.animation_data and target.animation_data.action else None}

def main():
    import bpy
    job = _args()
    action = job.get("action")
    if action == "import_vrm":
        result = import_vrm(job["path"])
    elif action == "import_mixamo_fbx":
        result = import_mixamo_fbx(job["path"])
    elif action == "retarget_mixamo":
        result = retarget_mixamo(job["source_armature"], job["target_armature"])
    elif action == "retarget_existing":
        target_name = job.get("target_armature")
        target = bpy.data.objects.get(target_name) if target_name else None
        if target is None or target.type != "ARMATURE":
            raise ValueError("The opened .blend must contain the named target_armature.")
        source = import_mixamo_fbx(job["fbx_path"])
        result = {"animation": source,
                  "retarget": retarget_mixamo(source["armature"], target.name, bake=job.get("bake", True))}
    else:
        raise ValueError("Unsupported character pipeline action.")
    output_blend = job.get("output_blend")
    if output_blend:
        destination = Path(output_blend).expanduser().resolve()
        destination.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(destination))
        result["saved_blend"] = str(destination)
    print("KURO_CHARACTER_RESULT=" + json.dumps(result, ensure_ascii=False))
if __name__ == "__main__":
    main()
