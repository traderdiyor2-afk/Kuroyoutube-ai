import json
import tempfile
import unittest
from pathlib import Path
from kuro_2d_orchestrator import REQUIRED_HERO_LAYERS, validate_manifest

class ManifestValidatorTests(unittest.TestCase):
    def valid_manifest(self, root):
        assets = {}
        for layer in REQUIRED_HERO_LAYERS:
            p = root / f"{layer}.png"
            p.write_bytes(b"png")
            assets[layer] = str(p.relative_to(root))
        return {
            "schema_version": 1,
            "delivery": {"width":1080,"height":1920,"fps":30},
            "publish": {"enabled":False},
            "assets": {
                "hero":{"layers":assets},
                "environment":{"primary":"bg.png"},
                "props":{"katana":"katana.png"}
            },
            "shots":[{"start_seconds":0,"end_seconds":5,"camera":"push-in","visual_action":"blink"}],
            "status":"BLOCKED"
        }

    def test_valid_manifest_passes_when_assets_exist(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            data=self.valid_manifest(root)
            self.assertEqual(validate_manifest(data,root), [])

    def test_missing_layer_fails_closed(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            data=self.valid_manifest(root)
            del data["assets"]["hero"]["layers"]["eyes"]
            errors=validate_manifest(data,root)
            self.assertTrue(any("eyes" in e for e in errors))

    def test_path_traversal_is_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            data=self.valid_manifest(root)
            data["assets"]["hero"]["layers"]["head"]="../outside.png"
            errors=validate_manifest(data,root)
            self.assertTrue(any("escapes project root" in e for e in errors))

    def test_publish_must_remain_disabled(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            data=self.valid_manifest(root)
            data["publish"]["enabled"]=True
            errors=validate_manifest(data,root)
            self.assertTrue(any("publishing must remain" in e for e in errors))

    def test_timing_overlap_is_rejected(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            data=self.valid_manifest(root)
            data["shots"].append({"start_seconds":4,"end_seconds":7,"camera":"cut","visual_action":"turn"})
            errors=validate_manifest(data,root)
            self.assertTrue(any("overlapping" in e for e in errors))

if __name__ == "__main__":
    unittest.main()
