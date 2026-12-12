import importlib.util
from pathlib import Path
p=Path(__file__).with_name("scene_director.py")
s=importlib.util.spec_from_file_location("scene_director",p)
m=importlib.util.module_from_spec(s); s.loader.exec_module(m)

def test_rigged_character_prefers_blender():
 assert m.choose({"needsCharacterRig":True},{"blender":True,"wan2gp":True})[0]=="blender"
def test_diagram_prefers_manim():
 assert m.choose({"description":"timeline with statistics"},{"manim":True,"blender":True})[0]=="manim"
def test_portal_prefers_threejs():
 assert m.choose({"description":"glowing portal with particles"},{"threejs":True,"blender":True})[0]=="threejs"
def test_photoreal_prefers_free_ai():
 assert m.choose({"needsPhotorealMotion":True},{"wan2gp":True,"blender":True})[0]=="wan2gp"
def test_no_engine_no_paid_fallback():
 assert m.choose({"description":"photoreal city street"},{})[0]=="unavailable"
def test_explicit_engine():
 assert m.choose({"preferredEngine":"threejs"},{"threejs":True,"blender":True})[0]=="threejs"
def test_auxiliary_layers_are_kept_separate():
 result=m.plan({"capabilities":{"blender":True,"manim":True},"scenes":[{"id":"end","preferredEngine":"blender","auxiliaryLayers":[{"engine":"manim","role":"title"}]}]})
 assert result["decisions"][0]["engine"]=="blender"
 assert result["decisions"][0]["layers"][1]["engine"]=="manim"
def test_unavailable_optional_layer_does_not_block_primary():
 result=m.plan({"capabilities":{"blender":True},"scenes":[{"id":"rain","preferredEngine":"blender","auxiliaryLayers":[{"engine":"wan2gp","role":"atmosphere"}]}]})
 assert result["decisions"][0]["status"]=="READY_TO_QUEUE"
 assert result["decisions"][0]["layers"][1]["engine"]=="wan2gp"

if __name__ == "__main__":
    tests = [
        test_rigged_character_prefers_blender,
        test_diagram_prefers_manim,
        test_portal_prefers_threejs,
        test_photoreal_prefers_free_ai,
        test_no_engine_no_paid_fallback,
        test_explicit_engine,
        test_auxiliary_layers_are_kept_separate,
        test_unavailable_optional_layer_does_not_block_primary,
    ]
    for test in tests:
        test()
        print("PASS:", test.__name__)
    print(f"PASS: {len(tests)} AI Director routing tests")
