import importlib.util
import json
import struct
import tempfile
import unittest
from pathlib import Path

MODULE_PATH = Path(__file__).resolve().parents[1] / "visual-workers" / "kuro_2d_orchestrator.py"
spec = importlib.util.spec_from_file_location("kuro_2d_orchestrator", MODULE_PATH)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

def write_png(path: Path, width=1080, height=1920):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + struct.pack(">I", 13) + b"IHDR" + struct.pack(">II", width, height))

def write_webp(path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(b"RIFF" + struct.pack("<I", 4) + b"WEBP")

class ManifestValidationTests(unittest.TestCase):
    def make_manifest(self, root: Path):
        layers = {}
        for name in module.REQUIRED_HERO_LAYERS:
            rel = f"assets/hero/{name}.png"
            write_png(root / rel)
            layers[name] = rel
        write_webp(root / "assets/hero/model-sheet-approved.webp")
        write_png(root / "assets/environment/background.png")
        write_png(root / "assets/props/katana.png")
        return {
            "schema_version": 1,
            "delivery": {"width": 1080, "height": 1920, "fps": 30},
            "publish": {"enabled": False},
            "assets": {
                "hero": {"approved_model_sheet": "assets/hero/model-sheet-approved.webp", "layers": layers},
                "environment": {"primary": "assets/environment/background.png"},
                "props": {"katana": "assets/props/katana.png"}
            },
            "shots": [{
                "id": "S01", "start_seconds": 0, "end_seconds": 5,
                "camera": "slow push-in", "visual_action": "subtle breathing"
            }],
            "status": "BLOCKED"
        }

    def test_valid_manifest_passes_when_all_assets_exist(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = self.make_manifest(root)
            self.assertEqual(module.validate_manifest(data, root), [])

    def test_missing_layer_fails_closed(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = self.make_manifest(root)
            (root / data["assets"]["hero"]["layers"]["eyes"]).unlink()
            errors = module.validate_manifest(data, root)
            self.assertTrue(any("asset not present yet" in e for e in errors))

    def test_asset_path_escape_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = self.make_manifest(root)
            data["assets"]["hero"]["layers"]["head"] = "../outside.png"
            errors = module.validate_manifest(data, root)
            self.assertTrue(any("escapes project root" in e for e in errors))

    def test_publish_must_remain_disabled(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = self.make_manifest(root)
            data["publish"]["enabled"] = True
            errors = module.validate_manifest(data, root)
            self.assertIn("publishing must remain explicitly disabled", errors)

    def test_wrong_layer_canvas_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = self.make_manifest(root)
            write_png(root / data["assets"]["hero"]["layers"]["head"], 1024, 1024)
            errors = module.validate_manifest(data, root)
            self.assertTrue(any("hero.layers.head" in e and "1080x1920" in e for e in errors))

    def test_missing_environment_and_katana_are_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = self.make_manifest(root)
            (root / data["assets"]["environment"]["primary"]).unlink()
            (root / data["assets"]["props"]["katana"]).unlink()
            errors = module.validate_manifest(data, root)
            self.assertTrue(any("environment.primary" in e for e in errors))
            self.assertTrue(any("props.katana" in e for e in errors))

    def test_timing_overlap_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = self.make_manifest(root)
            data["shots"].append({
                "id": "S02", "start_seconds": 4, "end_seconds": 7,
                "camera": "cut", "visual_action": "turn"
            })
            errors = module.validate_manifest(data, root)
            self.assertTrue(any("overlapping or out-of-order" in e for e in errors))

if __name__ == "__main__":
    unittest.main()
