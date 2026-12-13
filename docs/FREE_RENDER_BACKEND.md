# KURO Free Render Backend

## Selected backend

**GitHub Actions hosted Linux runner (CPU)** is the free cloud render backend for KURO. The repository is public, so standard GitHub-hosted runners for public repositories are the no-card/no-subscription option.

The existing `.github/workflows/render-video.yml` is the production render entry point:
- accepts `repository_dispatch: render-video` and manual `workflow_dispatch`;
- installs FFmpeg, Blender, Manim and the Node/Remotion toolchain;
- runs `npm run render:worker`;
- authenticates to the studio with GitHub OIDC (no copied render-farm password or API key);
- uploads the validated MP4 through the signed upload URL;
- reports failed or cancelled jobs back to the studio.

The existing `.github/workflows/kuro-creative-toolchain.yml` provides Blender CPU-render and Remotion/Three.js smoke tests.

## Why this replaces SheepIt

SheepIt is not connected to the current project and requires a separate account/client workflow. KURO already dispatches real render jobs to GitHub Actions, so no additional provider account, payment method, render key, or phone-on-time requirement is needed for this backend.

## Limits and safety

- This is a CPU runner, not a free GPU farm. Render speed and available capacity are not guaranteed.
- Jobs are temporary/ephemeral; this is not a permanent 24/7 worker.
- GitHub Actions quotas, queueing, maximum job duration, and platform policy apply. Public-repository runner usage is subject to GitHub's current terms and fair-use limits.
- A render is not accepted merely because the workflow ran: KURO validates MP4 metadata, audio, black frames, size and upload result.
- If the render fails or times out, the workflow reports failure; the project must remain unapproved for publishing.
- Emergency FFmpeg fallback output is marked for review and cannot auto-publish.

## Future scale-up

If free CPU capacity is insufficient, the next safe upgrade is an opt-in self-hosted Blender Flamenco worker on hardware the user controls. It is open-source orchestration, not donated compute; it must not be described as free external GPU capacity.
