"""WINTER SHORE: moon over the frozen lake. blender -b -P winter.py -- <day|night> <w> <h> <spp> <out> [bg|fg|both]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from assets import *
mode, W, H_, SPP, OUT, WHICH = (sys.argv[sys.argv.index("--") + 1:] + ["both"])[:6]; W, H_, SPP = int(W), int(H_), int(SPP); tall = H_ > W; night = mode == "night"
s = reset(); BG, FG = coll("BG"), coll("FG"); nz = Noise(4); r = R(11)
camera(1.75, 54 if not tall else 33, .60 if not tall else .60, W / H_, pan=0)

# snow on everything that lies flat, rock where it is steep
def alpine(name, line=.62, soft=.10, rock=(.055, .060, .072), snow=(.84, .90, .98), sc=.004):
    m = Mat(name); p = m.geo(); n = m.noise(sc, 10, .62, p); slope = m.math("ADD", m.up(), m.math("MULTIPLY", m.math("SUBTRACT", n, .5), .55)); f = m.ramp(slope, [(line - soft, (0, 0, 0)), (line + soft, (1, 1, 1))]); rk = m.ramp(m.noise(sc * 5, 8, .7, p), [(.3, tuple(x * .55 for x in rock)), (.7, tuple(x * 1.6 for x in rock))]); m.aov(sway=0., shine=0.); return m.done(m.principled(m.mix(f, rk, snow), .75, m.bump(n, .6, 18), spec=.2))
def range_(name, x0, x1, y0, y1, nx, ny, hf, mat, c=BG):
    X, Y = np.meshgrid(np.linspace(x0, x1, nx), np.linspace(y0, y1, ny)); Z = hf(X, Y); return obj(name, mesh(name, np.stack([X, Y, Z], -1), grid_faces(nx, ny), mat), c)

# the peak: one broad mountain on the left, with shoulders running off to the right
def peak(X, Y):
    u, v = X / 1000, Y / 1000; w1, w2 = nz.fbm(u * .35 + 5, v * .35, 3), nz.fbm(u * .35 - 8, v * .35 + 3, 3); cx, cy = -3.42, 9.2; d = np.hypot((u - cx) * .92 + w1 * .9, (v - cy) * .8 + w2 * .9); base = 2300 * np.clip(1 - d / 4.8, 0, 1) ** 1.25 + 620 * np.exp(-(d / .85) ** 1.5)
    sh = 1180 * np.exp(-(((u - .6) / 2.0) ** 2 + ((v - 10.2) / 1.5) ** 2)) + 1020 * np.exp(-(((u - 5.6) / 2.4) ** 2 + ((v - 10.8) / 1.7) ** 2)) + 900 * np.exp(-(((u + 7.6) / 1.9) ** 2 + ((v - 10.4) / 1.6) ** 2)); e = nz.eroded(u * .62 + 3.1, v * .62 + 1.7, 11); rg = nz.ridged(u * .55 + w1 * .5, v * .55 + w2 * .5, 7); h = (base + sh); return h * (.62 + .50 * rg + .42 * e) - 90
range_("peak", -9500, 9500, 5600, 13500, 860, 420, peak, alpine("alpine", .60, .13))

# three wooded ridges in front of it, paler with distance (the fog itself is added in the grade)
def ridge(seed, y0, depth, h0, amp, f, tilt=0., gap=None):
    n2 = Noise(seed)
    def hf(X, Y):
        t = (Y - y0) / depth; b = np.sin(np.clip(t, 0, 1) * np.pi) ** .7; h = h0 * (.55 + .75 * n2.fbm(X * f + 3, Y * f, 4) + tilt * X / 1000)
        if gap: h = h * (1 - gap[2] * np.exp(-((X - gap[0]) / gap[1]) ** 2))
        return np.maximum(h, 0) * b + amp * n2.fbm(X * f * 6, Y * f * 6, 4) * b - 2
    return hf
cones = coll("cones", hide=True); cm = Mat("cone"); f = cm.ramp(cm.math("ADD", cm.up(), cm.math("MULTIPLY", cm.math("SUBTRACT", cm.noise(.55, 4, .6, cm.geo()), .5), 1.1)), [(.22, (0, 0, 0)), (.60, (1, 1, 1))]); cm.aov(sway=0., shine=0.); cm = cm.done(cm.principled(cm.mix(f, (.016, .030, .032), (.70, .79, .90)), .8, spec=.1))
for i in range(5): obj(f"cone{i}", mesh(f"cone{i}", *cone_tree(i), cm, False), cones)
hill = alpine("hill", .30, .12, (.03, .04, .045), (.72, .81, .92), .02)
def wood(seed, x0, x1, y0, depth, hf, n, size, dens=.5):
    q = R(seed); X = q.uniform(x0, x1, n * 3); Y = y0 + depth * q.random(n * 3) ** 1.2 * .62; dn = Noise(seed + 9).fbm(X / 260, Y / 260, 3); ok = dn > -.32 * dens; X, Y = X[ok][:n], Y[ok][:n]; Z = hf(X, Y); k = Z > 1; X, Y, Z = X[k], Y[k], Z[k]; m = len(X)
    scatter(f"wood{seed}", cones, np.stack([X, Y, Z - .6], -1), np.stack([q.normal(0, .03, m), q.normal(0, .03, m), q.uniform(0, 6.28, m)], -1), size * q.uniform(.55, 1.2, m), c=BG)
for sd, x0, x1, y0, dp, h0, amp, fr, tl, gp, n, sz in ((21, -3400, 3400, 3050, 1500, 330, 60, .0011, .00, (300, 900, .45), 9000, 24), (22, -2100, 2100, 1750, 900, 190, 30, .0019, -.05, (250, 620, .75), 8200, 21), (23, -1300, 1300, 1000, 480, 92, 16, .0032, .02, (120, 430, .95), 6200, 18)):
    hf = ridge(sd, y0, dp, h0, amp, fr, tl, gp); range_(f"ridge{sd}", x0, x1, y0, y0 + dp, 420, 150, hf, hill); wood(sd, x0, x1, y0, dp, hf, n, sz)

# the ice: dark polished patches between wind-blown snow
ice = Mat("ice"); p = ice.geo(); mp = ice.n("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (.055, .020, 1); ice.l(p, mp.inputs[0]); drift = ice.noise(1., 9, .60, mp.outputs[0], .6); mp2 = ice.n("ShaderNodeMapping"); mp2.inputs["Scale"].default_value = (.35, .16, 1); ice.l(p, mp2.inputs[0]); fine = ice.noise(1., 7, .6, mp2.outputs[0]); f = ice.ramp(ice.math("ADD", ice.math("MULTIPLY", drift, .72), ice.math("MULTIPLY", fine, .28)), [(.455, (0, 0, 0)), (.565, (1, 1, 1))])
g1 = ice.n("ShaderNodeBsdfPrincipled"); g1.inputs["Base Color"].default_value = (.020, .042, .066, 1); g1.inputs["Roughness"].default_value = .20; g1.inputs["Specular IOR Level"].default_value = .55; ice.l(ice.bump(ice.noise(.9, 6, .6, p), .10, .25), g1.inputs["Normal"]); g2 = ice.principled((.80, .87, .96), .60, ice.bump(fine, .5, .10), spec=.35); mx = ice.n("ShaderNodeMixShader"); ice.l(f, mx.inputs[0]); ice.l(g1.outputs[0], mx.inputs[1]); ice.l(g2, mx.inputs[2]); ice.aov(sway=0., shine=ice.math("SUBTRACT", 1., f)); ice.done(mx.outputs[0])
obj("ice", mesh("ice", [[-9000, 3, -.02], [9000, 3, -.02], [9000, 3400, -.02], [-9000, 3400, -.02]], [[0, 1, 2, 3]], ice.m, False), BG)

# the near shore: drifts, a snowed-in boat, dead reeds, and big spruces at both edges
n3 = Noise(7)
def shore(X, Y):
    e = 11.5 + 3.2 * n3.fbm(X * .07, 0 * X, 3) - .16 * np.abs(X) ** 1.02 * np.where(X > 0, .9, .55) * -1; t = smooth(e + 3.2, e - 4.2, Y); return -.30 + t * (.62 + .055 * np.abs(X) ** 1.12 + .34 * n3.fbm(X * .22, Y * .22, 4)) + .05 * t * n3.fbm(X * 1.1, Y * 1.1, 3)
sm = snow_mat("snow"); X, Y = np.meshgrid(np.linspace(-1, 1, 620), np.linspace(0, 1, 300) ** 1.7 * 52 + .9); X = X * (6 + Y * .95); Z = shore(X, Y); F = grid_faces(620, 300); F = F[Z.ravel()[F].max(1) > -.06]; obj("shore", mesh("shore", np.stack([X, Y, Z], -1), F, sm), FG)
K = 2 * math.tan(math.radians(27)) if not tall else 2 * math.tan(math.radians(16.5))
at = lambda sx, y: (sx - .5) * K * y
zat = lambda x, y: float(shore(np.array([x], np.float32), np.array([y], np.float32))[0])
by = 12.4; bx = at(.876, by) if not tall else at(.80, by)
place(boat(snow=2.3), (bx, by, zat(bx, by) + .30), (math.radians(-7), math.radians(10), math.radians(112)), 1.12, FG)
fr, sp = coll("fronds", hide=True), coll("pads", hide=True); nm, bm = needle_mat("needles"), bark_mat("bark")
for i in range(4): d = (.20, .26, .32, .24)[i]; obj(f"f{i}", mesh(f"f{i}", *frond(i, d), nm, False), fr); obj(f"p{i}", mesh(f"p{i}", *snowpad(i, d, (1.15, 1., .85, 1.25)[i]), sm), sp)
trees = [(-.015, 17, 17, 1), (-.10, 13.5, 14, 2), (.060, 27, 13, 3), (-.06, 30, 26, 4), (.112, 41, 9, 5), (.045, 10.5, 2.2, 6), (1.035, 18.5, 18, 7), (.988, 31, 15, 8), (1.12, 15, 16, 9), (1.06, 36, 27, 10), (.948, 44, 9.5, 12), (.985, 11.2, 1.9, 13)] if not tall else [(.02, 17, 16, 1), (.13, 30, 13, 3), (-.10, 14, 14, 2), (1.0, 19, 18, 7), (.90, 33, 14, 8), (1.12, 16, 16, 9)]
trees = [(at(sx, y), y, h, sd) for sx, y, h, sd in trees]
P, A, S, I = [], [], [], []
for x, y, h, sd in trees:
    p, a, sc, tk = spruce(sd, h, (x, y, zat(x, y) - .25)); P.append(p); A.append(a); S.append(sc); obj(f"trunk{sd}", mesh(f"trunk{sd}", *tk, bm), FG)
P, A, S = map(np.concatenate, (P, A, S)); I = r.integers(0, 4, len(P)); scatter("needles", fr, P, A, S, I, FG); scatter("pads", sp, P + [0, 0, .004], A, S, I, FG)
rd = coll("reeds", hide=True); rm = Mat("reed"); rm.aov(sway=.55, shine=0.); rm = rm.done(rm.leaf(rm.mix(rm.rand(), (.16, .115, .07), (.34, .26, .17)), .25))
for i in range(4):
    q = R(60 + i); parts = []
    for k in range(9): a, l = q.uniform(0, 6.28), q.uniform(.5, 1.15); t = np.linspace(0, 1, 7)[:, None]; b = np.array([math.cos(a), math.sin(a), 0]) * l * q.uniform(.1, .45); parts.append(tube(np.array([[q.normal(0, .06), q.normal(0, .06), 0]]) + t * [0, 0, l] + b * t ** 2.2, np.linspace(.006, .002, 7), 3))
    obj(f"reed{i}", mesh(f"reed{i}", *join(parts)[:2], rm), rd)
n = 150; cy = r.normal(12.6, 1.6, n); cx = at(np.where(r.random(n) < .5, r.normal(.13, .055, n), r.normal(.94, .05, n)), cy); scatter("reeds", rd, np.stack([cx, cy, [zat(a, b) - .04 for a, b in zip(cx, cy)]], -1), np.stack([r.normal(0, .1, n), r.normal(0, .1, n), r.uniform(0, 6.28, n)], -1), r.uniform(.6, 1.15, n), c=FG)

if tall:   # narrow view: turn the far hills so the summit stays in the picture
    for o in bpy.data.objects:
        if o.name.startswith(('peak', 'ridge', 'wood')): o.rotation_euler.z = -math.radians(12.5)
if night:
    lamp(38, 27, 1.55, (.70, .82, 1.), .8); world([(0, (.055, .085, .155)), (.10, (.030, .052, .110)), (.35, (.012, .022, .055)), (1, (.004, .008, .024))], 1., (20.9, 13.0, 900, (.8, .9, 1.), 26.))
    m = lamp(20.9, 13.0, .55, (.80, .88, 1.), 1.2, "moonpath")
else:
    lamp(58, 17, 3.3, (1., .87, .74), .8); world([(0, (.92, .86, .83)), (.10, (.74, .82, .92)), (.40, (.42, .60, .84)), (1, (.22, .38, .66))], 1.05)
for part in (("BG",), ("FG",)) if WHICH == "both" else ((WHICH.upper(),),): render(f"{OUT}_{part[0].lower()}", W, H_, SPP, part)
