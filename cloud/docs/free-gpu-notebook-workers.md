# KURO free GPU workers — Colab and Kaggle

Google Colab and Kaggle provide free notebook compute at times, but neither is a guaranteed always-on GPU server. GPU type, availability, quotas and runtime limits can change. This worker design uses them for **finite notebook jobs** such as ComfyUI/AnimateDiff experiments, Wan/LTX inference when the model fits, frame batches and encoding.

## Google Colab

- Official FAQ: https://research.google.com/colaboratory/faq.html
- Free GPU access is subject to dynamic, unpublished quotas and availability; runtime duration can be up to 12 hours, but sessions may terminate earlier.
- Colab explicitly restricts free managed runtimes from remote-control/SSH shells, remote desktops, distributed-computing workers and bypassing the notebook UI to operate a web UI. Do not expose a public ComfyUI server or use free Colab as a permanent KURO worker endpoint.
- Use notebook cells for a user-started, bounded render job. Save checkpoints and outputs to Drive or download them before the session ends.

## Kaggle

- Official docs: https://www.kaggle.com/docs/notebooks
- GPU availability is limited and can queue; quotas and hardware depend on current account/resource policy. Kaggle docs describe finite notebook sessions and a weekly GPU quota, which can vary.
- Use notebook execution / Save & Run All for finite inference batches; persist outputs under /kaggle/working and export them as notebook outputs or datasets.
- Do not use Kaggle as a public always-on inference endpoint or attempt to evade session/quota limits.

## KURO GPU job contract

1. The main Vercel/GitHub pipeline creates a portable job manifest: job id, model, input asset references, prompt, frame count, resolution, seed, output format, checksum and expiry.
2. User opens the Colab or Kaggle notebook and starts the job. No background session is promised.
3. Notebook validates GPU presence with `nvidia-smi`, checks free disk/RAM and model license, downloads only the needed model files, then runs the bounded job.
4. The notebook checkpoints progress and writes MP4/frames plus a JSON result manifest to Drive or Kaggle output.
5. User imports the finished output into KURO. An optional callback can be added only if the notebook platform and account policy explicitly support it; no public tunnel, SSH reverse shell or persistent server is required.
6. If GPU is unavailable or the job exceeds session time, save checkpoint and retry later or use CPU-compatible Blender/Manim/Three.js.

## Model/licensing rules

- ComfyUI is the workflow runner; it is not itself a video model. AnimateDiff, Wan, LTX and other model weights/nodes have separate hardware and license requirements.
- Never bundle large checkpoints in Git. Download them in notebook runtime from their official source after checking license and access requirements.
- Keep a model manifest with source, revision, license, VRAM estimate and tested precision.
- Use only models and assets whose terms allow the intended output and distribution.

## Recommended division of labor

- Colab: short, interactive experiments and one-off GPU inference when a GPU is assigned.
- Kaggle: finite, reproducible notebook jobs and batch inference when GPU quota is available.
- GitHub Actions: deterministic CPU/standard rendering, tests, Remotion composition and FFmpeg packaging.
- Vercel: orchestration, dashboard and job manifests — never GPU inference.
