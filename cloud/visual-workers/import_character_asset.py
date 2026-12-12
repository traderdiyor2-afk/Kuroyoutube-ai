"""Import licensed VRM/FBX character assets into a Blender scene.

Requires Blender plus a compatible VRM add-on for .vrm files. Mixamo FBX can be imported
with Blender's built-in FBX importer. The script does not download assets or bypass licenses.
Usage:
  blender -b --python cloud/visual-workers/import_character_asset.py -- input.vrm|input.fbx output.blend
"""
import sys
from pathlib import Path

def main():
    import bpy
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if len(args) != 2:
        raise SystemExit("usage: ... -- character.vrm|character.fbx output.blend")
    source, target = map(Path, args)
    if not source.is_file():
        raise SystemExit(f"Character asset not found: {source}")
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    suffix = source.suffix.lower()
    if suffix == ".fbx":
        bpy.ops.import_scene.fbx(filepath=str(source), automatic_bone_orientation=True)
    elif suffix == ".vrm":
        # VRM import operator is provided by the separately installed VRM add-on.
        candidates = [name for name in dir(bpy.ops.import_scene) if "vrm" in name.lower()]
        if not candidates:
            raise SystemExit("VRM importer add-on is not installed/enabled. Install a compatible VRM add-on in Blender Preferences, then retry.")
        getattr(bpy.ops.import_scene, candidates[0])(filepath=str(source))
    else:
        raise SystemExit("Only .vrm and .fbx are supported.")
    imported = [obj for obj in bpy.context.scene.objects if obj.type in {"MESH", "ARMATURE"}]
    if not imported:
        raise SystemExit("Import completed but no mesh/armature was found.")
    armatures = [obj for obj in imported if obj.type == "ARMATURE"]
    if not armatures:
        print("WARNING: no armature detected; verify rigging before animation retargeting.")
    target.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(target))
    print(f"Imported {len(imported)} mesh/armature objects; saved {target}")

if __name__ == "__main__":
    main()
