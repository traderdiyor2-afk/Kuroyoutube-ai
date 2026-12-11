# KURO GPU workers

**Free Colab Wan2GP worker:** [Open the Wan2GP GPU notebook](https://colab.research.google.com/github/traderdiyor2-afk/Kuroyoutube-ai/blob/claude/epic-cannon-4u9o4s/cloud/colab/wan2gp_worker.ipynb). The autopilot queues scene clips automatically when the channel visual source is set to Wan2GP and the worker has checked in. Copy `WAN2GP_COLAB_SECRET` from [Vercel Environment Variables](https://vercel.com/traderdiyor2-9611/kuroyoutube-ai/settings/environment-variables) into Colab Secrets as `WAN2GP_WORKER_SECRET`. The notebook already sets the KURO URL, so this is the only Colab secret you need. Free Colab GPU availability/session duration is controlled by Google; if the worker is offline or a clip exceeds its 45-minute claim window, KURO renders with the existing still image instead.

---

# KURO ComfyUI GPU worker

ComfyUI runs on a separate GPU machine. Vercel only queues jobs and receives uploaded MP4s. The worker polls KURO, so the GPU machine needs no public IP or inbound firewall rule.

Supported workflows include Wan 2.2 and LTX-Video/LTX-2 text-to-video and image-to-video, provided the matching ComfyUI models and custom nodes are installed.

Official projects:
- https://github.com/comfyanonymous/ComfyUI
- https://github.com/Wan-Video/Wan2.2
- https://github.com/Lightricks/ComfyUI-LTXVideo
- https://github.com/Comfy-Org/example_workflows

## Setup

1. Install ComfyUI and the model/custom nodes required by your workflow.
2. Export the workflow using Save (API Format).
3. Find the prompt node ID and, for I2V, a Load Image node ID in the exported JSON.
4. Add COMFYUI_WORKER_SECRET to Vercel (unique random value, 32+ characters) and redeploy.
5. Install Python 3.10+ and run python -m pip install requests.
6. Start the worker:

    export KURO_URL=https://kuroyoutube-ai.vercel.app
    export COMFYUI_WORKER_SECRET='same-secret-as-vercel'
    export COMFYUI_URL=http://127.0.0.1:8188
    export COMFYUI_WORKFLOW=/absolute/path/workflow_api.json
    export COMFYUI_PROMPT_NODE=6
    export COMFYUI_IMAGE_NODE=12  # optional, I2V
    python cloud/comfyui/comfyui_worker.py

Node IDs above are examples; use IDs from your own API-format workflow. KURO does not download model weights automatically. GPU memory, model licenses, storage and custom-node requirements depend on the chosen workflow.

## Safety

- Only jobs explicitly assigned to COMFYUI are claimed.
- Claims expire after 45 minutes if a worker disappears.
- Uploads use short-lived signed storage URLs.
- Failed jobs are reported to KURO.
- The worker does not publish to YouTube; autoPublish remains off.
- Keep ComfyUI bound to localhost or a trusted private network; do not expose its API publicly.

## Queue a scene

The authenticated queue endpoint lets an operator or trusted automation assign a scene to ComfyUI. Send a POST request to /api/comfyui/queue with the same bearer secret and JSON body containing sceneId (and optional prompt):

    curl -X POST "$KURO_URL/api/comfyui/queue" \
      -H "Authorization: Bearer $COMFYUI_WORKER_SECRET" \
      -H "Content-Type: application/json" \
      -d '{"sceneId":"SCENE_ID"}'

This endpoint is intentionally separate from autopilot selection: it will not silently divert all production scenes to a GPU worker before the operator configures and validates a workflow.
