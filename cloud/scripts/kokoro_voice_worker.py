import json, os, subprocess, tempfile, time
from pathlib import Path
import requests
import numpy as np
import soundfile as sf
from kokoro import KPipeline

APP = os.environ["APP_URL"].rstrip("/")

def auth_headers():
    request_url = os.environ.get("ACTIONS_ID_TOKEN_REQUEST_URL", "").strip()
    request_token = os.environ.get("ACTIONS_ID_TOKEN_REQUEST_TOKEN", "").strip()
    if request_url and request_token:
        response = requests.get(
            request_url,
            headers={"Authorization": f"bearer {request_token}"},
            params={"audience": "kuroyoutube-ai"},
            timeout=15,
        )
        response.raise_for_status()
        token = response.json().get("value")
        if not token:
            raise RuntimeError("GitHub OIDC did not return a runner token")
        return {"Authorization": f"Bearer {token}"}
    secret = os.environ.get("RENDER_WEBHOOK_SECRET", "").strip()
    if not secret:
        raise RuntimeError("Set GitHub OIDC permissions or RENDER_WEBHOOK_SECRET for local runs")
    return {"Authorization": f"Bearer {secret}"}

pipeline = KPipeline(lang_code="a")

def timings(text, duration):
    words = text.split()
    weights = [max(1, len(w.strip(".,!?;:\"'"))) for w in words]
    total = sum(weights) or 1
    cursor = 0.0
    out = []
    for word, weight in zip(words, weights):
        start = cursor
        cursor += duration * weight / total
        out.append({"word": word, "startMs": int(start * 1000), "endMs": max(int(start * 1000) + 1, int(cursor * 1000))})
    return out

for index in range(10):
    claim = requests.post(f"{APP}/api/kokoro/claim", headers=auth_headers(), timeout=30)
    if claim.status_code == 204:
        print("No pending Kokoro jobs.")
        break
    if not claim.ok:
        print(f"Claim rejected: HTTP {claim.status_code}; response={claim.text[:500]}")
        claim.raise_for_status()
    job = claim.json()
    scene_id, claimed_at = job["sceneId"], job["claimedAt"]
    try:
        voice = job.get("voice", "af_heart")
        speed = float(job.get("speed", 1.0))
        if not 0.85 <= speed <= 1.2:
            raise ValueError(f"Unsafe Kokoro speed value: {speed}")
        print(f"Adaptive voice: {job.get('style', 'documentary')} / {voice} / {speed:.2f}x")
        chunks = [audio for _, _, audio in pipeline(job["narration"], voice=voice, speed=speed)]
        if not chunks:
            raise RuntimeError("Kokoro returned no audio chunks")
        audio = np.concatenate(chunks)
        if audio.size < 2400:
            raise RuntimeError("Generated audio is too short")
        with tempfile.TemporaryDirectory() as td:
            wav = Path(td) / "voice.wav"
            mp3 = Path(td) / "voice.mp3"
            sf.write(wav, audio, 24000)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-codec:a", "libmp3lame", "-b:a", "160k", str(mp3)], check=True)
            probe = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", str(mp3)], capture_output=True, text=True, check=True)
            duration = float(probe.stdout.strip())
            data = mp3.read_bytes()
            if len(data) < 1024 or duration < 0.25 or duration > 600:
                raise RuntimeError("MP3 validation failed")
            upload = job["upload"]
            put = requests.put(upload["url"], headers=upload.get("headers", {}), data=data, timeout=180)
            put.raise_for_status()
        report = {"sceneId": scene_id, "claimedAt": claimed_at, "ok": True, "durationSeconds": duration, "wordTimings": timings(job["narration"], duration)}
        done = requests.post(f"{APP}/api/kokoro/complete", headers={**auth_headers(), "Content-Type":"application/json"}, json=report, timeout=30)
        done.raise_for_status()
        print(f"Completed {scene_id}: {duration:.2f}s; applied={done.json().get('applied')}")
    except Exception as exc:
        report = {"sceneId": scene_id, "claimedAt": claimed_at, "ok": False, "error": str(exc)[:1800]}
        try:
            requests.post(f"{APP}/api/kokoro/complete", headers={**auth_headers(), "Content-Type":"application/json"}, json=report, timeout=30).raise_for_status()
        except Exception as report_exc:
            print(f"Could not report failure for {scene_id}: {report_exc}")
        print(f"Voice job failed for {scene_id}: {exc}")
