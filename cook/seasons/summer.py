"""SUMMER SHORE: open water at golden hour. blender -b -P summer.py -- <day|night> <w> <h> <spp> <out> [bg|fg|both]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from flora import *
mode, W, H_, SPP, OUT, WHICH = (sys.argv[sys.argv.index("--") + 1:] + ["both"])[:6]; W, H_, SPP = int(W), int(H_), int(SPP); tall = H_ > W; night = mode == "night"
reset(); BG, FG = coll("BG"), coll("FG"); nz = Noise(71); r = R(28); FOV = 54 if not tall else 33; K = 2 * math.tan(math.radians(FOV / 2)); AR = H_ / W
at = lambda sx, y: (sx - .5) * K * y
camera(1.7, FOV, .60, W / H_); SUN = (21.4, 4.0) if not tall else (10.5, 6.0)

# ── the meadow bank: low in the middle, tall at both corners ──
def bank(X, Y): e = 5.2 + 1.0 * nz.fbm(X * .22, Y * 0, 3) + .44 * np.abs(X) ** 1.12; t = smooth(e + 1.8, e - 3.4, Y); return -.45 + t * (.62 + .085 * np.abs(X) ** 1.15 + .16 * nz.fbm(X * .4, Y * .4, 4)) + .03 * t * nz.fbm(X * 2.1, Y * 2.1, 3)
zat = lambda x, y: bank(np.asarray(x, np.float32), np.asarray(y, np.float32))
em = Mat("earth"); p = em.geo(); g = em.noise(3.5, 8, .65, p); em.aov(sway=0., shine=0.); em = em.done(em.principled(em.ramp(g, [(.32, (.030, .034, .012)), (.6, (.085, .095, .026)), (.75, (.16, .13, .045))]), .95, em.bump(g, .7, .05), spec=.1)); fan("bank", 1.0, 30, (3.4, .95), 420, 200, bank, em, FG, -.08)
gm = grass_mat("meadow", (.026, .044, .012), (.20, .245, .050), (.50, .36, .10), .42); tf = add_variants("tuft", lambda i: tuft(100 + i, 22, ((.16, .38), (.24, .55), (.34, .72), (.45, .90))[i], (.0045, .005, .0055, .006)[i], .06, .75), gm, 4)
n = 21000; y = 1.8 + 15 * r.random(n) ** 1.6; x = r.uniform(-1, 1, n) * (2.2 + y * .60); z = zat(x, y); k = z > .02; x, y, z = x[k], y[k], z[k]; m = len(x); sx = x / (K * y) + .5; edge = np.clip(np.abs(sx - .5) * 2.35 - .22, 0, 1) if not tall else np.clip(np.abs(sx - .5) * 2.2 - .1, 0, 1); idx = np.clip((edge * 3.2 + r.normal(0, .7, m)), 0, 3.99).astype(int); idx = np.where(edge < .25, 0, idx)
scatter("sward", tf, np.stack([x, y, z - .02], -1), np.stack([r.normal(0, .10, m), r.normal(0, .10, m), r.uniform(0, 6.28, m)], -1), r.uniform(.75, 1.3, m) * (.62 + .5 * edge), idx, FG)
sh = add_variants("seedheads", lambda i: seedhead(150 + i, (1.15, 1.35, .95, 1.25)[i], 5, (.17, .21, .14, .19)[i]), seed_mat("seed"), 4)
n = 1700; y = 2.7 + 8.5 * r.random(n) ** 1.2; side = np.where(r.random(n) < .5, -1, 1); q = np.abs(r.normal(0, .15, n)); x = at(.5 + side * (.60 - q), y); z = zat(x, y); k = (z > .05) & (q < .34) & (nz.fbm(x * .8, y * .8, 3) > -.18); m = k.sum(); scatter("tall", sh, np.stack([x, y, z - .02], -1)[k], np.stack([r.normal(0, .07, m), r.normal(0, .07, m), r.uniform(0, 6.28, m)], -1), (r.uniform(.72, 1.18, n) * (1 - q * 1.5))[k], c=FG)
fl = [("umbel", lambda i: bloom(200 + i, .95, .034, heads=4, stalk=.0026, kind="umbel"), dict(petal_=(.93, .90, .82), stalk=(.13, .19, .05)), 210, 1.), ("poppy", lambda i: bloom(220 + i, .86, .040, heads=3, stalk=.0020, kind="poppy"), dict(petal_=(.95, .36, .040), heart=(.12, .05, .02)), 520, 1.), ("daisy", lambda i: bloom(240 + i, .66, .027, 12, 3), dict(petal_=(.93, .90, .84)), 640, 1.)]
for j, (nm, mk, kw, n, s_) in enumerate(fl):
    c = add_variants("fl_" + nm, mk, bloom_mat("m_" + nm, **kw), 3); y = 2.6 + 6.5 * r.random(n) ** 1.2; side = np.where(r.random(n) < .5, -1, 1); q = np.abs(r.normal(0, .17, n)); x = at(.5 + side * (.56 - q), y); z = zat(x, y); k = (z > .05) & (q < .36) & (nz.fbm(x * .9 + 20 * j, y * .9, 3) > -.08); m = k.sum(); scatter("s_" + nm, c, np.stack([x, y, z - .01], -1)[k], np.stack([r.normal(0, .10, m), r.normal(0, .10, m), r.uniform(0, 6.28, m)], -1), (r.uniform(.8, 1.2, n) * (1 - q * 1.1))[k], c=FG)

# ── a jetty on the right; its boat is out on the lake ──
wm = Mat("plank"); p = wm.n("ShaderNodeTexCoord").outputs["Object"]; mp = wm.n("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1.2, 14, 14); wm.l(p, mp.inputs[0]); g = wm.noise(2.4, 8, .65, mp.outputs[0]); wm.aov(sway=0., shine=0.); wm = wm.done(wm.principled(wm.ramp(g, [(.3, (.060, .046, .036)), (.62, (.24, .185, .135))]), .75, wm.bump(g, .5, .02), spec=.3))
def box(x0, x1, y0, y1, z0, z1): return np.array([[x, y, z] for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]), np.array([[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]])
jy = 15.5 if not tall else 17; x1, x0 = at(1.10, jy), at(.872, jy) if not tall else at(.62, jy); parts = []; x = x0; q = R(9)
while x < x1: parts.append(box(x, x + .165, jy - .72 + q.normal(0, .02), jy + .72 + q.normal(0, .02), .50 + q.normal(0, .006), .545)); x += .18
for yy in (jy - .55, jy + .55): parts.append(box(x0 + .05, x1, yy - .05, yy + .05, .36, .50))
for px in np.arange(x0 + .25, x1, 2.1):
    for yy, hh in ((jy - .62, .62), (jy + .62, .98)): parts.append(tube([[px, yy, -.8], [px + .01, yy, hh]], [.085, .078], 10))
v, f, _ = join(parts); obj("jetty", mesh("jetty", v, f, wm, False), BG)
# the boat with someone at the oars, seen against the light
by = 62 if not tall else 80; bx = at(.900, by) if not tall else at(.70, by); hd = math.radians(74); place(boat(), (bx, by, .17), (0, 0, hd), 1.15, BG)
pm = Mat("person"); pm.aov(sway=0., shine=0.); pm = pm.done(pm.principled((.055, .050, .060), .9)); hm = Mat("hat"); hm.aov(sway=0., shine=0.); hm = hm.done(hm.principled((.55, .40, .20), .9)); man = coll("rower", hide=True); T = lambda pts, rr, k=10: tube(np.array(pts, float), rr, k)
body = [T([(0, -.05, .06), (0, .00, .30), (0, .07, .56), (0, .10, .68)], [.17, .165, .185, .07]), T([(0, .10, .66), (0, .12, .78)], [.055, .05]), T([(0, .12, .74), (0, .12, .80), (0, .13, .87), (0, .13, .94), (0, .13, .97)], [.05, .095, .105, .075, .01]), T([(.17, .07, .58), (.27, -.12, .40), (.30, -.36, .42)], [.055, .045, .035]), T([(-.17, .07, .58), (-.27, -.12, .40), (-.30, -.36, .42)], [.055, .045, .035])]; v, f, _ = join(body); obj("man", mesh("man", v, f, pm), man)
v, f = T([(0, .13, .895), (0, .13, .90), (0, .13, .905), (0, .13, .96), (0, .13, 1.0)], [.01, .235, .23, .115, .09], 20); obj("hat", mesh("hat", v, f, hm), man)
for s in (-1, 1): v, f = T([(s * .28, -.36, .42), (s * .66, -.22, .26), (s * 2.0, .12, -.10), (s * 2.35, .20, -.18)], [.018, .018, .022, .055], 7); obj("oar", mesh("oar", v, f, wm), man)
place(man, (bx, by, .22), (0, 0, hd), 1.15, BG)

# ── headland on the left, low woods and hazy hills around the lake ──
lake = water("lake", -3000, 3000, 2, 2600, BG, (.006, .040, .048), .045, (.30, .10, .12), 1., wind=.25)
rk = Mat("rock"); p = rk.geo(); g = rk.noise(.35, 9, .66, p); f = rk.ramp(rk.math("ADD", rk.up(), rk.math("MULTIPLY", rk.math("SUBTRACT", g, .5), .8)), [(.60, (0, 0, 0)), (.80, (1, 1, 1))]); rk.aov(sway=0., shine=0.); rk = rk.done(rk.principled(rk.mix(f, rk.ramp(g, [(.3, (.075, .060, .050)), (.7, (.30, .24, .18))]), rk.ramp(g, [(.35, (.055, .080, .022)), (.7, (.17, .19, .055))])), .92, rk.bump(g, .8, .8), spec=.1))
def head(X, Y):
    d = np.maximum((X - at(.205, 150) + 15 * nz.fbm(Y * .03, X * 0 + 3, 3)) / 30, 0) ** 2 + np.maximum((Y - 168) / 26, 0) ** 2 + np.maximum((133 - Y + 7 * nz.fbm(X * .05, Y * 0, 3)) / 11, 0) ** 2; q_ = np.exp(-d * 1.5) * (1 + .7 * nz.fbm(X * .05, Y * .05, 4)); rough = nz.ridged(X * .055, Y * .055, 6); return -2.6 + 6.2 * smooth(.16, .95, q_) + 4.2 * smooth(0, 70, -(X - at(.19, 150))) * q_ + 3.4 * (rough - .25) * smooth(.12, .5, q_)
sheet("headland", -190, 0, 100, 215, 420, 240, head, rk, BG, -.3)
GR = [(0, (.026, .055, .016)), (.4, (.075, .125, .030)), (.75, (.165, .205, .052)), (1, (.33, .32, .10))]; lm = leaf_mat("oak", GR, .3, .45); kinds = []
for i in range(3): c = coll(f"oak{i}", hide=True); forest_tree(80 + i, (12, 14, 11)[i], c, bark_mat(f"ob{i}", (.03, .024, .02), (.12, .095, .075), 4), lm, 620, size=.36, rad=1.0, n=11, trunk=.024, levels=3, first=.35, split=.34, spread=.95, squash=.8); kinds.append(c)
hx = np.array([-.03, .015, .055, .085, .118, .150, .172, .035, .10, .192, -.06, .135, .02, .07, .108, .142, .165, .185, .045, .125]); hy = np.array([150, 158, 146, 160, 150, 156, 146, 172, 174, 150, 146, 170., 141, 139, 141, 143, 152, 143, 150, 140]); hs = np.array([1.25, 1.05, 1.15, .9, 1.15, .85, .66, 1.2, 1.1, .48, 1.2, .95, .62, .5, .55, .5, .8, .36, 1.1, .42])
for i, (sx, y, s_) in enumerate(zip(hx if not tall else hx * 1.4, hy, hs)): xx = at(sx, y); zz = float(head(np.array([xx], np.float32), np.array([y], np.float32))[0]); (place(kinds[i % 3], (xx, y, zz - .4), (0, 0, i * 2.1), s_, BG) if zz > .5 else None)
def far(X, Y): t = (Y - 900 - 160 * nz.fbm(X * .0011, 0 * X, 3)) / 1100; return -4 + smooth(0, .9, t) * (88 + 95 * nz.fbm(X * .0016 + 4, Y * .0016, 5) + .018 * np.abs(X + 200)) + 7 * smooth(0, .04, t)
gn = Mat("green"); p = gn.geo(); g = gn.noise(.02, 9, .64, p); gn.aov(sway=0., shine=0.); gn = gn.done(gn.principled(gn.ramp(g, [(.35, (.045, .080, .024)), (.62, (.115, .150, .045)), (.76, (.27, .25, .10))]), .95, gn.bump(gn.noise(.10, 7, .7, p), .8, 5.), spec=.05)); sheet("far", -3000, 3000, 720, 2300, 520, 180, far, gn, BG, -.4)
n = 5200; X = r.uniform(-1700, 1700, n); Y = 880 + 920 * r.random(n) ** 1.4; Z = far(X, Y); k = (Z > 1.5) & (nz.fbm(X * .0032, Y * .004 + 9, 4) > .0); X, Y, Z = X[k], Y[k], Z[k]
for x, y, z, a, s_, v_ in zip(X, Y, Z, r.uniform(0, 6.28, len(X)), r.uniform(1.0, 2.1, len(X)), r.integers(0, 3, len(X))): place(kinds[v_], (x, y, z - 1.), (0, 0, a), s_, BG)
def ridge(seed, y0, d, h0, f, tilt=0.): q_ = Noise(seed); return lambda X, Y: np.sin(np.clip((Y - y0) / d, 0, 1) * np.pi) ** .7 * h0 * (.62 + .85 * q_.fbm(X * f + 3, Y * f, 5) + tilt * X / 1000) - 2
hz = Mat("ridge"); hz.aov(sway=0., shine=0.); hz = hz.done(hz.principled(hz.ramp(hz.noise(.004, 8, .6, hz.geo()), [(.35, (.075, .115, .085)), (.7, (.20, .22, .14))]), .95))
for sd, y0, d, h0, f_, tl in ((61, 2600, 1200, 330, .0011, -.10), (62, 4600, 2000, 700, .0007, -.08)): sheet(f"r{sd}", -5200, 5200, y0, y0 + d, 420, 90, ridge(sd, y0, d, h0, f_, tl), hz, BG)
def mount(X, Y): u, v = X / 1000, Y / 1000; d = np.hypot((u + 2.9) * .95 + .7 * nz.fbm(u * .4 + 5, v * .4, 3), (v - 10.4) * .8); return (1950 * np.clip(1 - d / 4.9, 0, 1) ** 1.35 + 420 * np.exp(-(d / .8) ** 1.5)) * (.62 + .50 * nz.ridged(u * .55, v * .55, 7) + .42 * nz.eroded(u * .62 + 3.1, v * .62 + 1.7, 11)) - 80
mm = Mat("mount"); p = mm.geo(); hgt = mm.math("DIVIDE", mm.xyz(p)[2], 2600.); sn = mm.math("ADD", hgt, mm.math("MULTIPLY", mm.math("SUBTRACT", mm.noise(.0035, 9, .62, p), .5), .5)); mm.aov(sway=0., shine=0.); mm = mm.done(mm.principled(mm.ramp(sn, [(.30, (.13, .15, .13)), (.62, (.24, .22, .21)), (.80, (.80, .80, .84))]), .9)); sheet("mount", -9500, 5000, 7000, 14000, 640, 300, mount, mm, BG)

if night:
    lamp(158, 38, .13, (.50, .72, 1.), 6, "sky"); lamp(SUN[0], 5, .95, (1., .50, .24), 3, "afterglow"); world([(0, (.95, .40, .16)), (.035, (.62, .27, .17)), (.09, (.20, .17, .20)), (.20, (.045, .095, .150)), (.45, (.012, .034, .075)), (1, (.004, .012, .036))], .62, (SUN[0], 0, 16, (1., .46, .16), 1.3))
else:
    lamp(SUN[0], 9, 4.6, (1., .74, .44), 1.0); lamp(150, 48, .50, (.80, .92, 1.), 14, "sky"); world([(0, (1., .78, .50)), (.06, (.98, .82, .62)), (.20, (.58, .80, .86)), (.50, (.22, .56, .78)), (1, (.08, .30, .62))], 1.05, (SUN[0], SUN[1], 30, (1., .74, .40), 2.6))
for part in (("BG",), ("FG",)) if WHICH == "both" else ((WHICH.upper(),),): render(f"{OUT}_{part[0].lower()}", W, H_, SPP, part)
