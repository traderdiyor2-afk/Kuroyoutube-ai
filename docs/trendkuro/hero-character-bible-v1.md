# TrendKuro Hero Character Bible — v1.0

Status: approved core character direction; production model and animation asset are still in development.
Purpose: establish a repeatable anime character design before building the production model, rig, animation library, or full episodes.

## 1. Non-negotiable identity

- The hero is a samurai-inspired, contemplative wanderer for cinematic Stoic storytelling.
- Approved age appearance: approximately 25–27; mature young adult, never elderly.
- Approved facial hair: neat, short-to-medium black beard and moustache, clearly visible but not heavy or aged-looking. Beard shape and density must stay consistent across views and animation.
- No hat, helmet, headband, or head-covering silhouette.
- No earrings or ear jewelry on either ear; ears remain natural and unadorned. This is a fixed character-design constraint.
- Long black hair tied back in a ponytail; visible white and silver-grey strands are part of the signature design, not random highlights.
- Dark, understated clothing. Avoid ornate fantasy armor, excessive accessories, glowing effects, or a generic game-character look.
- The character communicates discipline, restraint, patience, resolve, and empathy. He is not presented as an aggressive fighter.
- The katana is a restrained cultural/storytelling prop. No gore, combat spectacle, or weapon-led branding.
- The character must remain recognizable in close-up, medium, full-body, front, side, back, and three-quarter views.

## 2. Visual direction

Target: premium hand-drawn 2D anime film language. KURO must read as a beautifully illustrated anime movie hero, not a basic cartoon, cheap 2D puppet, generic AI variation, or 3D game character. Require carefully controlled expressive linework, natural facial anatomy, detailed but restrained beard/hair shapes, multi-level cel shading with subtle painterly shading, detailed painted backgrounds, cinematic lighting, atmospheric depth, and consistent character proportions in every shot.

Visual quality is a hard acceptance gate: inspect actual full-resolution rendered frames. Reject primitive geometric 3D bodies, low-poly or Workbench proxy appearance, flat vector-cartoon styling, plastic-looking skin, disconnected facial features, mechanically moving puppet-like deformation, inconsistent face/hair/beard, and backgrounds visibly below the character-art quality. Smoothness alone is not quality; use deliberate key poses, clean in-betweens, anticipation, follow-through, expressive acting, and natural hair/cloth motion. Use frame-by-frame animation selectively for close-up acting and important gestures where a simple rig looks mechanical.

Avoid:
- toy-like or spherical 3D anatomy;
- disconnected facial features or floating hair pieces;
- generic low-poly / Workbench appearance;
- photorealistic skin, plastic materials, or game-cinematic over-detail;
- chibi proportions, exaggerated shonen power effects, or random costume ornament.

Production approach:
- Design and approve the character as a 2D anime model sheet first.
- Build the production asset in separable, reusable layers/parts with a consistent line-art and color system.
- Select the final implementation after a technical proof: 2D cut-out/mesh rig for repeatable dialogue and acting, with 3D camera/depth only where it improves the shot. Do not force the existing proxy Blender scene to become the final art style.
- Blender may remain a layout, camera, depth, or optional 3D support tool; it is not automatically the hero-rendering solution.

## 3. Shape language and proportions — proposed starting point

These are art-direction targets to validate on the model sheet, not immutable canon:
- Mature young-adult silhouette (approximately 25–27); lean, athletic, balanced proportions.
- Facial hair: tidy black beard with a defined but natural outline; no grey beard or exaggerated length. Silver/white accents belong primarily to the hair, not to an aged appearance.
- Narrow waist, naturally broad shoulders, long but believable limbs.
- Face: calm, focused eyes; defined but not exaggerated jaw; readable brows; subtle nose and mouth. No earrings or other ear accessories.
- Hair silhouette: long tied-back ponytail with a few controlled loose locks; black base with clearly placed silver/white-grey strands.
- Clothing silhouette: layered dark kimono-inspired travel clothing, practical and quiet; fabric folds should support movement rather than obscure the body.
- Palette: charcoal/near-black, muted indigo, cool grey, restrained off-white accents, natural skin tones. Accent colors only when story-relevant.

## 4. Model-sheet deliverables (gate A)

The design is not approved until all of these exist and agree:
1. Front full-body neutral pose.
2. Side full-body neutral pose.
3. Back full-body neutral pose.
4. Three-quarter full-body pose.
5. Head turn sheet: front, 3/4, profile.
6. Expression sheet: neutral, thoughtful, determined, concerned, gentle, restrained sadness.
7. Mouth/viseme sheet suitable for English narration.
8. Hair construction sheet showing ponytail tie, hair masses, loose locks, and individual silver/white-grey accents.
9. Costume callouts and color palette with exact color values.
10. Scale/proportion guide and clean silhouette test.

All views must depict the same character: no changing hair length, face proportions, costume construction, or accessory placement between views.

## 5. Production asset requirements (gate B)

- Clean, named layers/parts; consistent pivots and origin points.
- Separate deformable head, torso, pelvis, upper/lower arms, hands, upper/lower legs, and feet.
- Face controls for brows, eyelids, eye direction, iris/pupil, mouth shapes, and subtle cheek/eyelid acting.
- Hair split into scalp mass, front locks, side locks, ponytail base, ponytail segments, and signature silver strands.
- Costume layers separated where overlap/deformation requires it.
- Katana, scabbard, hands, and grip contact points aligned in a neutral pose.
- Neutral pose, rest pose, and deformation test pose included.
- No detached facial features; no visible seams, intersections, or broken silhouette at tested angles.

## 6. Rig and animation gates

### Gate C — body rig
- Stable hierarchy or armature; correct pivots at neck, shoulders, elbows, wrists, hips, knees, and ankles.
- Tested idle, breathing, walk cycle, stop, turn, kneel/sit, hand gesture, draw/sheathe prop actions.
- Feet remain planted when required; no sliding or limb popping.

### Gate D — face and dialogue
- Reusable expression controls.
- English viseme set at minimum: rest, A, E, I, O, U, FV, MBP, L, WQ, plus blink and eye direction.
- Timing driven by narration alignment where available; do not fake phoneme lip-sync with a single scale pulse.
- Emotion is conveyed with coordinated eyes, brows, lids, and mouth, not mouth movement alone.

### Gate E — hair and cloth
- Ponytail has controlled secondary motion with damping and no uncontrolled jitter.
- Loose locks and silver strands follow the same head/hair motion without detaching.
- Cloth deformation preserves silhouette and avoids body intersections.
- Physics may be simulated or art-directed; deterministic, repeatable renders take priority over expensive unstable simulation.

### Gate F — camera and cinematic animation
- Intentional shot grammar: establishing wide, medium acting shot, close-up, insert, and transition.
- Camera movement is motivated by story and character emotion.
- Composition respects 9:16 safe areas and subtitle clearance.
- Motion curves are eased and deliberate; avoid constant drifting or mechanical movement.
- Every shot has a clear subject, eye-line, and visual focal point.

## 7. Quality assurance and acceptance

A gate passes only after a rendered review, not merely a successful script run.

Required tests:
- front/side/back/3-quarter consistency;
- facial feature attachment through head turns and body movement;
- extreme but valid expression poses;
- full walk cycle and foot contact;
- ponytail/loose strand follow-through;
- katana hand contact and prop continuity;
- 9:16 framing and subtitle-safe composition;
- render determinism and reproducibility on the available CPU-first infrastructure.

A technically successful MP4 is not proof of anime quality. A preview, animatic, proxy, or blocked render must be labeled accurately.

## 8. Current state and next sequence

- Existing Blender scene is a procedural proxy/animatic only. It is not the final hero character.
- First priority: complete and review the current render bug-fix run; this validates only the proxy pipeline.
- A first generated visual model-sheet concept has been created as a design reference; it is not yet a production-ready model sheet and requires consistency review and correction against every non-negotiable identity constraint.
- Next: refine and approve the complete model sheet, then create the actual layered production asset.
- Then: build the reusable production asset, body rig, face rig, hair/cloth system, animation library, and camera language.
- Only after those gates pass: produce the complete TrendKuro episode with narration, sound design, captions, and final quality control.

## 9. Approval boundary

Confirmed by the user: the bearded 25–27-year-old appearance is the canonical direction, with no earrings or ear jewelry. The generated reference sheet is a visual concept, not yet a production-ready layered model. Unspecified details such as exact facial geometry, costume ornament, and final rendering technique remain subject to model-sheet refinement. Do not publish or treat the production asset as complete without rendered approval.


## 10. Premium anime visual-quality directive

- Final target is a hand-drawn anime film hero with illustrated linework and painterly/cel-shaded finish; never present the procedural Blender proxy as final art.
- Character and environment must share the same visual quality level: detailed painted environments, cinematic light, coherent perspective, atmospheric depth, and deliberate color grading.
- Use layered 2D artwork and a carefully authored 2D rig for reusable scenes; use frame-by-frame drawings for high-value acting shots when necessary. Optional 2.5D camera/depth support is acceptable only if the final image remains visibly 2D anime.
- Each release candidate must pass visual review at full resolution and on a mobile screen. A successful encode or workflow run is not visual approval.
- The current generated sheet is a concept reference only. Confirm that both ears are unadorned, beard shape remains neat and young-adult, hair tie and silver streak placement remain consistent, and all views depict the same face before locking it.
