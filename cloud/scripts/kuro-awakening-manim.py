from manim import *
config.pixel_width=720
config.pixel_height=1280
config.frame_rate=24
config.background_color="#050b1a"
class KuroAwakening(Scene):
    def construct(self):
        title=Text("KURO",font_size=104,weight=BOLD,color="#58b8ff")
        sub=Text("LIMIT BREAK",font_size=38,color="#ffd166",weight=BOLD)
        title.set_stroke(BLUE, width=3)
        self.play(FadeIn(title,scale=0.4),run_time=1)
        self.play(title.animate.scale(1.12),run_time=.6)
        rings=VGroup(*[Circle(radius=r,color=c,stroke_width=5).move_to(ORIGIN) for r,c in [(1.2,BLUE),(1.65,TEAL),(2.1,YELLOW)]])
        self.play(LaggedStart(*[Create(x) for x in rings],lag_ratio=.16),run_time=1.2)
        sparks=VGroup(*[Line(ORIGIN,2.4* np.array([np.cos(a),np.sin(a),0]),stroke_width=5,color=YELLOW) for a in np.linspace(0,2*np.pi,20,endpoint=False)])
        self.play(ShowPassingFlash(sparks, time_width=.25),run_time=1)
        self.play(FadeOut(rings),FadeOut(sparks),title.animate.set_color(WHITE).scale(1.15),run_time=.7)
        self.play(FadeIn(sub,shift=UP),run_time=.5)
        self.wait(.4)
        self.play(FadeOut(title),FadeOut(sub),run_time=.5)
