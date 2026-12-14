"""Run a character job and persist the resulting Blender scene in one process."""
import json
import runpy
import sys
from pathlib import Path
import bpy

def main():
    args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if len(args)!=2:
        raise SystemExit("usage: blender -b --python blender_character_job.py -- job.json output.blend")
    job_path, output_path=args
    sys.argv=["blender_character_pipeline.py","--",job_path]
    runpy.run_path(str(Path(__file__).with_name("blender_character_pipeline.py")),run_name="__main__")
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(output_path).resolve()))
    print("KURO_CHARACTER_BLEND_SAVED="+str(Path(output_path).resolve()))

if __name__=="__main__":
    main()
