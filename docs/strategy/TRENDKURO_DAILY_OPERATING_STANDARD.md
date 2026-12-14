# TrendKuro daily publishing contract

## Required cadence
- Exactly two Shorts publishing slots per calendar day, using the channel's configured posting timezone.
- Additionally publish exactly one 5–7 minute long-form video each week. The weekly long-form slot is separate and must not displace either daily Short.
- Suggested slots: 11:00 and 19:00 local channel time. These are defaults to configure in the channel schedule; confirm audience analytics before optimizing.
- Suggested weekly long-form release: Sunday at 18:00 local channel time, configurable after analytics review.

## Language contract
- All primary narration is English, across Shorts and long-form.
- Use clear, natural, internationally understandable English with a calm, grounded voice.
- English captions must match the final narration word-for-word and be synchronized.
- Do not generate Uzbek narration as the default. Additional language tracks require a separate localization plan.

## Production capacity guard
Two uploads/day is a publishing target, not permission to publish unfinished work. If a render, audio asset, rights check or QC gate fails, hold that slot and alert the operator; never publish a broken or unreviewed video to satisfy cadence.

## Quality and variety
- No duplicate/rephrased topics within the recent 30-day window.
- Every Short needs one clear story, one philosophical principle, one useful practical takeaway.
- Every weekly long-form needs a complete narrative arc, deeper explanation, grounded examples, practical steps and a deliberate ending; target 5–7 minutes.
- Distinct opening image and story situation; avoid repeating the same garden/pond visual every day.
- Maintain the recurring samurai identity, but the character need not appear in every shot.
- Original or rights-cleared narration, music and SFX only.
- Free-first: do not incur paid TTS, music, video, GPU or API charges without explicit user approval.

## Operational note
The code branch can enforce topic and production policy, but the actual two-slot schedule is stored in the live channel configuration. This file does not change the live database. After merge/deploy, set the channel posting cron to two Shorts/day plus one separate weekly 5–7 minute long-form slot, then verify the next 7 days of generated slots in the studio.
