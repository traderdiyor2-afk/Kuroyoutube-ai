# KURO model-sheet preparation

The approved composite model-sheet is the visual source of truth. This utility
extracts reviewable panel crops (front, side, back, three-quarter, face, ponytail,
expressions, eyes, mouth, hands, costume detail, katana) from the supplied sheet.

## Run

```bash
python -m pip install -r visual-workers/requirements-art-prep.txt
python visual-workers/prepare_kuro_model_sheet.py \
  --input /path/to/1000084083.png \
  --output artifacts/kuro-model-sheet
```

The input extension is not trusted: the image decoder verifies the actual PNG or
WebP content. The source sheet is kept unchanged.

## Important production boundary

The resulting crops are **reference panels only**, not rig-ready animation layers.
The source is a flattened character sheet on a light background. Automatic crops
cannot correctly reconstruct hidden pixels behind hair, face, sleeves, hands, or
clothing. Those occlusion regions must be redrawn/masked by an artist or a suitable
segmentation workflow, then checked against the front/side/back views. Only after
that should the layers be passed to the Blender rig/compositor.

KURO canon to preserve: long black ponytail with white/silver-grey strands; short
neat black beard and moustache; no hat/headwear; no earrings; dark samurai-inspired
clothing; premium hand-drawn 2D anime look.
