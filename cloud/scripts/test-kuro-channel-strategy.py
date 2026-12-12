#!/usr/bin/env python3
"""Validate the KURO Silent Path channel strategy and editorial balance."""
import json
from pathlib import Path

path = Path(__file__).resolve().parents[1] / "config" / "kuro-silent-path-channel.json"
data = json.loads(path.read_text(encoding="utf-8"))
modes = data["editorialModes"]
assert len(modes) == 3, "Expected timeless, modern-life and character-arc modes."
assert sum(item["shareTargetPercent"] for item in modes) == 100, "Editorial mix must total 100%."
ids = {item["id"] for item in modes}
assert ids == {"timeless-wisdom", "modern-life-reflection", "story-and-character-arc"}
modern = data["modernContextRules"]
assert modern["verifyBeforeUse"] is True
assert modern["recordSourceAndPublicationDate"] is True
assert modern["neverInventStatisticsOrQuotes"] is True
assert modern["ifFactsCannotBeVerified"]
publishing = data["channel"]["publishing"]
assert publishing["shortsPerDayTarget"] == 2
assert publishing["publishRequiresOwnerApproval"] is True
assert data["productionPipeline"]["noSilentPaidFallback"] is True
assert data["productionPipeline"]["youtubePublishing"] == "disabled_without_explicit_owner_approval"
print("KURO Silent Path strategy validation passed.")
