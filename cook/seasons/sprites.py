"""Four petals / four leaves in a row, for the drifting ones. blender -b -P sprites.py -- <petals|leaves> <out>"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from flora import *
kind, OUT = sys.argv[sys.argv.index("--") + 1:][:2]; reset(); C_ = coll("FG"); r = R(6 if kind == "petals" else 9)
c = bpy.data.cameras.new("cam"); o = bpy.data.objects.new("cam", c); bpy.context.scene.collection.objects.link(o); o.location = (0, 0, 10); c.type = "ORTHO"; c.ortho_scale = 8.0; bpy.context.scene.camera = o
def blade(w, notch=0., n=26):
    """A smooth leaf or petal outline as one folded sheet: rows along X, five points across."""
    t = np.linspace(0, 1, n); q = np.array([-1, -.5, 0, .5, 1.]); X = t[:, None] - notch * smooth(.6, 1, t)[:, None] * (1 - np.abs(q[None])) ** 1.3; Y = w(t)[:, None] * q[None]; return np.stack([X, Y, 0 * X], -1).reshape(-1, 3), grid_faces(5, n)
def fine(v, f, k=2):
    me = mesh("t", v, f); ob = obj("t", me); m = ob.modifiers.new("s", "SUBSURF"); m.levels = m.render_levels = k; return ob
for i in range(4):
    x = -3 + 2 * i
    if kind == "petals":
        v, f = blade(lambda t: .05 + .40 * np.sin(np.pi * t ** 1.25 * .86) ** .85 * np.sqrt(np.clip(1.02 - t ** 9, 0, 1)), .15); v = v - [.5, 0, 0]; v[:, 1] *= (1.05, .92, 1.15, .85)[i]; v[:, 2] = (.45, .7, .3, .9)[i] * v[:, 1] ** 2 + .16 * v[:, 1] * v[:, 0]; v = v * 1.62; m = Mat(f"p{i}"); p = m.n("ShaderNodeTexCoord").outputs["Object"]; X = m.xyz(p); g = m.math("MULTIPLY_ADD" if False else "ADD", m.math("MULTIPLY", X[0], .55), .5); vein = m.n("ShaderNodeMapping"); vein.inputs["Scale"].default_value = (.7, 9, 1); m.l(p, vein.inputs[0]); n_ = m.noise(1.6, 4, .5, vein.outputs[0]); col = m.mix(m.math("MULTIPLY", n_, .30), m.ramp(g, [(0, (.86, .33, .46)), (.32, (.93, .58, .68)), (1, (.97, .82, .87))]), (.90, .52, .63)); m.aov(sway=0., shine=0.); mt = m.done(m.leaf(col, .45, .5))
    else:
        v, f = maple_shape() if i in (0, 2) else blade(lambda t: .012 + .27 * np.sin(np.pi * t ** .82) ** .9); v = v - [v[:, 0].mean() - .10, 0, 0]; v[:, 2] = .16 * np.abs(v[:, 1]) + .10 * v[:, 0] ** 2 * (1 if i % 2 else -1); v = v * (1.22 if i in (0, 2) else 1.30); a, b, k = [((.42, .075, .014), (.72, .235, .025), 0), ((.50, .150, .016), (.78, .40, .06), 0), ((.24, .035, .012), (.55, .115, .016), 0), ((.34, .085, .016), (.62, .22, .03), 0)][i]; m = Mat(f"l{i}"); p = m.n("ShaderNodeTexCoord").outputs["Object"]; col = m.mix(m.ramp(m.noise(2.6, 7, .62, p), [(.36, (0, 0, 0)), (.66, (1, 1, 1))]), a, b); m.aov(sway=0., shine=0.); mt = m.done(m.leaf(col, .4, .55))
    ob = obj(f"s{i}", mesh(f"s{i}", v, f, mt), C_, (x, 0, 0), (r.normal(0, .12), r.normal(0, .12), r.uniform(-.5, .5)))
    if kind == "leaves": v, f = tube([[v[:, 0].min() - .02, 0, 0], [v[:, 0].min() - .16, .03, .03], [v[:, 0].min() - .28, .08, .02]], [.022, .017, .014], 6); s_ = obj(f"k{i}", mesh(f"k{i}", v, f, mt), C_, (x, 0, 0), ob.rotation_euler)
lamp(40, 48, 2.4, (1., .96, .90), 20); lamp(-120, 40, .8, (.86, .90, 1.), 30); world([(0, (.9, .9, .95)), (1, (.9, .92, 1.))], .75)
render(OUT, 1024, 256, 48, ("FG",), threads=3)
