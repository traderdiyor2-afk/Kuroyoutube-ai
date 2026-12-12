"""Validate notebook structure without executing or downloading model weights."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NOTEBOOKS = [
    ROOT / "notebooks/kuro_colab_free_gpu_video.ipynb",
    ROOT / "notebooks/kuro_kaggle_free_gpu_video.ipynb",
]
for path in NOTEBOOKS:
    notebook = json.loads(path.read_text(encoding="utf-8"))
    assert notebook.get("nbformat") == 4, f"{path.name}: expected nbformat 4"
    cells = notebook.get("cells", [])
    assert cells and cells[0]["cell_type"] == "markdown", f"{path.name}: missing intro"
    code = [cell for cell in cells if cell["cell_type"] == "code"]
    assert len(code) >= 4, f"{path.name}: missing executable job cells"
    source = "\n".join("".join(cell.get("source", [])) for cell in code)
    for required in ("CogVideoXPipeline", "enable_sequential_cpu_offload", "kuro_job_manifest.json", "torch.cuda.is_available"):
        assert required in source, f"{path.name}: missing {required}"
    assert "ngrok" not in source.lower() and "ssh " not in source.lower(), f"{path.name}: remote worker/tunnel is not allowed"
    print(f"PASS: {path.name} — {len(cells)} cells, {len(code)} code cells")
