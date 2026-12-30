"""AUTUMN SHORE: copper wood, misty bay. blender -b -P autumn.py -- <day|night> <w> <h> <spp> <out> [bg|fg|both]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from land import *
mode, W, H_, SPP, OUT, WHICH = (sys.argv[sys.argv.index("--") + 1:] + ["both"])[:6]; W, H_, SPP = int(W), int(H_), int(SPP); tall = H_ > W; night = mode == "night"
reset(); BG, FG = coll("BG"), coll("FG"); nz = Noise(21); r = R(8); FOV = 54 if not tall else 33; K = 2 * math.tan(math.radians(FOV / 2)); at = lambda sx, y: (sx - .5) * K * y
camera(1.7, FOV, .60, W / H_)
CU = [(0, (.115, .018, .012)), (.22, (.26, .045, .014)), (.45, (.48, .125, .018)), (.68, (.62, .245, .030)), (1, (.72, .42, .075))]
bark, lm = bark_mat("bark", (.030, .022, .018), (.115, .088, .070), 4.5, .9), leaf_mat("copper", CU)
# ground: a bank dropping to the water, and the far side of the bay
def bank(X, Y): t = smooth(11.8 + 1.8 * nz.fbm(X * .12, Y * 0, 3), 4.6, Y - .16 * np.abs(X) ** 1.15); return -.55 + t * (.78 + .050 * np.abs(X) ** 1.2 + .22 * nz.fbm(X * .35, Y * .35, 4)) + .05 * t * nz.fbm(X * 1.7, Y * 1.7, 3)
zat = lambda x, y: bank(np.asarray(x, np.float32), np.asarray(y, np.float32))
gm = Mat("floor"); p = gm.geo(); g = gm.noise(5.5, 9, .72, p); g2 = gm.noise(.7, 5, .6, p); col = gm.mix(gm.ramp(g2, [(.35, (0, 0, 0)), (.65, (1, 1, 1))]), gm.ramp(g, [(.30, (.035, .016, .010)), (.48, (.16, .050, .016)), (.62, (.32, .115, .028)), (.75, (.46, .22, .05))]), gm.ramp(g, [(.32, (.028, .018, .012)), (.62, (.11, .055, .024)), (.75, (.26, .11, .03))])); gm.aov(sway=0., shine=0.); gm = gm.done(gm.principled(col, .88, gm.bump(g, .9, .06), spec=.15)); fan("bank", 1.1, 60, (4, .95), 560, 260, bank, gm, FG, -.10)
def far(X, Y): t = (Y - 150 - 26 * nz.fbm(X * .006, 0 * X, 3) - .00022 * X * X * -1) / 420; return -3 + smooth(0, .75, t) * (46 + 34 * nz.fbm(X * .0065, Y * .0065, 4) + .035 * np.abs(X - 30)) + 4.5 * smooth(0, .06, t)
sheet("far", -620, 620, 118, 620, 420, 170, far, gm, BG, -.4)
water("bay", -700, 700, 2, 330, BG, (.012, .010, .008), .035, (.22, .06, .1), 1.)
# the same mountain as the winter shore, seen from the other side
def mount(X, Y): u, v = X / 1000, Y / 1000; d = np.hypot(u - 1.1 + .5 * nz.fbm(u * .5, v * .5, 3), (v - 8.6) * .8); return (2050 * np.clip(1 - d / 4.6, 0, 1) ** 1.3 + 420 * np.exp(-((u + 3.6) / 2) ** 2)) * (.62 + .5 * nz.ridged(u * .6, v * .6, 6) + .35 * nz.eroded(u * .7, v * .7, 9)) - 60
mm = Mat("mount"); mm.aov(sway=0., shine=0.); mm = mm.done(mm.principled(mm.ramp(mm.up(), [(.55, (.10, .075, .07)), (.72, (.30, .20, .15))]), .9)); sheet("mount", -7000, 7000, 6400, 11000, 420, 160, mount, mm, BG)
# woods
src = [coll(f"tree{i}", hide=True) for i in range(4)]
for i, (h, cl) in enumerate(((17, 1500), (20, 1700), (14, 1300), (18, 1500))): forest_tree(40 + i, h, src[i], bark, lm, cl, size=.17, rad=.55, n=20, trunk=.0155, first=.50, split=.52, levels=4)
puff = coll("puff", hide=True)
for i in range(3): forest_tree(60 + i, 15, puff, bark, lm, 340, size=.46, rad=1.1, n=9, trunk=.017, levels=3, first=.3, split=.34, spread=.75)
n = 1500; X = r.uniform(-560, 560, n); Y = 156 + 430 * r.random(n) ** 1.25; Z = far(X, Y); k = Z > .4; X, Y, Z = X[k], Y[k], Z[k]; m = len(X)
for j in range(3):
    c1 = coll(f"pf{j}", hide=True)
    for o in list(puff.objects):
        if o.name.startswith(("w%d" % (60 + j), "l%d" % (60 + j))): c1.objects.link(o)
    s_ = np.arange(m) % 3 == j
    for x, y, z, a, q in zip(X[s_], Y[s_], Z[s_], r.uniform(0, 6.28, m), r.uniform(.65, 1.25, m)): place(c1, (x, y, z - .3), (0, 0, a), q, BG)
T = [(-.03, 26, 0, 1.), (.075, 34, 1, .9), (.15, 52, 2, 1.), (.02, 58, 3, 1.1), (.215, 78, 0, .9), (.985, 30, 1, 1.), (.915, 44, 2, 1.), (.83, 74, 3, .9), (1.06, 24, 3, .95), (.875, 98, 1, 1.), (.265, 104, 2, .8), (.96, 66, 0, 1.1)] if not tall else [(-.1, 26, 0, 1.), (.10, 40, 1, .9), (.0, 60, 3, 1.), (1.05, 30, 1, 1.), (.92, 48, 2, 1.), (.84, 86, 3, .9), (.2, 90, 2, .8)]
for i, (sx, y, v, q) in enumerate(T): x = at(sx, y); zz = float(zat(x, min(y, 58))) if y < 60 else 0.; place(src[v], (x, y, max(zz, -.05) - .25 + .03 * max(0, y - 60)), (0, 0, i * 1.7), q, BG)
# near trunks: big, close, rough
def big_trunk(name, sx, y, rad, seed, lean=(0, 0), h=11):
    q = R(seed); zz = np.linspace(-.4, h, 90); x0 = at(sx, y); a = np.linspace(0, 6.283, 72, endpoint=False); nn = Noise(seed); w = np.stack([x0 + lean[0] * zz + .10 * np.sin(zz * .45 + q.random() * 6), y + lean[1] * zz + .06 * np.sin(zz * .5), zz], -1); rr = rad * (1 - .032 * zz) + rad * (.62 if y < 12 else .22) * np.exp(-np.maximum(zz, -.2) * 2.4); A, Z = np.meshgrid(a, zz); flute = 1 + .055 * np.cos(A * 5 + q.random() * 6 + .3 * Z) * np.exp(-Z * .4) + .045 * nn.fbm(np.cos(A) * 1.6 + Z * .25, np.sin(A) * 1.6 + Z * .1, 4) * 2 + (.16 if y < 12 else .05) * np.exp(-np.maximum(Z, 0) * 2.2) * np.cos(A * 4 + seed)
    v = np.stack([w[:, 0:1] + rr[:, None] * flute * np.cos(A), w[:, 1:2] + rr[:, None] * flute * np.sin(A), Z + float(zat(x0, y)) - (0 if y < 12 else .15)], -1); i = np.arange(90 * 72).reshape(90, 72); j = np.roll(i, -1, 1); obj(name, mesh(name, v, np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4), bark), FG)
for a in ([("t1", .012, 7.4, .33, 3, (.010, 0)), ("t2", .186, 16.0, .20, 4, (-.016, 0)), ("t3", 1.004, 8.0, .34, 5, (-.022, 0)), ("t4", .884, 17.5, .20, 6, (.026, 0)), ("t5", .098, 23, .17, 7, (.018, 0)), ("t6", .950, 25, .19, 9, (-.012, 0))] if not tall else [("t1", .02, 8, .34, 3, (.012, 0)), ("t3", 1.0, 9, .36, 5, (-.02, 0)), ("t2", .17, 19, .22, 4, (-.018, 0)), ("t4", .86, 24, .22, 6, (.03, 0))]): big_trunk(*a)
# boughs reaching in from the top corners, close enough to read each leaf
bl = leaf_mat("copper_near", CU, 1., .55, boost=1.35)
def bough(name, start, d, L, seed, clusters, size=.085, rad=.20, kind="maple", n=13):
    q = R(seed); segs, tips = [], []
    def limb(p, dv, ln, rd, lv):
        P = [p]; v = dv / np.linalg.norm(dv)
        for i in range(8): v = v + q.normal(0, .085 + .03 * lv, 3) + np.array([0, 0, -.035 - .02 * lv]); v /= np.linalg.norm(v); P.append(P[-1] + v * ln / 8)
        P = np.array(P); segs.append((P, np.linspace(rd, rd * .35, 9), lv + 1)); tips.extend(P[3:] if lv < 2 else P[1:])
        if lv < 2:
            for i in range(5 if lv == 0 else 4): j = 2 + i + (i > 3); o = np.cross(v, [0, 0, 1.]); o /= np.linalg.norm(o); sgn = 1 if i % 2 else -1; limb(P[min(j, 8)], v * .75 + o * sgn * q.uniform(.4, .8) + np.array([0, 0, q.uniform(-.35, .15)]), ln * q.uniform(.38, .55), rd * .42, lv + 1)
    limb(np.array(start, float), np.array(d, float), L, .035, 0); obj(name + "_w", mesh(name + "_w", *tree_mesh(segs, (8, 7, 5, 4), 1.), bark_mat(name + "_b", sway=.7)), FG); tips = np.array(tips); t = tips[q.integers(0, len(tips), clusters)] + q.normal(0, .05, (clusters, 3)) - [0, 0, .06]; kit = [leaf_cluster(80 + k, n, size, rad, kind, .8) for k in range(4)]; V, F, A, o = [], [], [], 0
    for i, p in enumerate(t):
        v, f = kit[i % 4]; a = q.random() * 6.28; ca, sa = math.cos(a), math.sin(a); s = q.uniform(.75, 1.2); v = v * s; V.append(np.stack([v[:, 0] * ca - v[:, 1] * sa, v[:, 0] * sa + v[:, 1] * ca, v[:, 2]], -1) + p); F.append(f + o); o += len(v); A.append(np.repeat(np.clip(q.normal(.55, .16) + q.normal(0, .14, n), 0, 1), len(v) // n))
    obj(name + "_l", mesh(name + "_l", np.concatenate(V), np.concatenate(F), bl, True, {"c": np.concatenate(A)}), FG)
B = [("b1", (at(-.10, 5.2), 5.2, 3.75), (1., .10, -.10), 2.5, 1, 190), ("b2", (at(-.06, 7.5), 7.5, 4.55), (1., -.05, -.02), 3.6, 2, 230), ("b3", (at(1.10, 6.0), 6.0, 3.95), (-1., .15, -.12), 2.5, 3, 190), ("b4", (at(1.06, 9), 9., 5.2), (-1., .1, -.02), 3.6, 4, 200)] if not tall else [("b1", (at(-.25, 5.2), 5.2, 4.7), (1., .10, -.10), 2.0, 1, 170), ("b3", (at(1.25, 6.0), 6.0, 5.1), (-1., .15, -.12), 2.1, 3, 170)]
for b in B: bough(*b)
# leaves on the ground and on the water, the boat pulled up with leaves in it
lf = coll("fallen", hide=True); fm = leaf_mat("fallen", CU, 0., .2)
for i in range(4): v, f = maple_shape() if i % 2 else leaf_shape("beech"); v = v - [.4, 0, 0]; v[:, 2] += .12 * (i + 1) / 2 * v[:, 0] ** 2; obj(f"lf{i}", mesh(f"lf{i}", v * .115, f, fm, True, {"c": np.full(len(v), [.25, .5, .7, .9][i])}), lf)
n = 15000; y = 1.6 + 13 * r.random(n) ** 1.5; x = r.uniform(-1, 1, n) * (2.5 + y * .62); z = zat(x, y); k = z > .0; scatter("litter", lf, np.stack([x, y, z + r.uniform(.004, .03, n)], -1)[k], np.stack([r.normal(0, .5, n), r.normal(0, .5, n), r.uniform(0, 6.28, n)], -1)[k], r.uniform(.6, 1.25, n)[k], c=FG)
n = 420; y = r.uniform(9.5, 30, n); x = at(r.uniform(-.02, 1.02, n), y); z = zat(x, y); k = (z < -.02) & (Noise(3).fbm(x * .3, y * .16, 3) > .02); scatter("afloat", lf, np.stack([x, y, 0 * y + .006], -1)[k], np.stack([r.normal(0, .05, n), r.normal(0, .05, n), r.uniform(0, 6.28, n)], -1)[k], r.uniform(.8, 1.4, n)[k], c=BG)
by = 11.4; bx = at(.138, by) if not tall else at(.25, by); bc = boat(); bz = float(zat(bx, by)); place(bc, (bx, by, bz + .36), (math.radians(-5), math.radians(9), math.radians(-62)), 1.05, FG); q = np.stack([r.normal(0, .30, 90), r.uniform(-1.3, 1.0, 90), r.uniform(-.20, .0, 90)], -1); M = np.array((Matrix.Translation((bx, by, bz + .36)) @ Euler((math.radians(-5), math.radians(9), math.radians(-62))).to_matrix().to_4x4())); scatter("inboat", lf, (q @ M[:3, :3].T) + M[:3, 3], r.normal(0, .5, (90, 3)), r.uniform(.8, 1.2, 90), c=FG)

SUN = (-20.4, 7.3) if not tall else (-9, 11)
if night:
    lamp(SUN[0] - 2, 9, 2.7, (1., .40, .14), 2.5); lamp(150, 50, .045, (.55, .50, 1.), 8, "sky"); world([(0, (.40, .125, .062)), (.07, (.20, .062, .050)), (.22, (.072, .030, .046)), (1, (.013, .009, .024))], .85, (SUN[0], 4, 26, (1., .33, .13), 1.5))
else:
    lamp(SUN[0] - 6, 22, 3.6, (1., .80, .56), 1.2); world([(0, (1., .84, .62)), (.12, (.92, .80, .64)), (.45, (.62, .66, .68)), (1, (.40, .50, .62))], 1.1, (SUN[0], SUN[1], 24, (1., .82, .52), 2.2))
for part in (("BG",), ("FG",)) if WHICH == "both" else ((WHICH.upper(),),): render(f"{OUT}_{part[0].lower()}", W, H_, SPP, part)
