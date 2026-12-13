# TrendKuro daily publishing contract

## Required cadence
- Exactly two planned publishing slots per calendar day, using the channel's configured posting timezone.
- Editorial target: 2 Shorts/day (not two long-form videos). Long-form is an additional occasional format and must not displace the two Shorts.
- Suggested slots: 11:00 and 19:00 local channel time. These are defaults to configure in the channel schedule; confirm audience analytics before optimizing.
- Each slot must be planned far enough ahead to allow script, assets, audio, render, QC and upload processing.

## Production capacity guard
Two uploads/day is a publishing target, not permission to publish unfinished work. If a render, audio asset, rights check or QC gate fails, hold that slot and alert the operator; never publish a broken or unreviewed video to satisfy cadence.

## Quality and variety
- No duplicate/rephrased topics within the recent 30-day window.
- Every Short needs one clear story, one philosophical principle, one useful practical takeaway.
- Distinct opening image and story situation; avoid repeating the same garden/pond visual every day.
- Maintain the recurring samurai identity, but the character need not appear in every shot.
- Original or rights-cleared narration, music and SFX only.

## Operational note
The code branch can enforce topic and production policy, but the actual two-slot schedule is stored in the live channel configuration. This file does not change the live database. After merge/deploy, set the channel posting cron to two slots/day and verify the next 48 hours of generated slots in the studio.
