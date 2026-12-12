"""Build an explainable scene plan from a project manifest and live local probes."""
import argparse, importlib.util, json, os, shutil, subprocess
from pathlib import Path

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]

def probe():
 router=HERE/"engine_router.py"
 result=subprocess.run(["python3",str(router),"--probe"],capture_output=True,text=True,check=True)
 base=json.loads(result.stdout)
 three=shutil.which("node") is not None and (ROOT/"node_modules/three/package.json").is_file()
 comfy_url=os.getenv("COMFYUI_URL","").rstrip("/")
 comfy=False
 if comfy_url:
  import urllib.request
  try:
   with urllib.request.urlopen(comfy_url+"/system_stats",timeout=3) as r: comfy=200<=r.status<300
  except Exception: comfy=False
 wan_url=os.getenv("WAN2GP_URL","").rstrip("/")
 wan=False
 if wan_url:
  import urllib.request
  try:
   with urllib.request.urlopen(wan_url+"/health",timeout=3) as r: wan=200<=r.status<300
  except Exception: wan=False
 return {"blender":base.get("blender",False),"manim":base.get("manim",False),
  "threejs":three,"wan2gp":wan,"comfyui":comfy,"remotion":base.get("remotion",False),
  "ffmpeg":base.get("ffmpeg",False)}

def main():
 p=argparse.ArgumentParser()
 p.add_argument("--project",required=True); p.add_argument("--output",default="scene-plan.json")
 a=p.parse_args()
 project_path=Path(a.project).resolve()
 payload=json.loads(project_path.read_text(encoding="utf-8"))
 caps=probe()
 payload["capabilities"]=caps
 module_path=HERE/"scene_director.py"
 spec=importlib.util.spec_from_file_location("kuro_scene_director",module_path)
 module=importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
 plan=module.plan(payload)
 plan["runtimeProbe"]=caps
 plan["projectManifest"]=str(project_path)
 out=Path(a.output).resolve(); out.parent.mkdir(parents=True,exist_ok=True)
 out.write_text(json.dumps(plan,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
 print(json.dumps({"output":str(out),"runtimeProbe":caps,"decisions":plan["decisions"]},ensure_ascii=False,indent=2))
if __name__=="__main__": main()
