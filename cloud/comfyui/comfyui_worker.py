"""KURO ComfyUI GPU worker. Polls KURO and sends jobs to a local ComfyUI API server."""
from __future__ import annotations
import json, os, time, traceback, uuid
from pathlib import Path
import requests

BASE = os.environ.get("KURO_URL", "").rstrip("/")
SECRET = os.environ.get("COMFYUI_WORKER_SECRET", "")
COMFY = os.environ.get("COMFYUI_URL", "http://127.0.0.1:8188").rstrip("/")
WORKFLOW_PATH = Path(os.environ.get("COMFYUI_WORKFLOW", "workflow_api.json"))
PROMPT_NODE = os.environ.get("COMFYUI_PROMPT_NODE", "")
IMAGE_NODE = os.environ.get("COMFYUI_IMAGE_NODE", "")
POLL = int(os.environ.get("COMFYUI_POLL_SECONDS", "20"))
TIMEOUT = int(os.environ.get("COMFYUI_TIMEOUT_SECONDS", "1800"))
SESSION = requests.Session()
SESSION.headers["Authorization"] = f"Bearer {SECRET}"

def log(msg): print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)

def get_json(url):
    r = requests.get(url, timeout=60); r.raise_for_status(); return r.json()

def claim():
    r = SESSION.post(f"{BASE}/api/comfyui/claim", timeout=60)
    if r.status_code == 204: return None
    if r.status_code == 401: raise SystemExit("KURO rejected COMFYUI_WORKER_SECRET.")
    r.raise_for_status(); return r.json()

def report(job, error=None):
    body = {"ok": error is None, "sceneId": job["sceneId"], "claimedAt": job["claimedAt"]}
    if error: body["error"] = str(error)[:2000]
    r = SESSION.post(f"{BASE}/api/comfyui/complete", json=body, timeout=60); r.raise_for_status()
    if not r.json().get("applied"): log("KURO ignored stale/cancelled result.")

def upload(job, path):
    target = job["upload"]
    with open(path, "rb") as stream:
        r = requests.request(target["method"], target["url"], data=stream, headers=target["headers"], timeout=600)
    if not r.ok: raise RuntimeError(f"Storage upload failed: {r.status_code} {r.text[:250]}")

def make_workflow(job):
    workflow = json.loads(WORKFLOW_PATH.read_text(encoding="utf-8"))
    if not isinstance(workflow, dict) or not workflow: raise ValueError("Invalid ComfyUI API workflow JSON.")
    node = workflow.get(PROMPT_NODE)
    if not node: raise ValueError(f"Prompt node {PROMPT_NODE} not found.")
    inputs = node.get("inputs", {})
    key = next((k for k in ("text", "prompt", "positive") if k in inputs), None)
    if not key: raise ValueError("Prompt node has no text/prompt/positive input.")
    inputs[key] = job["prompt"]
    if IMAGE_NODE and job.get("imageUrl"):
        image_node = workflow.get(IMAGE_NODE)
        if not image_node: raise ValueError(f"Image node {IMAGE_NODE} not found.")
        image = requests.get(job["imageUrl"], timeout=120); image.raise_for_status()
        name = f"kuro_{uuid.uuid4().hex}.png"
        r = requests.post(f"{COMFY}/upload/image", files={"image": (name, image.content, "image/png")}, data={"overwrite": "true"}, timeout=120)
        r.raise_for_status(); remote = r.json()
        image_inputs = image_node.setdefault("inputs", {})
        image_key = next((k for k in ("image", "image_path") if k in image_inputs), None)
        if not image_key: raise ValueError("Image node has no image/image_path input.")
        image_inputs[image_key] = "/".join(x for x in (remote.get("subfolder", ""), remote["name"]) if x)
    return workflow

def wait_output(prompt_id):
    deadline = time.time() + TIMEOUT
    while time.time() < deadline:
        history = get_json(f"{COMFY}/history/{prompt_id}")
        entry = (history or {}).get(prompt_id)
        if entry:
            status = entry.get("status", {})
            if status.get("status_str") == "error" or any(m[0] == "execution_error" for m in status.get("messages", [])):
                raise RuntimeError("ComfyUI workflow execution failed.")
            for node in entry.get("outputs", {}).values():
                for kind in ("videos", "gifs"):
                    for item in node.get(kind, []):
                        if item.get("filename"): return item
                for item in node.get("images", []):
                    if item.get("filename", "").lower().endswith((".mp4", ".webm")): return item
        time.sleep(3)
    raise TimeoutError(f"ComfyUI job {prompt_id} timed out.")

def main():
    if not BASE or not SECRET: raise SystemExit("Set KURO_URL and COMFYUI_WORKER_SECRET.")
    if not WORKFLOW_PATH.is_file(): raise SystemExit(f"Workflow not found: {WORKFLOW_PATH}")
    if not PROMPT_NODE: raise SystemExit("Set COMFYUI_PROMPT_NODE from the API-format workflow.")
    log(f"ComfyUI worker online at {COMFY}")
    while True:
        try:
            job = claim()
            if not job: time.sleep(POLL); continue
            log(f"Generating scene {job['sceneId']}")
            try:
                payload = {"prompt": make_workflow(job), "client_id": str(uuid.uuid4())}
                r = requests.post(f"{COMFY}/prompt", json=payload, timeout=60); r.raise_for_status()
                item = wait_output(r.json()["prompt_id"])
                params = {"filename": item["filename"], "subfolder": item.get("subfolder", ""), "type": item.get("type", "output")}
                video = requests.get(f"{COMFY}/view", params=params, timeout=300); video.raise_for_status()
                path = Path(f"/tmp/kuro-{uuid.uuid4().hex}.mp4"); path.write_bytes(video.content)
                try: upload(job, path); report(job)
                finally: path.unlink(missing_ok=True)
                log("Clip uploaded and reported.")
            except Exception as exc:
                traceback.print_exc()
                try: report(job, f"{type(exc).__name__}: {exc}")
                except Exception: log("Could not report; lease will expire and retry.")
        except requests.RequestException as exc:
            log(f"Network error: {exc}"); time.sleep(POLL)
        except Exception as exc:
            log(f"Worker error: {exc}"); time.sleep(POLL)

if __name__ == "__main__": main()
