"""Minimal MCP stdio server for safe KURO Blender operations.

Implements MCP initialize/tools/list/tools/call over newline-delimited JSON-RPC.
The server exposes only fixed operations; it never accepts arbitrary shell commands.
Set KURO_BLENDER_BIN to the Blender executable path.
"""
import json
import os
import subprocess
import sys
import tempfile
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BLENDER = os.environ.get("KURO_BLENDER_BIN", "blender")
PROTOCOL = "2024-11-05"
TOOLS = [
    {"name":"blender_health","description":"Check Blender executable and version.",
     "inputSchema":{"type":"object","properties":{},"additionalProperties":False}},
    {"name":"create_scene_from_recipe","description":"Render a topic-specific allow-listed procedural Blender scene from a JSON recipe.",
     "inputSchema":{"type":"object","properties":{"recipe":{"type":"object"},"output":{"type":"string"}},"required":["recipe","output"],"additionalProperties":False}},
    {"name":"import_vrm","description":"Import a local VRM character asset using the installed VRM Add-on.",
     "inputSchema":{"type":"object","properties":{"vrm_path":{"type":"string"},"output_blend":{"type":"string"}},"required":["vrm_path","output_blend"],"additionalProperties":False}},
    {"name":"retarget_mixamo_fbx","description":"Import a local Mixamo FBX and retarget it onto a local VRM character in a .blend file.",
     "inputSchema":{"type":"object","properties":{"blend_path":{"type":"string"},"vrm_path":{"type":"string"},"fbx_path":{"type":"string"},"output_blend":{"type":"string"}},"required":["blend_path","vrm_path","fbx_path","output_blend"],"additionalProperties":False}},
]

def _inside_workspace(value):
    path = Path(value).expanduser().resolve()
    roots = [Path(os.environ.get("KURO_ASSET_ROOT", tempfile.gettempdir())).resolve()]
    if not any(path == root or root in path.parents for root in roots):
        raise ValueError("Path must be inside KURO_ASSET_ROOT or the system temp directory.")
    return path

def _run(args, timeout=900):
    proc = subprocess.run([BLENDER, *args], capture_output=True, text=True, timeout=timeout, check=False)
    if proc.returncode:
        raise RuntimeError((proc.stderr or proc.stdout)[-5000:] or f"Blender exited {proc.returncode}")
    return proc.stdout[-5000:]

def call_tool(name, args):
    if name == "blender_health":
        proc = subprocess.run([BLENDER, "--version"], capture_output=True, text=True, timeout=20)
        if proc.returncode:
            raise RuntimeError(proc.stderr[-2000:])
        return {"available":True,"version":proc.stdout.splitlines()[0]}
    if name == "create_scene_from_recipe":
        output = _inside_workspace(args["output"])
        recipe = args["recipe"]
        if not isinstance(recipe.get("objects"), list) or not recipe["objects"] or len(recipe["objects"]) > 40:
            raise ValueError("Recipe must contain 1-40 topic-specific objects.")
        if any(o.get("shape") not in {"cube","sphere","cylinder","torus"} for o in recipe["objects"]):
            raise ValueError("Unsupported primitive in recipe.")
        output.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix="kuro-mcp-") as tmp:
            spec = Path(tmp) / "scene.json"
            spec.write_text(json.dumps(recipe), encoding="utf-8")
            log = _run(["-b","--python",str(ROOT/"blender_scene.py"),"--",str(spec),str(output)])
        if not output.is_file() or output.stat().st_size < 1000:
            raise RuntimeError("Blender did not produce a valid render.")
        return {"output":str(output),"bytes":output.stat().st_size,"log":log}
    if name in {"import_vrm","retarget_mixamo_fbx"}:
        output = _inside_workspace(args["output_blend"])
        output.parent.mkdir(parents=True, exist_ok=True)
        job = dict(args)
        if name == "import_vrm":
            job = {"action":"import_vrm","path":str(_inside_workspace(args["vrm_path"]))}
            script = ROOT / "blender_character_pipeline.py"
            command = ["-b","--python",str(script),"--"]
            with tempfile.TemporaryDirectory(prefix="kuro-mcp-") as tmp:
                jobfile = Path(tmp)/"job.json"; jobfile.write_text(json.dumps(job),encoding="utf-8")
                _run(command+[str(jobfile)])
                # Character import is repeated in a clean Blender invocation and saved as .blend.
                save_script = Path(tmp)/"save.py"
                save_script.write_text("import bpy,sys; p=sys.argv[sys.argv.index('--')+1]; bpy.ops.wm.save_as_mainfile(filepath=p)",encoding="utf-8")
                _run(["-b","--python",str(script),"--",str(jobfile)])
                _run(["-b","--python",str(save_script),"--",str(output)])
        else:
            blend = _inside_workspace(args["blend_path"])
            vrm = _inside_workspace(args["vrm_path"])
            fbx = _inside_workspace(args["fbx_path"])
            job = {"action":"import_and_retarget","vrm_path":str(vrm),"fbx_path":str(fbx)}
            with tempfile.TemporaryDirectory(prefix="kuro-mcp-") as tmp:
                jobfile=Path(tmp)/"job.json"; jobfile.write_text(json.dumps(job),encoding="utf-8")
                save_script=Path(tmp)/"run_save.py"
                save_script.write_text("import bpy,runpy,sys; runpy.run_path(sys.argv[sys.argv.index('--')+1],run_name='__main__'); bpy.ops.wm.save_as_mainfile(filepath=sys.argv[sys.argv.index('--')+2])",encoding="utf-8")
                _run(["-b",str(blend),"-P",str(save_script),"--",str(ROOT/"blender_character_pipeline.py"),str(output)])
        return {"output_blend":str(output)}
    raise ValueError("Unknown or disallowed Blender MCP tool.")

def respond(message):
    method = message.get("method")
    ident = message.get("id")
    params = message.get("params") or {}
    if method == "initialize":
        return {"jsonrpc":"2.0","id":ident,"result":{"protocolVersion":PROTOCOL,"capabilities":{"tools":{}},"serverInfo":{"name":"kuro-blender-mcp","version":"1.0.0"}}}
    if method == "notifications/initialized":
        return None
    if method == "ping":
        return {"jsonrpc":"2.0","id":ident,"result":{}}
    if method == "tools/list":
        return {"jsonrpc":"2.0","id":ident,"result":{"tools":TOOLS}}
    if method == "tools/call":
        name = params.get("name")
        try:
            result = call_tool(name, params.get("arguments") or {})
            return {"jsonrpc":"2.0","id":ident,"result":{"content":[{"type":"text","text":json.dumps(result,ensure_ascii=False)}],"isError":False}}
        except Exception as exc:
            return {"jsonrpc":"2.0","id":ident,"result":{"content":[{"type":"text","text":str(exc)}],"isError":True}}
    if ident is not None:
        return {"jsonrpc":"2.0","id":ident,"error":{"code":-32601,"message":"Method not found"}}
    return None

def main():
    for line in sys.stdin:
        try:
            msg=json.loads(line)
            out=respond(msg)
            if out is not None:
                sys.stdout.write(json.dumps(out,ensure_ascii=False)+"\n")
                sys.stdout.flush()
        except Exception as exc:
            sys.stdout.write(json.dumps({"jsonrpc":"2.0","id":None,"error":{"code":-32700,"message":str(exc)}})+"\n")
            sys.stdout.flush()

if __name__ == "__main__":
    main()
