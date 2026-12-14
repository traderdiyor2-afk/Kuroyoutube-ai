# KURO Visual Storytelling Direction

**Status:** Approved creative direction; implementation specification  
**Applies to:** TrendKuro / KURO YouTube production  
**Primary formats:** 9:16 Shorts and 16:9 long-form  
**Production principle:** Free-first, reusable 2D motion design; no requirement for full-frame character animation or a continuously running GPU.

## 1. Channel identity

The channel combines four editorial and visual pillars into one recognizable format:

1. **Stoicism and practical philosophy** — self-control, discipline, resilience, attention, fear, time, relationships and meaning.
2. **Silhouette storytelling** — recurring minimalist human silhouettes used as visual narrators, witnesses or symbolic characters.
3. **Mythology and timeless stories** — Greek, Norse, Egyptian, Asian and other traditions, clearly identified by culture and source; distinguish surviving myth from modern interpretation.
4. **Animated book ideas** — original explanations of useful ideas from books, with attribution and without reproducing copyrighted passages or substituting for the book.

The umbrella format is **Minimalist 2D Explainer / Animated Storytelling**. It is not a full-motion anime series. Do not design the production around elaborate 3D characters, continuous character acting, fight choreography or expensive text-to-video clips.

## 2. Visual language

- Minimalist 2D editorial illustration with cinematic composition and restrained motion.
- Silhouette figures, symbolic objects, geometric shapes, simple environments, layered backgrounds and strong negative space.
- Use a coherent palette: charcoal/black, warm ivory/beige and a restrained gold or muted red accent. Adapt the accent by topic while preserving recognizable KURO art direction.
- Use 2.5D depth, parallax, slow camera pans/zooms, light shifts, fog, particles, moving shadows, cloth/hair accents and selective object animation.
- Use kinetic typography only to emphasize key phrases; captions remain readable and mobile-safe.
- Avoid generic AI image collages, random stock montages, excessive transitions, visual clutter and unrelated decorative motion.
- Reuse approved character silhouettes, poses, props, backgrounds, texture treatments and motion presets. Preserve character proportions and silhouette identity between scenes.

## 3. Motion policy

Motion should clarify the idea and guide attention, not exist merely to make every pixel move.

**Preferred motion:** camera drift, parallax, silhouette walk/turn/gesture, simple mouth shapes for direct dialogue, blinking when a face is visible, object reveals, diagrams building step by step, animated lines/arrows, light/shadow changes, particles and transitions motivated by the narration.

**Lip-sync:** When a character is visibly speaking, derive mouth cues from actual word timing and use a reusable 2D mouth-shape set (closed, open, wide, rounded). Current implementation uses word-level timing cues, not phoneme-perfect alignment; only claim phoneme-level sync after a real alignment engine is connected and tested. Narration over a silent silhouette does not require lip-sync.

**Character acting:** Map emotional intent to a limited library of readable poses and gestures (calm, uncertain, determined, warning, grief, curiosity). Do not promise complex acting that the chosen renderer cannot produce.

## 4. Editorial structure

### Shorts (initial production target)
- 30–60 seconds, 9:16, 1080x1920.
- Usually 5–8 purposeful shots, adjusted to the script rather than forced.
- First frame: immediate topic-specific hook; no channel avatar, logo card, greeting or intro. First 1–2 seconds must create a clear curiosity gap.
- Final beat: the actual meaning or lesson of the Short in one memorable line; never a forced subscribe/follow/like/comment CTA and no promotional outro card.
- One central idea, story or lesson per Short.
- Narration-led, with concise on-screen phrases and a memorable ending.
- No filler CTA; use a natural next-step prompt only when it serves the story.

### Long-form
- 5–12 minutes initially, 16:9, 1920x1080.
- Build sections with a question, explanation, example/story, interpretation and practical takeaway.
- Reuse the same design system and assets, but create a distinct composition and pacing for widescreen.
- Longer mythology and book explainers must include source notes and distinguish fact, tradition, interpretation and opinion.

## 5. Production pipeline

1. **Topic and research:** select a topic from the four pillars; gather reliable sources for factual, historical and book-related claims.
2. **Script:** create hook, narration, scene beats, on-screen text, source notes and ending.
3. **Storyboard:** convert narration into scene-by-scene visual intent, subject, composition, motion, camera, palette and duration.
4. **Asset plan:** reuse approved KURO assets first; generate only missing original illustrations; track source and commercial-use rights.
5. **Voice:** generate natural narration and retain audio timing/alignment metadata.
6. **Animation:** select the lightest suitable renderer per scene.
7. **Composition:** assemble scenes, captions, sound design and music.
8. **Quality assurance:** inspect actual rendered MP4, audio, captions, safe areas, scene continuity, source/rights status and encode metadata.
9. **Publish:** use the existing YouTube queue and approval/publishing controls; do not create a second uploader or scheduler.
10. **Learn:** use real retention, CTR and audience feedback to improve hooks, pacing and topics.

## 6. Renderer responsibilities

| Tool | Use in this direction | Policy |
| --- | --- | --- |
| Remotion | Main 2D composition, motion graphics, captions, transitions, layout and scene timing | Primary renderer |
| FFmpeg | Audio mix, encoding, loudness/stream checks, final mux and validation | Required finishing layer |
| Manim | Explanatory diagrams, timelines, equations, concept maps and stepwise visual reasoning | Use only where it improves explanation |
| Blender | Occasional 2.5D scenes, lighting, camera depth or complex reusable assets | Optional specialist lane; not required for every video |
| Three.js | Occasional WebGL visualizations or depth effects | Optional; capture must produce real video frames |
| ComfyUI / image tools | Original background plates, silhouettes, props and visual assets | Optional; never block baseline production |
| TTS / alignment / lip-sync | Narration, word timing and visible-character mouth cues | Use actual timing data; no fake sync claims |

The existing cloud renderer, database, scheduler, job state, storage, YouTube OAuth and analytics remain the system of record. Do not add a duplicate pipeline.

## 7. Free-first and reliability rules

- Keep the dependable path runnable without a GPU worker.
- Do not require paid video-generation APIs, paid subscriptions, rented GPUs or paid fallback services.
- Use configured free services only within their actual terms and quotas. A public repository or free download does not prove that inference or commercial use is free.
- Optional engines must pass real moving-video, 9:16 and 16:9, audio/caption, timeout, cancellation and failover tests before being marked production-ready.
- Never pass simulated or placeholder media through the final approval/publishing gate.
- Never silently publish when factual review, rights confirmation or required quality checks are unresolved.

## 8. Quality checklist

A render is eligible for review only when:
- The first rendered frame is the story hook; no avatar/logo intro is present.
- The final beat is a meaningful takeaway, not a subscription CTA or branded outro.
- Every scene supports the narration and the central idea.
- Visual style, palette, typography and recurring silhouettes are consistent.
- Motion is smooth, purposeful and not distracting.
- Spoken dialogue is synchronized when a visible character is speaking.
- Narration is intelligible and balanced with music/effects.
- Captions match the narration and remain inside mobile-safe areas.
- Mythology/history/book claims have appropriate attribution and source notes.
- All image, font, music, voice and footage rights are documented for the intended use.
- The MP4 is real, decodable and in the requested aspect ratio and resolution.

## 9. Migration from the earlier anime concept

Keep reusable infrastructure and transferable assets: the existing YouTube automation, Remotion/FFmpeg renderer, Blender/Manim experiments, Three.js integration work, reusable voice and audio pipeline, asset storage, QA and publishing controls.

Do not continue investing in full-motion anime requirements as the default: elaborate 3D samurai acting, continuous fight animation, full-body mocap, expensive generative video clips or a dedicated anime episode universe. A simple recurring silhouette may be retained as a KURO visual motif only if it fits the explainer story.

## 10. Initial implementation sequence

1. Add this editorial direction as the source of truth for channel strategy and scene generation.
2. Add a structured storyboard/scene schema for composition, layers, motion, camera, text, narration timing and asset provenance.
3. Build a reusable KURO 2D asset and motion-preset library.
4. Adapt Remotion compositions for silhouette, parallax, diagrams and kinetic typography.
5. Connect audio alignment to optional visible-character lip-sync.
6. Add automated render checks for aspect ratio, duration, audio, captions and missing assets.
7. Produce one real 30–60 second Short end-to-end, inspect the MP4 and only then enable the new style for autopilot.

**Acceptance rule:** documentation or a successful unit test alone does not mean the new style is production-ready. Mark it ready only after a real end-to-end MP4 has passed the checklist.
