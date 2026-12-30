"""SPRING SHORE: a weeping cherry over the thawed lake. blender -b -P spring.py -- <day|night> <w> <h> <spp> <out> [bg|fg|both]"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from flora import *
mode, W, H_, SPP, OUT, WHICH = (sys.argv[sys.argv.index("--") + 1:] + ["both"])[:6]; W, H_, SPP = int(W), int(H_), int(SPP); tall = H_ > W; night = mode == "night"
reset(); BG, FG = coll("BG"), coll("FG"); nz = Noise(33); r = R(18); FOV = 54 if not tall else 33; K = 2 * math.tan(math.radians(FOV / 2)); AR = H_ / W
at = lambda sx, y: (sx - .5) * K * y                        # picture x -> metres at distance y
up_ = lambda sv, y: 1.7 + (.60 - sv) * K * AR * y           # picture y -> metres at distance y
camera(1.7, FOV, .60, W / H_)

# ── the near bank: young grass, small flowers, a mooring post ──
def bank(X, Y): e = 7.6 + 1.5 * nz.fbm(X * .15, Y * 0, 3) + .20 * np.abs(X + .4) ** 1.18; t = smooth(e + 2.2, e - 3.8, Y); return -.50 + t * (.72 + .040 * np.abs(X) ** 1.25 + .62 * smooth(1.5, 3.4, np.abs(X) - .16 * Y) + .20 * nz.fbm(X * .4, Y * .4, 4)) + .03 * t * nz.fbm(X * 2.1, Y * 2.1, 3)
zat = lambda x, y: bank(np.asarray(x, np.float32), np.asarray(y, np.float32))
em = Mat("earth"); p = em.geo(); g = em.noise(3.5, 8, .65, p); em.aov(sway=0., shine=0.); em = em.done(em.principled(em.ramp(g, [(.32, (.030, .042, .014)), (.55, (.070, .105, .030)), (.72, (.13, .15, .05))]), .9, em.bump(g, .7, .05), spec=.1)); fan("bank", 1.0, 34, (3.4, .95), 460, 220, bank, em, FG, -.08)
gt, gd = (.19, .33, .085), (.40, .40, .16)
tf = add_variants("tuft", lambda i: tuft(100 + i, 24, ((.10, .24), (.14, .32), (.18, .42), (.08, .18))[i], .0042, .055, .7), grass_mat("grass", (.028, .058, .020), gt, gd, .22), 4)
n = 26000; y = 1.7 + 17 * r.random(n) ** 1.55; x = r.uniform(-1, 1, n) * (2.2 + y * .60); z = zat(x, y); k = (z > .015) & (nz.fbm(x * .9 + 7, y * .9, 3) > -.42); x, y, z = x[k], y[k], z[k]; m = len(x)
lt = add_variants("tall", lambda i: tuft(140 + i, 20, (.34, .66), .0062, .05, .60), bpy.data.materials["grass"], 3); q_ = np.random.default_rng(5); nn_ = 900; yy = 2.6 + 5.6 * q_.random(nn_); sd_ = np.where(q_.random(nn_) < .5, -1, 1); xx = at(.5 + sd_ * (.56 - np.abs(q_.normal(0, .11, nn_))), yy); scatter("corner", lt, np.stack([xx, yy, zat(xx, yy) - .02], -1), np.stack([q_.normal(0, .1, nn_), q_.normal(0, .1, nn_), q_.uniform(0, 6.28, nn_)], -1), q_.uniform(.7, 1.2, nn_), c=FG)
scatter("sward", tf, np.stack([x, y, z - .015], -1), np.stack([r.normal(0, .10, m), r.normal(0, .10, m), r.uniform(0, 6.28, m)], -1), r.uniform(.7, 1.35, m) * (.78 + .035 * y), c=FG)
fl = [("white", lambda i: bloom(200 + i, .34, .021, 11, 3), dict(petal_=(.92, .90, .92))), ("violet", lambda i: bloom(220 + i, .44, .024, 5, 4), dict(petal_=(.33, .19, .74), heart=(.88, .78, .42))), ("cream", lambda i: bloom(240 + i, .46, .032, 6, 2), dict(petal_=(.95, .88, .62), heart=(.93, .52, .06)))]
for j, (nm, mk, kw) in enumerate(fl):
    c = add_variants("fl_" + nm, mk, bloom_mat("m_" + nm, **kw), 3); n = (1500, 1000, 560)[j]; y = 2.5 + 8 * r.random(n) ** 1.25; side = np.where(r.random(n) < .5, -1, 1); x = at(.5 + side * (.54 - np.abs(r.normal(0, (.17, .12, .11)[j], n))), y); z = zat(x, y); k = (z > .05) & (nz.fbm(x * 1.1 + 20 * j, y * 1.1, 3) > -.02); m = k.sum(); scatter("s_" + nm, c, np.stack([x, y, z - .01], -1)[k], np.stack([r.normal(0, .15, m), r.normal(0, .15, m), r.uniform(0, 6.28, m)], -1), r.uniform(.8, 1.3, m), c=FG)
# the boat, tied to a post in the shallows
by = 17.5 if not tall else 17; bx = at(.905, by) if not tall else at(.78, by); HD = 52; place(boat(), (bx, by, .17), (0, math.radians(1.5), math.radians(HD)), 1.10, FG)
pm = bark_mat("post", (.05, .040, .034), (.17, .135, .11), 9, .6); py = by - 3.0; px = at(.972, py) if not tall else at(.93, py); v, f = tube([[px, py, -.6], [px + .01, py, .3], [px + .03, py, .95]], [.075, .070, .062], 14); obj("post", mesh("post", v, f, pm), FG)
t = np.linspace(0, 1, 24)[:, None]; ca, sa = math.cos(math.radians(HD + 90)), math.sin(math.radians(HD + 90)); stern = np.array([bx - 1.8 * ca, by - 1.8 * sa, .44]); a_ = stern; b_ = np.array([px + .03, py, .80]); rope = a_ + (b_ - a_) * t - np.array([0, 0, 1]) * (np.sin(np.pi * t) * .20); rm = Mat("rope"); rm.aov(sway=0., shine=0.); rm = rm.done(rm.principled((.42, .34, .22), .9)); obj("rope", mesh("rope", *tube(rope, [.011] * 24, 5), rm), FG)

# ── the cherry: a leaning trunk at the left edge, limbs arching over, blossom hanging in strands ──
bm = bark_mat("cherry", (.020, .014, .016), (.105, .074, .070), 6, .9, .15); segs, hang = [], []
def limb(P0, P1, P2, r0, r1, n=26, seed=0, wob=.07):
    q = R(seed); t = np.linspace(0, 1, n)[:, None]; P = (1 - t) ** 2 * P0 + 2 * t * (1 - t) * P1 + t * t * P2; w = np.cumsum(q.normal(0, wob, (n, 3)), 0) / 3; w -= w[0]; P = P + w * [1, .6, .6]; segs.append((P, np.linspace(r0, r1, n), 1)); return P
A = lambda sx, sv, y: np.array([at(sx, y), y, up_(sv, y)])
if not tall:
    tr = limb(A(-.035, .98, 6.4), A(-.045, .45, 6.6), A(.035, -.03, 6.8), .27, .19, seed=1, wob=.035); L = [limb(tr[-1], A(.17, -.17, 6.6), A(.43, -.035, 6.0), .15, .030, seed=2), limb(tr[-3], A(.10, -.12, 5.3), A(.27, -.015, 4.6), .10, .022, seed=3), limb(tr[17], A(.06, .06, 7.4), A(.185, -.02, 8.2), .085, .020, seed=4), limb(A(1.10, .02, 6.4), A(.94, -.15, 6.4), A(.70, -.035, 6.2), .13, .026, seed=5), limb(A(1.08, .05, 5.0), A(.99, -.09, 4.9), A(.845, -.010, 4.9), .085, .020, seed=6)]
    SPEC = [(0, 34, (.10, 1.), (.10, .40)), (1, 20, (.10, 1.), (.10, .42)), (2, 16, (.2, 1.), (.16, .46)), (3, 26, (.05, .85), (.08, .30)), (4, 18, (.05, 1.), (.08, .30))]
else:
    tr = limb(A(-.10, .95, 7.4), A(-.10, .45, 7.4), A(.02, -.02, 7.4), .27, .19, seed=1, wob=.035); L = [limb(tr[-1], A(.30, -.10, 6.6), A(.78, -.02, 6.4), .15, .030, seed=2), limb(tr[-3], A(.2, -.06, 5.4), A(.5, -.01, 5.0), .10, .022, seed=3), limb(A(1.2, .0, 6.4), A(1.0, -.09, 6.4), A(.70, -.02, 6.2), .13, .026, seed=5)]; SPEC = [(0, 24, (.05, 1.), (.05, .22)), (1, 14, (.05, 1.), (.05, .26)), (2, 16, (.05, .9), (.05, .20))]
q = R(77); PTS, ROT, SC = [], [], []
def strand(p, ln, y0):
    """A hanging twig with blossom getting thicker towards its end."""
    n = max(8, int(ln / .10)); t = np.linspace(0, 1, n)[:, None]; dr = q.normal(0, .16, 2); P = p + np.concatenate([dr[0] * t ** 1.4 + .035 * np.sin(t * q.uniform(3, 7) + q.random() * 6), dr[1] * t ** 1.4, -t], 1) * [ln, ln, ln]; segs.append((P, np.linspace(.0075, .0022, n), 3)); c = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); s = 0.04
    while s < c[-1]:
        u = s / c[-1]; dens = .45 + .55 * u
        if q.random() < dens: PTS.append([np.interp(s, c, P[:, j]) + q.normal(0, .010) for j in range(3)]); ROT.append([q.normal(0, .5), q.normal(0, .5), q.uniform(0, 6.28)]); SC.append(q.uniform(.72, 1.12) * (.72 + .36 * math.sin(math.pi * min(1, u * .86 + .10))))
        s += q.uniform(.030, .058)
for i, cnt, (u0, u1), (l0, l1) in SPEC:
    P = L[i]; ts = np.linspace(u0, u1, cnt) + q.normal(0, .012, cnt)
    for t_ in ts:
        j = float(np.clip(t_, 0, 1)) * (len(P) - 1); a, b = int(j), min(len(P) - 1, int(j) + 1); p0 = P[a] + (P[b] - P[a]) * (j - a) + [q.normal(0, .10), q.normal(0, .22), 0]; sx = p0[0] / (K * p0[1]) + .5; edge = np.interp(sx, [0, .06, .20, .32, .5, .68, .80, .92, 1.], [1.15, 1.15, .95, .42, .26, .30, .62, 1.05, 1.1]) if not tall else np.interp(sx, [0, .2, .5, .8, 1], [1.2, .9, .5, .8, 1.1]); strand(p0, (q.uniform(l0, l1) * edge + max(0, .0)) * K * AR * p0[1], p0[1])
    for t_ in np.linspace(.0, 1, int(cnt * 1.9)):   # blossom sitting on the limb itself
        j = t_ * (len(P) - 1); a = int(j); PTS.append(P[a] + q.normal(0, .07, 3)); ROT.append(list(q.uniform(-1, 1, 3) * [.8, .8, 3])); SC.append(q.uniform(.85, 1.25))
segs = [(P, rd, 1) for P, rd, _ in segs]; big = [s for s in segs if s[1][0] > .012]; small = [s for s in segs if s[1][0] <= .012]; obj("cherry", mesh("cherry", *tree_mesh(big, (14, 14, 8), 1.), bm), FG); obj("twigs", mesh("twigs", *join([tube(P, rd, 4) for P, rd, _ in small])[:2], bark_mat("twig", (.05, .030, .026), (.13, .085, .07), 8, .4, 1.)), FG)
bl = add_variants("blossom", lambda i: blossom_cluster(300 + i, (9, 11, 8, 10, 7, 9)[i], .040, .0235, 3, (1, 0, 2, 0, 1, 1)[i], i % 2 == 1), blossom_mat("sakura"), 6); PTS, ROT, SC = map(np.array, (PTS, ROT, SC)); scatter("sakura", bl, PTS, ROT, SC, c=FG); print("LOG blossoms", len(PTS))

# ── across the water: cherry trees and fresh green woods on sage slopes ──
def far(X, Y): t = (Y - 150 - 30 * nz.fbm(X * .005, 0 * X, 3)) / 520; return -3 + smooth(0, .85, t) * (54 + 40 * nz.fbm(X * .0052, Y * .0052, 4) - .055 * (X - 60) * (np.abs(X) < 1e9)) + 4.2 * smooth(0, .05, t)
sg = Mat("slope"); p = sg.geo(); g = sg.noise(.05, 8, .62, p); sg.aov(sway=0., shine=0.); sg = sg.done(sg.principled(sg.ramp(g, [(.35, (.105, .150, .090)), (.60, (.215, .275, .160)), (.74, (.33, .36, .23))]), .95, sg.bump(sg.noise(.5, 6, .65, p), .5, 1.2), spec=.05)); sheet("slopes", -760, 760, 112, 760, 420, 180, far, sg, BG, -.4)
water("lake", -1400, 1400, 2, 420, BG, (.012, .030, .034), .03, (.18, .06, .1), 1.)
pinks = [(0, (.60, .22, .32)), (.35, (.82, .42, .53)), (.7, (.93, .66, .73)), (1, (.97, .84, .87))]; greens = [(0, (.050, .110, .035)), (.4, (.13, .23, .070)), (.75, (.25, .36, .12)), (1, (.40, .47, .19))]
kinds = []
for nm, st, sd in (("pk", pinks, 60), ("gr", greens, 70)):
    lm = leaf_mat("lm" + nm, st, .3, .5)
    for i in range(3): c = coll(f"{nm}{i}", hide=True); forest_tree(sd + i, (11, 13, 15)[i], c, bark_mat(f"bk{nm}{i}", (.04, .03, .03), (.14, .11, .10), 4), lm, 380, size=.40, rad=1.05, n=10, trunk=.020, levels=3, first=.28, split=.32, spread=.85); kinds.append(c)
n = 4200; X = r.uniform(-640, 640, n); Y = 156 + 500 * r.random(n) ** 1.30; Z = far(X, Y); shore = np.exp(-np.maximum(Z, 0) / 9); pk = r.random(n) < (.18 + .62 * shore) * (nz.fbm(X * .012 + 3, Y * .012, 3) > -.10); k = (Z > .3) & ((nz.fbm(X * .009, Y * .011 + 9, 4) > .02) | (pk & (r.random(n) < .42)))
for x, y, z, a, s_, p_, v_ in zip(X[k], Y[k], Z[k], r.uniform(0, 6.28, k.sum()), r.uniform(.6, 1.25, k.sum()), pk[k], r.integers(0, 3, k.sum())): place(kinds[int(v_) + (0 if p_ else 3)], (x, y, z - .3), (0, 0, a), s_, BG)
# a few cherries on points of land nearer by, so the gutters have a middle distance
for sx, y, v_, s_ in ([(.075, 66, 1, .95), (.012, 52, 2, 1.0), (.128, 92, 0, .85), (.94, 88, 1, 1.0), (1.0, 70, 5, 1.1), (.885, 118, 2, .9), (.16, 124, 2, .95)] if not tall else [(.06, 70, 1, 1.), (.94, 84, 2, 1.), (.2, 120, 0, .9)]): place(kinds[v_], (at(sx, y), y, .2), (0, 0, y), s_, BG)
def spit(X, Y):
    l = lambda cx, cy, a, b: np.exp(-((X - cx) / a) ** 2 - ((Y - cy) / b) ** 2); return -.9 + 2.0 * (l(at(-.02, 60), 60, 13, 22) + l(at(.10, 98), 98, 15, 13) + l(at(1.02, 76), 76, 15, 22) + l(at(.915, 112), 112, 15, 12)) + .25 * nz.fbm(X * .12, Y * .12, 4)
sheet("spit", -130, 130, 30, 150, 300, 160, spit, sg, BG, -.3)
# lavender ridges and the same mountain, further round the lake than in winter
def ridge(seed, y0, d, h0, f):
    q_ = Noise(seed); return lambda X, Y: np.sin(np.clip((Y - y0) / d, 0, 1) * np.pi) ** .7 * h0 * (.62 + .85 * q_.fbm(X * f + 3, Y * f, 5)) - 2
hz = Mat("ridge"); hz.aov(sway=0., shine=0.); hz = hz.done(hz.principled(hz.ramp(hz.noise(.004, 8, .6, hz.geo()), [(.35, (.10, .15, .11)), (.7, (.22, .25, .19))]), .95))
for sd, y0, d, h0, f_ in ((51, 1500, 900, 250, .0016), (52, 3200, 1500, 560, .0009)): sheet(f"r{sd}", -4200, 4200, y0, y0 + d, 420, 90, ridge(sd, y0, d, h0, f_), hz, BG)
wz = Noise(4)
def mount(X, Y):   # the winter peak itself, seen from further round the lake
    u, v = X / 1000 - 6.05, Y / 1000; w1, w2 = wz.fbm(u * .35 + 5, v * .35, 3), wz.fbm(u * .35 - 8, v * .35 + 3, 3); d = np.hypot((u + 3.42) * .92 + w1 * .9, (v - 9.2) * .8 + w2 * .9); h = 2300 * np.clip(1 - d / 4.8, 0, 1) ** 1.25 + 620 * np.exp(-(d / .85) ** 1.5) + 900 * np.exp(-(((u + 7.6) / 1.9) ** 2 + ((v - 10.4) / 1.6) ** 2)) + 760 * np.exp(-(((u + 9.6) / 1.8) ** 2 + ((v - 10.6) / 1.6) ** 2))
    return (h * (.62 + .50 * wz.ridged(u * .55 + w1 * .5, v * .55 + w2 * .5, 7) + .42 * wz.eroded(u * .62 + 3.1, v * .62 + 1.7, 11)) - 90) * .86
mm = Mat("mount"); p = mm.geo(); hgt = mm.math("DIVIDE", mm.xyz(p)[2], 2600.); sn = mm.math("ADD", hgt, mm.math("ADD", mm.math("MULTIPLY", mm.math("SUBTRACT", mm.up(), .7), .9), mm.math("MULTIPLY", mm.math("SUBTRACT", mm.noise(.0035, 9, .62, p), .5), .5))); mm.aov(sway=0., shine=0.); mm = mm.done(mm.principled(mm.ramp(sn, [(.30, (.13, .12, .14)), (.46, (.86, .88, .94))]), .85)); sheet("mount", -8500, 8500, 5600, 13500, 860, 400, mount, mm, BG)
# fallen petals: on the grass and drifting on the lake
pc = coll("petals", hide=True); pmt = Mat("fallen"); pmt.aov(sway=0., shine=0.); pmt = pmt.done(pmt.leaf(pmt.mix(pmt.rand(), (.95, .72, .79), (.97, .86, .90)), .35))
for i in range(3): v, f, _ = petal(); v = v - [.5, 0, 0]; v[:, 2] *= .5 + i * .5; obj(f"pt{i}", mesh(f"pt{i}", v * .022, f, pmt), pc)
n = 5200; y = 1.8 + 11 * r.random(n) ** 1.4; x = r.uniform(-1, 1, n) * (2 + y * .6); z = zat(x, y); k = z > .01; scatter("onland", pc, np.stack([x, y, z + r.uniform(.03, .16, n)], -1)[k], np.stack([r.normal(0, .6, n), r.normal(0, .6, n), r.uniform(0, 6.28, n)], -1)[k], r.uniform(.8, 1.3, n)[k], c=FG)
n = 9000; y = r.uniform(8, 60, n); x = at(r.uniform(-.02, 1.02, n), y); z = zat(x, y); k = (z < -.02) & (Noise(3).fbm(x * .20 + y * .05, y * .085, 4) > .10); scatter("afloat", pc, np.stack([x, y, 0 * y + .005], -1)[k], np.stack([r.normal(0, .05, n), r.normal(0, .05, n), r.uniform(0, 6.28, n)], -1)[k], (r.uniform(1., 1.9, n) * (1 + y * .02))[k], c=BG)

SUN = (-20.7, 5.5) if not tall else (-9, 8)
if night:
    lamp(142, 42, .34, (.62, .66, 1.), 4, "moonwash"); lamp(-24, 9, .55, (1., .56, .62), 3, "afterglow"); world([(0, (.40, .22, .30)), (.05, (.26, .17, .33)), (.16, (.105, .092, .25)), (.45, (.036, .038, .135)), (1, (.012, .014, .062))], .75, (SUN[0], 1, 18, (1., .46, .42), .55)); lantern(FG, (bx + .95 * ca, by + .95 * sa, .62), 9., 7.)
else:
    lamp(SUN[0] - 4, 15, 3.4, (1., .84, .70), 1.5); lamp(120, 45, .55, (.92, .90, 1.), 12, "sky"); world([(0, (1., .84, .76)), (.10, (.95, .86, .86)), (.40, (.70, .76, .90)), (1, (.48, .60, .84))], 1.1, (SUN[0], SUN[1], 24, (1., .80, .62), 1.8))
for part in (("BG",), ("FG",)) if WHICH == "both" else ((WHICH.upper(),),): render(f"{OUT}_{part[0].lower()}", W, H_, SPP, part)
