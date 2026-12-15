import importlib.util
import tempfile
import unittest
from pathlib import Path
from PIL import Image

SCRIPT = Path(__file__).resolve().parents[1] / "visual-workers" / "prepare_kuro_model_sheet.py"
spec = importlib.util.spec_from_file_location("prepare_kuro_model_sheet", SCRIPT)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class KuroModelSheetPreparationTests(unittest.TestCase):
    def test_extracts_reference_panels_without_claiming_rig_layers(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "source.webp"
            Image.new("RGB", (1536, 1405), (245, 240, 230)).save(source, "WEBP")
            output = root / "out"
            report = module.prepare(source, output)
            self.assertEqual(report["source_format"], "WEBP")
            self.assertIn("front_full", report["panels"])
            self.assertIn("mouth_viseme_reference", report["panels"])
            self.assertEqual(report["panels"]["front_full"]["role"], "reference_only_not_rig_layer")
            self.assertTrue((output / "model-sheet-prep-report.json").is_file())
            self.assertTrue((output / "front_full.png").is_file())

    def test_rejects_non_image_input(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            source = root / "bad.bin"
            source.write_bytes(b"not an image")
            with self.assertRaises(Exception):
                module.prepare(source, root / "out")

if __name__ == "__main__":
    unittest.main()
