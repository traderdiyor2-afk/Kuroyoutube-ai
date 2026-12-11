"""Manim Community worker for explanatory motion graphics.

Run: manim -ql --format mp4 manim_scene.py ExplainerScene
Scene data is read from KURO_SCENE_SPEC. It is designed for diagrams, timelines and charts,
not as a substitute for cinematic footage.
"""
import json
import os
from manim import *

class ExplainerScene(Scene):
    def construct(self):
        raw = os.environ.get("KURO_SCENE_SPEC")
        if not raw:
            raise ValueError("KURO_SCENE_SPEC must contain a JSON scene specification.")
        spec = json.loads(raw)
        title = str(spec.get("title", "")).strip()
        steps = spec.get("steps", [])
        if not title or not steps:
            raise ValueError("Manim scenes require a specific title and at least one explanatory step.")
        if len(steps) > 8:
            raise ValueError("Manim worker supports at most 8 steps per scene.")
        heading = Text(title[:72], font_size=38, weight=BOLD, color=WHITE)
        heading.to_edge(UP, buff=0.8)
        self.play(FadeIn(heading, shift=DOWN * 0.25), run_time=0.8)
        accent = BLUE_C
        line = Line(LEFT * 5.3, RIGHT * 5.3, color=accent, stroke_width=5)
        line.shift(UP * 0.8)
        self.play(Create(line), run_time=0.6)
        labels = VGroup()
        for index, item in enumerate(steps):
            label = str(item)[:88]
            dot = Dot(color=accent, radius=0.12)
            text = Text(label, font_size=26, color=WHITE)
            row = VGroup(dot, text).arrange(RIGHT, buff=0.35, aligned_edge=UP)
            row.move_to(UP * (0.1 - index * 0.75))
            row.align_to(LEFT * 5.1, LEFT)
            labels.add(row)
        for row in labels:
            self.play(FadeIn(row, shift=RIGHT * 0.25), run_time=0.55)
        self.wait(0.7)
