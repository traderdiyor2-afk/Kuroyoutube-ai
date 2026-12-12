"""KURO AI Director: explainable per-shot engine selection and layered rendering."""
import argparse, json, re
from pathlib import Path

RULES = {
 "character": re.compile(r"\b(character|hero|fight|combat|walk|run|rig|skeleton|3d model)\b", re.I),
 "diagram": re.compile(r"\b(timeline|chart|graph|statistics|steps|explain|comparison|data|numbers|diagram|text overlay)\b", re.I),
 "web3d": re.compile(r"\b(portal|particles|energy|magic|glow|hologram|spatial|orbit|shader|neon ring)\b", re.I),
 "generative": re.compile(r"\b(realistic|photoreal|crowd|city street|landscape|cinematic footage|natural motion|explosion|weather|ocean)\b", re.I),
}
ENGINES = ("blender", "threejs", "manim", "wan2gp", "comfyui")

def choose(scene, caps):
 text = " ".join(str(scene.get(k, "")) for k in ("description","narration","visualPrompt","action"))
 explicit = str(scene.get("preferredEngine","")).lower()
 if explicit in ENGINES and caps.get(explicit): return explicit, "Explicit preference; engine is reported available."
 if scene.get("needsExactText") or scene.get("isDataVisualization") or RULES["diagram"].search(text):
  for e in ("manim","threejs","blender"):
   if caps.get(e): return e, "Precise text, data or explanatory motion favors deterministic graphics."
 if scene.get("needsCharacterRig") or scene.get("needsReusableCharacter") or RULES["character"].search(text):
  if caps.get("blender"): return "blender", "Reusable rigged character and controlled choreography favor Blender."
 if scene.get("needsWebGL") or RULES["web3d"].search(text):
  if caps.get("threejs"): return "threejs", "Procedural spatial effects favor Three.js/WebGL."
 if scene.get("needsPhotorealMotion") or RULES["generative"].search(text):
  for e in ("wan2gp","comfyui"):
   if caps.get(e): return e, "Naturalistic motion favors an available generative video worker."
 for e in ENGINES:
  if caps.get(e): return e, "Fallback to the first available production engine."
 return "unavailable", "No compatible engine is reported available; paid fallback is disabled."

def plan(payload):
 caps=payload.get("capabilities",{})
 decisions=[]
 for i,s in enumerate(payload.get("scenes",[])):
  engine,reason=choose(s,caps)
  layers=[]
  if engine!="unavailable": layers.append({"role":"primary_visual","engine":engine,"reason":reason})
  for layer in s.get("auxiliaryLayers",[]):
   requested=str(layer.get("engine","")).lower()
   if requested in ENGINES and caps.get(requested):
    layers.append({"role":layer.get("role","overlay"),"engine":requested,"reason":layer.get("reason","Optional scene layer.")})
   else:
    layers.append({"role":layer.get("role","overlay"),"engine":requested or "unavailable","reason":"Optional layer unavailable; keep primary scene and mark for later."})
  decisions.append({"sceneId":str(s.get("id",f"scene-{i+1}")),"engine":engine,"reason":reason,
   "layers":layers,"startSeconds":s.get("startSeconds"),"durationSeconds":s.get("durationSeconds"),
   "status":"READY_TO_QUEUE" if engine!="unavailable" else "NEEDS_ENGINE",
   "source":"KURO_AI_DIRECTOR","fallbackPolicy":"free-only; no silent paid fallback"})
 return {"project":payload.get("project",{}),"director":"KURO_AI_DIRECTOR",
  "policy":{"paidFallback":False,"hostedWebCreditsAreNotApiCredits":True},"decisions":decisions}

def main():
 p=argparse.ArgumentParser()
 p.add_argument("--input",required=True); p.add_argument("--output")
 a=p.parse_args(); data=json.loads(Path(a.input).read_text(encoding="utf-8"))
 if not isinstance(data.get("scenes"),list) or not data["scenes"]: raise SystemExit("Input needs a non-empty scenes array.")
 rendered=json.dumps(plan(data),ensure_ascii=False,indent=2)
 if a.output: Path(a.output).write_text(rendered+"\n",encoding="utf-8")
 print(rendered)
if __name__=="__main__": main()
