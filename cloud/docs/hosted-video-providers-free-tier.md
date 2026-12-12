# KURO hosted AI video services — free-tier policy

This layer is an optional **shot-generation lane**, not a dependency of the main renderer. Use a provider only when its official account currently exposes a free trial/credit for the requested model. Free quotas, model access, watermark and commercial rights change frequently.

## Provider routing

| Provider | Free access reality | Best use in KURO | Integration mode |
|---|---|---|---|
| Kling AI | Free trial/credits may be account- or promotion-dependent; do not assume recurring daily credits or API access. Check the official account's current balance and model eligibility before each batch. | Character motion, image-to-video, cinematic short shots | Manual official web app export; no unofficial API/scraping |
| Hailuo / MiniMax | Official service has a free-user tier with queueing and watermarked downloads; new-user/promotional credits may expire. | Realistic motion, image-to-video, cinematic inserts | Manual official web app export; API is paid unless explicitly granted free credits |
| Runway | Free plan currently lists a one-time 125-credit grant, not monthly recurring credits; free outputs carry a watermark and model availability is limited. | Select premium shots and experiments | Manual official web app export; no free API assumed |
| Pika | Free access is shown as credit-pack / promotional access rather than a dependable monthly recurring allowance; no commercial license on free tier. | Stylized transitions, effects, short expressive inserts | Manual official web app export; no free API assumed |

Official pages to check at runtime:
- Kling: https://klingai.com/
- Hailuo: https://hailuoai.video/
- Runway free plan: https://help.runwayml.com/hc/en-us/articles/50404627334547-Free-plan-details
- Pika pricing: https://pika.art/pricing

## Selection and fallback rules

1. KURO first builds a shot brief from the script: duration, aspect ratio, subject, action, camera movement, reference image, and negative constraints.
2. Select a hosted provider only if the user/account has visible free credits for the exact model and the terms permit the intended use.
3. Generate only the difficult shots that benefit from hosted models. Do not spend scarce credits on titles, charts, transitions or ordinary B-roll.
4. Save the original prompt, provider/model, generation date, credit cost shown by the provider, watermark status, license/terms snapshot, and downloaded asset.
5. Import approved MP4 clips into the normal Remotion/FFmpeg timeline. Normalize frame rate, aspect ratio, audio and codec there.
6. If credits are empty, a model is paid-only, or the provider is unavailable, route to local Blender/Three.js/Manim/ComfyUI assets. Never silently call a paid API or scrape a logged-in website.
7. Do not remove watermarks from free-tier outputs. Do not use free-tier outputs commercially unless the provider's current terms explicitly allow it.

## Important automation boundary

Kling, Hailuo, Runway and Pika are hosted closed models. A free web-app account does not imply free API access, unlimited use, stable daily credits, or permission for unattended browser automation. KURO therefore treats them as optional user-authorized shot sources, not as guaranteed headless workers. No password, session cookie, or browser profile is stored in this repository.
