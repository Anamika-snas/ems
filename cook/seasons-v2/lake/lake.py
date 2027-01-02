"""THE LAKE: one place, seen from one spot, all year round.

    blender -b --factory-startup -P lake.py -- <season> <day|night> <width> <height> <samples> <out>

Lays out the landmarks that stay (twin peak, boathouse, jetty, old cherry tree, violet boat) and what changes
(leaves, snow, sky, light). The result is the underpainting: shapes, perspective, light and reflections are
decided here; the paint is put on afterwards (paint.py).

Writes <out>.png. With LAKE_MASKS=1 it writes sheets instead that say where water, leaves, grass and so on are seen.
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from flora import *
from land import sheet, fan, water, leaf_mat

season, mode, W, H_, SPP, OUT = sys.argv[sys.argv.index("--") + 1:][:6]
W, H_, SPP = int(W), int(H_), int(SPP)
tall, night = H_ > W, mode == "night"
winter, spring, summer, autumn = (season == s for s in ("winter", "spring", "summer", "autumn"))

scene = reset()
FAR, NEAR = coll("FAR"), coll("NEAR")
nz, r = Noise(17), R(5)

# ── the view ──────────────────────────────────────────────────────────────────────────────────────────────
EYE = 3.2                                                 # eye height over the water, metres
FOV, AR, HOR, PAN = (50, 9 / 16, .56, 0.) if not tall else (24, H_ / W, .42, .9)
K = 2 * math.tan(math.radians(FOV / 2))
camera(EYE, FOV, HOR, W / H_, pan=PAN)
K0, AR0, HOR0 = 2 * math.tan(math.radians(25)), 9 / 16, .56
at0 = lambda sx, y: (sx - .5) * K0 * y                     # the far land is placed in the wide picture ...
up0 = lambda sv, y: EYE + (HOR0 - sv) * K0 * AR0 * y
at = lambda sx, y: np.tan(math.radians(PAN) + np.arctan((sx - .5) * K)) * y     # ... what is near, in the picture being made:
up_ = lambda sv, y: EYE + (HOR - sv) * K * AR * y                               # seen from a few steps along the shore
sx_ = lambda X, Y: .5 + np.tan(np.arctan(X / np.maximum(Y, .5)) - math.radians(PAN)) / K
spot = lambda wide, upright: upright if tall else wide


def ground(name, a, b, lo=.3, hi=.7, scale=.05, rough=.95, bump=(.5, 1.)):
    m = Mat(name); p = m.geo(); g = m.noise(scale, 8, .62, p); m.aov(sway=0., shine=0.)
    return m.done(m.principled(m.ramp(g, [(lo, a), (hi, b)]), rough, m.bump(m.noise(scale * 9, 6, .65, p), *bump), spec=.05))


def plain(name, c, rough=.8, spec=.2):
    m = Mat(name); m.aov(sway=0., shine=0.)
    return m.done(m.principled(c, rough, spec=spec))


def glow(name, c, power):
    m = Mat(name); e = m.n("ShaderNodeEmission"); e.inputs[0].default_value = (*c, 1); e.inputs[1].default_value = power
    m.aov(sway=0., shine=0.)
    return m.done(e.outputs[0])


# ── the twin peak, and a lower range on the left ──────────────────────────────────────────────────────────
SNOWLINE = {"winter": .05, "spring": .40, "summer": .74, "autumn": .60}[season]


def massif(X, Y):
    u, v = X / 1000, Y / 1000
    w1, w2 = nz.fbm(u * .4 + 5, v * .4, 3), nz.fbm(u * .4 - 8, v * .4 + 3, 3)

    def cone(sx, sv, y, R_, sharp, k=.16, w=.34):
        cx, cz = at0(sx, y) / 1000, up0(sv, y)
        d = np.hypot((u - cx) * 1.0 + w1 * .55, (v - y / 1000) * .75 + w2 * .55)
        return cz * (np.clip(1 - d / R_, 0, 1) ** 1.05 * (1 - k) + k * np.exp(-(d / w) ** sharp))

    parts = [cone(.606, -.02, 9000, 4.1, 1.0, .46, .95), cone(.530, .175, 9200, 3.2, 1.0, .34, .6), cone(.715, .305, 9500, 3.4, 1.4, .16), cone(.85, .345, 9900, 3.6, 1.4, .12), cone(1.03, .31, 9600, 4.0, 1.4, .14),
             cone(.385, .455, 11500, 2.9, 1.4, .05), cone(.24, .430, 11800, 3.2, 1.4, .1), cone(.07, .350, 11000, 4.0, 1.4)]
    h = np.maximum.reduce(parts)
    rg = nz.ridged(u * .95 + w1 * .6, v * .80 + w2 * .6, 8)
    calm = 1 - .55 * smooth(.45, .85, h / 2200)               # the summit keeps a clean outline
    return h * (.78 + calm * (.44 * rg - .10 + .36 * nz.eroded(u * 1.05 + 3.1, v * 1.05 + 1.7, 11))) - 60


m = Mat("rock"); p = m.geo(); hgt = m.math("DIVIDE", m.xyz(p)[2], 1900.)
n_ = m.noise(.0036, 9, .62, p)
sn = m.math("ADD", hgt, m.math("ADD", m.math("MULTIPLY", m.math("SUBTRACT", m.up(), .72), .85), m.math("MULTIPLY", m.math("SUBTRACT", n_, .5), .45)))
m.aov(sway=0., shine=0.)
rock = m.ramp(m.noise(.02, 8, .7, p), [(.3, (.050, .055, .070)), (.7, (.15, .145, .15))])
wood_ = m.mix(m.ramp(m.math("ADD", hgt, m.math("MULTIPLY", m.math("SUBTRACT", n_, .5), .35)), [(.24, (0, 0, 0)), (.46, (1, 1, 1))]), {"winter": (.55, .62, .72), "spring": (.10, .15, .09), "summer": (.055, .11, .050), "autumn": (.24, .13, .055)}[season] if winter or not night else (.020, .022, .026), rock)
m.done(m.principled(m.mix(m.ramp(sn, [(SNOWLINE - .05, (0, 0, 0)), (SNOWLINE + .07, (1, 1, 1))]), wood_, (.86, .90, .96)), .85, m.bump(n_, .5, 14), spec=.15))
sheet("massif", -9500, 9500, 6200, 13500, 900, 380, massif, m.m, FAR)

# ── wooded hills: they dip in the middle, where the text of the pages is ──────────────────────────────────
SLOPE = {"winter": ((.52, .60, .70), (.80, .86, .94)), "spring": ((.10, .15, .075), (.21, .27, .14)),
         "summer": ((.045, .095, .030), (.12, .17, .050)), "autumn": ((.16, .11, .045), (.33, .20, .070))}[season]
sl = ground("slope", *SLOPE, scale=.02, bump=(.6, 3.))


def hill(seed, y0, d, hmax, f, dip, width, tilt=0.):
    q = Noise(seed)

    def hf(X, Y):
        t = np.clip((Y - y0) / d, 0, 1)
        sx = X / (K0 * Y) + .5
        side = 1 - dip * np.exp(-((sx - .46) / width) ** 2)
        return np.sin(t * np.pi) ** .7 * hmax * side * (.72 + .7 * q.fbm(X * f + 3, Y * f, 5) + tilt * (sx - .5)) - 2
    return hf


HILLS = [(21, 3300, 1500, 250, .0011, .72, .22, .5), (22, 1750, 900, 92, .0018, .80, .20, .6), (23, 900, 420, 26, .0034, .55, .22, .3)]
for sd, y0, d, hm, f, dip, wd, tl in HILLS:
    w_ = .66 * (y0 + d)
    sheet(f"hill{sd}", -w_, w_, y0, y0 + d, 460, 120, hill(sd, y0, d, hm, f, dip, wd, tl), sl, FAR, -1.5)

# trees of the woods: round crowns and dark firs
LEAF = {"spring": [(0, (.07, .13, .045)), (.5, (.17, .26, .08)), (.80, (.33, .40, .14)), (.86, (.80, .50, .57)), (1, (.93, .74, .78))],
        "summer": [(0, (.025, .060, .016)), (.5, (.075, .135, .032)), (1, (.19, .24, .060))],
        "autumn": [(0, (.20, .035, .020)), (.35, (.50, .13, .025)), (.7, (.74, .34, .045)), (1, (.55, .45, .10))],
        "winter": [(0, (.30, .32, .36)), (1, (.74, .80, .88))]}[season]
kinds = coll("crowns", hide=True)
for i in range(6):
    q = R(300 + i); lump = []
    for k in range(11):
        a, e = q.uniform(0, 6.28), q.uniform(-.2, 1.1); c_ = np.array([math.cos(a) * math.cos(e) * .42, math.sin(a) * math.cos(e) * .42, .62 + .34 * math.sin(e)])
        th, ph = np.meshgrid(np.linspace(.05, 3.09, 9), np.linspace(0, 6.28, 13)); rr = q.uniform(.17, .30) * (1 + .22 * q.normal(size=th.shape))
        lump.append((np.stack([rr * np.sin(th) * np.cos(ph), rr * np.sin(th) * np.sin(ph), rr * np.cos(th)], -1).reshape(-1, 3) + c_, grid_faces(9, 13)))
    v, f, _ = join(lump); mm = Mat(f"crown{i}"); mm.aov(sway=0., shine=0.)
    obj(f"crown{i}", mesh(f"crown{i}", v, f, mm.done(mm.principled(mm.ramp(mm.rand(), LEAF), .9, spec=.05)), False), kinds)
firs = coll("firs", hide=True); fm = Mat("fir"); fm.aov(sway=0., shine=0.)
dark = (.020, .045, .036) if not winter else (.022, .038, .045)
ff = fm.ramp(fm.math("ADD", fm.up(), fm.math("MULTIPLY", fm.math("SUBTRACT", fm.noise(.9, 4, .6, fm.geo()), .5), 1.1)), [(.22, (0, 0, 0)), (.60, (1, 1, 1))])
fm.done(fm.principled(fm.mix(ff, dark, (.74, .82, .92)) if winter else dark, .85, spec=.08))
for i in range(5):
    obj(f"fir{i}", mesh(f"fir{i}", *cone_tree(i), fm.m, False), firs)


def woods(name, X, Y, Z, size, fir=.35, where=FAR):
    q = R(len(X)); k = q.random(len(X)) < fir; n = len(X)
    rot = np.stack([q.normal(0, .03, n), q.normal(0, .03, n), q.uniform(0, 6.28, n)], -1); s = size * q.uniform(.6, 1.2, n)
    for nm, src, sel, mul in (("c", kinds, ~k, .85), ("f", firs, k, 1.25)):
        if sel.any():
            scatter(name + nm, src, np.stack([X, Y, Z - .03 * s], -1)[sel], rot[sel], s[sel] * mul, c=where)


for (sd, y0, d, hm, f, dip, wd, tl), n, size in zip(HILLS, (16000, 14000, 9000), (15, 11, 8.5)):
    q = R(sd); hf = hill(sd, y0, d, hm, f, dip, wd, tl); Y = y0 + d * .6 * q.random(n * 2) ** 1.1; X = at0(q.uniform(-.1, 1.1, n * 2), Y); Z = hf(X, Y)
    k = (Z > .4) & (Noise(sd + 5).fbm(X / 190, Y / 190, 3) > -.16); woods(f"w{sd}", X[k][:n], Y[k][:n], Z[k][:n], size)

# ── the headland on the right with the boathouse, a low spit on the left ──────────────────────────────────
grass_ = {"winter": ((.62, .70, .80), (.86, .91, .97)), "spring": ((.055, .095, .030), (.17, .24, .075)), "summer": ((.050, .085, .022), (.17, .20, .055)), "autumn": ((.11, .085, .030), (.34, .21, .065))}[season]
gm_ = ground("turf", *grass_, scale=.30, bump=(.6, .3))


EDGE = spot(([12, 15, 20, 26, 33, 42, 52, 70, 100, 150, 220, 300], [.97, .985, 1.01, .985, .925, .846, .862, .885, .875, .865, .90, .93]),
            ([7, 11, 16, 24, 32, 42, 52, 70, 100, 150, 220, 300], [1.0, 1.10, 1.12, .98, .80, .655, .70, .76, .74, .76, .84, .90]))


def head(sx, Y):
    """The land on the right, from our feet to the far woods; and a low spit on the left."""
    m_ = (sx - np.interp(Y, *EDGE)) * K * Y + .9 * nz.fbm(Y * .22, 0 * Y, 3) + .35 * nz.fbm(Y * 1.1, sx * 20, 3)
    right = 1.25 * smooth(-1.0, 1.0, m_) + 2.0 * smooth(1., 14., m_) + 6. * smooth(12, 60, m_) + .3 * nz.fbm(sx * 60, Y * .3, 4) * smooth(0, 3, m_)
    left = (1 - smooth(.075, .205 + .02 * nz.fbm(Y * .04, 0 * Y + 9, 3), sx)) * smooth(165, 185, Y) * (1 - smooth(250, 300, Y))
    return -.75 + right + left * (3.2 + .6 * nz.fbm(sx * 20, Y * .07, 3))


gx_, gy_ = np.meshgrid(np.linspace(-.08, 1.16, 700), np.geomspace(12 if not tall else 9, 310, 300)); gz_ = head(gx_, gy_); ff__ = grid_faces(700, 300); ff__ = ff__[gz_.ravel()[ff__].max(1) > -.15]
obj("headland", mesh("headland", np.stack([at(gx_, gy_), gy_, gz_], -1), ff__, gm_), FAR)
q = R(40); n = 2600; Y = q.uniform(62, 290, n); sx = q.uniform(-.05, 1.12, n); Z = head(sx, Y); e_ = np.interp(Y, *EDGE)
k = (Z > .9) & ((sx < .25) | (sx > e_ + .055 + .03 * q.random(n))) & (q.random(n) < .36)
woods("headwood", at(sx, Y)[k & (Y > 130)], Y[k & (Y > 130)], Z[k & (Y > 130)], 11.5, 1.)
near_ = coll("neartrees", hide=True); bk_ = plain("bark2", (.055, .045, .04)); lf_ = leaf_mat("leaves2", LEAF, trans=.35)
for i in range(3):
    one = coll(f"near{i}", hide=True)
    forest_tree(60 + i, 8.5, one, bk_, lf_, clusters=900, size=.20, rad=.75, n=16, first=.25)
    e = bpy.data.objects.new(f"ni{i}", None); e.instance_type = "COLLECTION"; e.instance_collection = one; near_.objects.link(e)
k2 = np.flatnonzero(k & (Y <= 130)); kf = (q.random(len(k2)) < .55) | winter; rot = np.stack([0 * k2, 0 * k2, q.uniform(0, 6.28, len(k2))], -1); P2 = np.stack([at(sx, Y), Y, Z - .2], -1)[k2]


# spruces near enough to see their twigs
fronds = add_variants("frond", lambda i: (lambda v, f: (v, f, np.zeros(len(v))))(*frond(20 + i, .24, .55)), needle_mat("needles", (.012, .034, .024), (.034, .070, .046)) if not winter else needle_mat("needles", (.016, .030, .030), (.034, .056, .058)), 4)
pads_ = add_variants("snowpad", lambda i: (lambda v, f: (v, f, np.zeros(len(v))))(*snowpad(20 + i, .24, 1.15, (60, 44))), snow_mat("needlesnow"), 4) if winter else None
stem_ = bark_mat("sprucebark")


def spruces(name, pts, heights, c, seed=70):
    P, A, S_ = [], [], []
    for i, (p_, h_) in enumerate(zip(pts, heights)):
        a, b, c_, (v, f) = spruce(seed + i, float(h_), p_, .07, .20); P.append(a); A.append(b); S_.append(c_); obj(f"{name}stem{i}", mesh(f"{name}stem{i}", v, f, stem_), c)
    P, A, S_ = map(np.concatenate, (P, A, S_)); idx = np.arange(len(P)) % 4; scatter(name, fronds, P, A, S_, idx, c=c)
    if winter: scatter(name + "snow", pads_, P, A, S_, idx, c=c)


spruces("headfirs", P2[kf], 13.5 * q.uniform(.6, 1.15, kf.sum()), FAR, 90)
if not winter: scatter("headleaf", near_, P2[~kf], rot[~kf], q.uniform(.75, 1.2, (~kf).sum()), c=FAR)

by_ = spot(43., 42.); hx = spot(.893, .815); bx_ = at(hx, by_)
# the pines that frame the right edge, all year
px, py, ps = np.array(spot([.972, 1.012, .945, 1.05, .990], [1.0, 1.10, .94, 1.16, 1.04])), np.array([50., 46., 60., 52., 66.]), np.array([8.2, 9.6, 8.6, 11., 9.5])
spruces("pines", np.stack([at(px, py), py, head(px, py) - .2], -1), ps * 1.2, FAR)
logs, roof = plain("logs", (.10, .060, .038) if not winter else (.085, .055, .040)), plain("roof", (.060, .050, .055) if not winter else (.84, .90, .97))


def box(x0, x1, y0, y1, z0, z1):
    return np.array([[x, y, z] for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)], float), np.array([[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]])


hut = coll("hut", hide=True)
obj("walls", mesh("walls", *box(-2.6, 2.6, -2., 2., -.6, 2.5), logs, False), hut)
gable = np.array([[-2.6, -2, 2.5], [2.6, -2, 2.5], [0, -2, 4.6], [-2.6, 2, 2.5], [2.6, 2, 2.5], [0, 2, 4.6]], float)
obj("gable", mesh("gable", gable, [np.array([[0, 1, 2], [3, 5, 4]])], logs, False), hut)
rf = np.array([[-3.1, -2.5, 2.05], [0, -2.5, 4.75], [0, 2.5, 4.75], [-3.1, 2.5, 2.05], [3.1, -2.5, 2.05], [3.1, 2.5, 2.05]], float)
ob = obj("roof", mesh("roof", rf, np.array([[0, 1, 2, 3], [1, 4, 5, 2]]), roof, False), hut); ob.modifiers.new("t", "SOLIDIFY").thickness = .28 if not winter else .5
pane = glow("pane", (1., .56, .22), 9.) if night else plain("pane", (.10, .11, .12), .2, .6)
obj("window", mesh("window", *box(-.75, .75, -2.06, -2., .75, 1.9), pane, False), hut)
obj("doors", mesh("doors", *box(1.35, 2.15, -2.05, -2., -.4, 1.8), plain("door", (.16, .10, .06)), False), hut)
chim = obj("chimney", mesh("chimney", *box(.9, 1.5, .3, .9, 3., 5.3), plain("stone", (.20, .19, .19)), False), hut)
porch = [box(-3.3, 3.3, -4.3, -1.9, -.35, -.22)] + [box(x_ - .08, x_ + .08, y_ - .08, y_ + .08, -2.2, -.3) for x_ in (-3.1, 0, 3.1) for y_ in (-4.1, -2.1, 1.9)]
v, f, _ = join(porch); obj("porch", mesh("porch", v, f, plain("porchm", (.17, .135, .11) if not winter else (.62, .67, .74)), False), hut)
HOUSE_Z, HOUSE_R = .95, math.radians(8)
place(hut, (bx_, by_, HOUSE_Z), (0, 0, HOUSE_R), .93, FAR)
if night:
    d = bpy.data.lights.new("hearth", "POINT"); d.energy = 700.; d.color = (1., .50, .18); d.shadow_soft_size = .8
    o = bpy.data.objects.new("hearth", d); o.location = (bx_ - .2, by_ - 3.6, HOUSE_Z + 1.7); FAR.objects.link(o)

# ── the water ─────────────────────────────────────────────────────────────────────────────────────────────
if winter:
    ice = Mat("ice"); p = ice.geo(); mp = ice.n("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (.060, .024, 1); ice.l(p, mp.inputs[0]); drift = ice.noise(1., 8, .6, mp.outputs[0], .6)
    f = ice.ramp(drift, [(.47, (0, 0, 0)), (.57, (1, 1, 1))]); g1 = ice.n("ShaderNodeBsdfPrincipled"); g1.inputs["Base Color"].default_value = (.020, .045, .070, 1); g1.inputs["Roughness"].default_value = .14; ice.l(ice.bump(ice.noise(.9, 6, .6, p), .08, .2), g1.inputs["Normal"])
    g2 = ice.principled((.80, .87, .96), .6, spec=.3); mx = ice.n("ShaderNodeMixShader"); ice.l(f, mx.inputs[0]); ice.l(g1.outputs[0], mx.inputs[1]); ice.l(g2, mx.inputs[2]); ice.aov(sway=0., shine=0.); ice.done(mx.outputs[0])
    obj("lake", mesh("lake", [[-9000, 3, 0], [9000, 3, 0], [9000, 3400, 0], [-9000, 3400, 0]], [[0, 1, 2, 3]], ice.m, False), FAR)
else:
    water("lake", -3000, 3000, 2, 3400, FAR, {"spring": (.014, .034, .036), "summer": (.006, .046, .052), "autumn": (.016, .024, .026)}[season], .04, {"spring": (.16, .06, .1), "summer": (.30, .10, .12), "autumn": (.12, .05, .1)}[season], 1., wind=.25 if summer else .0)

# ── our own shore ─────────────────────────────────────────────────────────────────────────────────────────
def bank(X, Y):
    sx = sx_(X, Y)
    edge = spot(10.2, 7.6) + 1.3 * nz.fbm(X * .16, 0 * X, 3) + spot(9.5, 2.2) * smooth(.30, .02, sx) + spot(7.5, 1.6) * smooth(.84, 1.02, sx)
    t = smooth(edge + 1.6, edge - 4.6, Y)
    return -.55 + t * (1.35 + .95 * smooth(.26, .02, sx) + .15 * smooth(.85, 1.1, sx) + .25 * nz.fbm(X * .35, Y * .35, 4))


zat = lambda x, y: bank(np.asarray(x, np.float32), np.asarray(y, np.float32))
fan("bank", 2.0, 34, (4., .85), 460, 240, bank, gm_, NEAR, -.06)
if not winter:
    gt = {"spring": ((.028, .060, .018), (.20, .34, .085), .15), "summer": ((.026, .046, .012), (.19, .25, .050), .35), "autumn": ((.05, .045, .015), (.34, .25, .070), .75)}[season]
    gr = grass_mat("blades", gt[0], gt[1], (.45, .34, .11), gt[2]); tf = add_variants("tuft", lambda i: tuft(100 + i, 22, ((.16, .36), (.22, .50), (.30, .66), (.40, .85))[i], .006, .06, .7), gr, 4)
    n = 22000; y = spot(5.5, 3.6) + spot(17, 10) * r.random(n) ** 1.25; x = at(r.uniform(-.06, 1.06, n), y); z = zat(x, y); sx = sx_(x, y); edge_ = np.clip(np.abs(sx - .5) * 2.3 - .25, 0, 1); k = z > .02
    scatter("sward", tf, np.stack([x, y, z - .02], -1)[k], np.stack([r.normal(0, .1, n), r.normal(0, .1, n), r.uniform(0, 6.28, n)], -1)[k], (r.uniform(.7, 1.3, n) * (.7 + .6 * edge_) * spot(1, .58))[k], np.clip(edge_ * 3.2 + r.normal(0, .7, n), 0, 3.99).astype(int)[k], NEAR)
    FL = {"spring": [((.93, .91, .93), (.86, .72, .2)), ((.40, .24, .78), (.9, .8, .4)), ((.95, .78, .84), (.9, .6, .2))], "summer": [((.95, .93, .86), (.85, .6, .1)), ((.95, .40, .06), (.15, .06, .02))], "autumn": [((.55, .22, .06), (.2, .1, .03))]}[season]
    for j, (pc, hc) in enumerate(FL):
        c = add_variants(f"fl{j}", lambda i: bloom(200 + 20 * j + i, .55, .034, 9, 3), bloom_mat(f"mf{j}", petal_=pc, heart=hc), 3); n = 800; y = spot(6, 4.2) + spot(9, 6) * r.random(n); x = at(np.where(r.random(n) < .62, r.uniform(-.03, .24, n), r.uniform(.82, 1.03, n)), y); z = zat(x, y); k = (z > .1) & (nz.fbm(x * .9 + 9 * j, y * .9, 3) > .0); m_ = k.sum()
        scatter(f"sf{j}", c, np.stack([x, y, z], -1)[k], np.stack([r.normal(0, .12, m_), r.normal(0, .12, m_), r.uniform(0, 6.28, m_)], -1), r.uniform(.8, 1.3, m_), c=NEAR)
stones = plain("stones", (.17, .165, .17) if not winter else (.50, .54, .60)); q = R(8)
for sx, y, s in spot([(.20, 17.5, .55), (.235, 16.2, .38), (.165, 19.5, .42), (.875, 14.6, .36), (.905, 15.8, .55), (.27, 15., .22), (.985, 19.5, .5)], [(.10, 11.5, .30), (.17, 10.9, .20), (.90, 10.4, .28), (.82, 9.7, .16)]):
    th, ph = np.meshgrid(np.linspace(0, np.pi, 12), np.linspace(0, 2 * np.pi, 18)); d_ = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph), np.cos(th) * .62], -1); b_ = 1 + .25 * nz.fbm(d_[..., 0] * 1.7 + sx * 30, d_[..., 1] * 1.7 + d_[..., 2], 3)
    obj("stone", mesh("stone", (d_ * b_[..., None] * s).reshape(-1, 3) + [at(sx, y), y, max(float(zat([at(sx, y)], [y])[0]), -.1) + s * .1], grid_faces(12, 18), stones), NEAR)

# reeds in the shallows
rd = add_variants("reed", lambda i: seedhead(150 + i, (1.5, 1.8, 1.25, 1.6)[i], 5, (.17, .21, .14, .19)[i]), seed_mat("reedm", *(((.20, .22, .07), (.50, .40, .2)) if not winter else ((.30, .22, .14), (.52, .44, .34)))), 4)
n = 260; y = r.uniform(*spot((12, 21), (8.5, 12.5)), n); x = at(np.where(r.random(n) < .55, r.normal(spot(.215, .06), .035, n), r.normal(spot(.975, .98), .030, n)), y); z = np.maximum(zat(x, y), -.25); k = z < .45; m_ = k.sum()
scatter("reeds", rd, np.stack([x, y, z], -1)[k], np.stack([r.normal(0, .09, m_), r.normal(0, .09, m_), r.uniform(0, 6.28, m_)], -1), r.uniform(.7, 1.1, m_), c=NEAR)

# ── the jetty, its lantern and the violet boat ────────────────────────────────────────────────────────────
A_, B_ = [np.array([at(a_, y_), y_]) for a_, y_ in spot(((.866, 38.2), (.737, 24.)), ((.68, 38.2), (.27, 25.)))]; L_ = float(np.hypot(*(B_ - A_))); ang = math.atan2(B_[1] - A_[1], B_[0] - A_[0])
pl = Mat("plank"); g = pl.noise(2.2, 8, .65, pl.n("ShaderNodeTexCoord").outputs["Object"]); pl.aov(sway=0., shine=0.); pl = pl.done(pl.principled(pl.ramp(g, [(.3, (.10, .080, .065)), (.65, (.30, .24, .19))]), .8, pl.bump(g, .5, .02), spec=.2))
parts, x = [], 0.; q = R(9)
while x < L_:
    parts.append(box(x, x + .19, -.72 + q.normal(0, .02), .72 + q.normal(0, .02), .62 + q.normal(0, .006), .67)); x += .215
for yy in (-.55, .55):
    parts.append(box(0, L_, yy - .05, yy + .05, .46, .62))
for px_ in np.arange(.9, L_, 3.1):
    for yy in (-.70, .70):
        parts.append(tube([[px_, yy, -.9], [px_, yy, 1.0]], [.085, .08], 10))
v, f, _ = join(parts); obj("jetty", mesh("jetty", v, f, pl, False), NEAR, (*A_, 0), (0, 0, ang))
if winter:
    xs, ys = np.meshgrid(np.linspace(0, L_, 160), np.linspace(-.74, .74, 12)); obj("jsnow", mesh("jsnow", np.stack([xs, ys, .69 + (.13 + .05 * nz.fbm(xs, ys, 3)) * (1 - np.abs(ys / .74) ** 6)], -1), grid_faces(160, 12), snow_mat("js")), NEAR, (*A_, 0), (0, 0, ang))
dr = (B_ - A_) / L_; side = np.array([-dr[1], dr[0]])                # along the jetty towards us; and towards the boat
post = B_ - dr * .35 - side * .62; LAMP = 1.62
pm = plain("postm", (.07, .055, .048))
v, f = tube([[*post, -.9], [*post, 2.08]], [.075, .06], 12); obj("post", mesh("post", v, f, pm), NEAR)
arm = post - side * .42; v, f = tube([[*post, 1.95], [*arm, 2.02]], [.035, .03], 8); obj("arm", mesh("arm", v, f, pm), NEAR)
if night:
    lantern(NEAR, (arm[0], arm[1], LAMP), 110., 26., 2.0)
else:
    v, f = tube([[*arm, LAMP - .2], [*arm, LAMP - .12], [*arm, LAMP + .12], [*arm, LAMP + .24]], [.10, .14, .13, .05], 12); obj("lamp", mesh("lamp", v, f, plain("lampm", (.20, .16, .10), .5)), NEAR)
VIOLET = (.205, .105, .56)
along, out_, turn = (1.6, 3.9, 205) if tall and summer else {"spring": (2.9, 2.3, 196), "summer": (-3.0, 2.0, 214), "autumn": (5.6, 3.1, 205), "winter": (3.4, 2.4, 190)}[season]
bp = B_ - dr * along + side * out_
place(boat(VIOLET, snow=1.6 if winter else 0.), (*bp, .17), (0, math.radians(1.5 if not winter else 5), math.atan2(-dr[0], dr[1]) + math.radians(turn)), 1.42, NEAR)

# ── the old cherry tree on the left: blossom, leaves, copper, snow ────────────────────────────────────────
ty = 9.2; tx = at(spot(.030, -.06), ty); base = np.array([tx, ty, float(zat([tx], [ty])[0]) - .25])
bm = bark_mat("cherry", (.020, .015, .015), (.115, .085, .078), 6, .9, .15); segs = []


def limb(P, r0, r1, lv, seed, wob=.05, n=24):
    q = R(seed); P = np.array(P, float); t = np.linspace(0, 1, n); d = np.linspace(0, 1, len(P)); c = np.stack([np.interp(t, d, P[:, j]) for j in range(3)], -1)
    for _ in range(6):
        c[1:-1] = (c[:-2] + 2 * c[1:-1] + c[2:]) / 4
    w = np.cumsum(q.normal(0, wob, (n, 3)), 0) / 3; c = c + (w - w[0]) * np.linspace(0, 1, n)[:, None]; segs.append((c, np.linspace(r0, r1, n), lv)); return c


S = lambda sx, sv, y: np.array([at(sx, y), y, up_(sv, y)])
if not tall:
    trunk = limb([base, S(.030, .70, 9.1), S(.040, .48, 9.0), S(.008, .24, 9.0), S(.018, .0, 9.0)], .235, .13, 0, 1, .035)
    L = [limb([trunk[-6], S(.08, -.03, 8.6), S(.18, -.055, 8.2), S(.31, -.03, 7.8)], .12, .02, 1, 2), limb([trunk[12], S(.062, .37, 8.5), S(.100, .335, 8.0), S(.138, .37, 7.6)], .09, .015, 1, 3),
         limb([trunk[10], S(-.01, .34, 9.3), S(-.05, .26, 9.5)], .11, .03, 1, 4), limb([trunk[-4], S(-.01, -.03, 8.4), S(-.02, .08, 7.6), S(.005, .18, 7.2)], .10, .02, 1, 5), limb([trunk[-2], S(.13, -.12, 9.6), S(.23, -.11, 9.9), S(.34, -.05, 10.)], .10, .02, 1, 6)]
else:
    trunk = limb([base, S(-.055, .70, 9.1), S(-.03, .50, 9.0), S(-.09, .26, 9.0), S(-.07, .0, 9.0)], .22, .13, 0, 1, .03)
    L = [limb([trunk[-5], S(.10, -.07, 8.6), S(.30, -.075, 8.2), S(.60, -.050, 7.8)], .10, .018, 1, 2), limb([trunk[10], S(.01, .44, 8.5), S(.05, .41, 8.0), S(.09, .44, 7.6)], .07, .012, 1, 3),
         limb([trunk[-2], S(.16, -.085, 9.6), S(.42, -.075, 9.9), S(.74, -.055, 10.)], .09, .015, 1, 6)]


def title_zone(P):
    """True where the site writes its page titles: no twig and no leaf may hang there."""
    P = np.atleast_2d(P); x, y = sx_(P[:, 0], P[:, 1]), HOR - (P[:, 2] - EYE) / (K * AR * P[:, 1]); return (x > spot(.088, .30)) & (x < spot(.42, .99)) & (y > spot(.045, .06)) & (y < spot(.225, .2))


q = R(77); tips = []
if winter:
    def sprout(P, L, rad, lv):
        """Twigs left and right along a branch, each with twigs of its own; they bend up to the light."""
        n = len(P); k = (0, 15, 7, 4)[lv]; flip = q.integers(2) * 2 - 1
        for i, t in enumerate(np.linspace(.16 if lv > 1 else .22, .97, k)):
            j = min(n - 2, int(t * (n - 1))); ax = P[j + 1] - P[j]; ax = ax / np.linalg.norm(ax); a = math.radians(q.uniform(32, 58)) * (1 if i % 2 else -1) * flip
            d = np.array([ax[0] * math.cos(a) - ax[2] * math.sin(a), ax[1] + q.normal(0, .38), ax[0] * math.sin(a) + ax[2] * math.cos(a)]); d /= np.linalg.norm(d)
            l = L * (1.05 - .6 * t) * q.uniform(.7, 1.2); m = 9; c = [P[j]]
            for u in range(m):
                d = d + [*q.normal(0, .07, 2), q.normal(.035, .07)]; d /= np.linalg.norm(d); c.append(c[-1] + d * l / m)
            c = np.array(c); r0 = rad * (1 - .5 * t)
            if title_zone(c).any():
                n_ = int(np.argmax(title_zone(c))); c = c[:n_]
                if n_ < 4: continue
            segs.append((c, np.linspace(r0, r0 * .35, len(c)), lv + 1)); tips.append(c[-1])
            if lv < 3: sprout(c, l * .52, r0 * .55, lv + 1)
    for P in L: sprout(P, 1.45, .027, 1)
else:
    for i, P in enumerate(L):
        for t in np.linspace(.18, 1, 15):
            j = int(t * (len(P) - 1)); a = P[j]
            for _ in range(3):
                d = q.normal(0, 1, 3) * [.55, .5, .35] + [.10, -.05, -.18]; ln = q.uniform(.35, .95) * (1 - .35 * t); tt = np.linspace(0, 1, 7)[:, None]; c_ = a + d * ln * tt + [0, 0, .32 * ln] * tt * (1 - tt) + np.cumsum(q.normal(0, .016, (7, 3)), 0) * tt; e = c_[-1]
                if not title_zone(c_[:6]).any(): segs.append((c_[:6], np.linspace(.015, .005, 6), 3))
                q.normal(0, .55, (3, 3)); tips += [a + (e - a) * s + q.normal(0, .05, 3) for s in (.45, .7, .88, 1.)]
v, f = tree_mesh(segs, (16, 10, 6, 4), 1.35); obj("cherrywood", mesh("cherrywood", v, f, bm), NEAR)
tips = np.array(tips); n = len(tips)
if winter:
    pad = coll("pads", hide=True); sm_ = snow_mat("padsnow")
    for s_ in segs:
        c, rd_, lv = s_
        if lv <= 1:
            k = np.abs(np.gradient(c[:, 2])) < 1.2 * np.hypot(np.gradient(c[:, 0]), np.gradient(c[:, 1])); up2 = c + np.stack([0 * rd_, 0 * rd_, rd_ * .75], -1); v, f = tube(up2, np.where(k, rd_ * 1.0 + .02, .002), 8); obj("limbsnow", mesh("limbsnow", v, f, sm_), NEAR)
        else:
            v, f = tube(c + [0, 0, rd_[0] * .7], rd_ * .95 + .0015, 5); obj("twigsnow", mesh("twigsnow", v, f, sm_), NEAR)
else:
    if spring:
        lv_ = add_variants("blossom", lambda i: blossom_cluster(300 + i, (9, 11, 8, 10)[i], .055, .034, 3, (1, 0, 2, 0)[i], i % 2 == 1), blossom_mat("sakura", (.96, .80, .85), (.93, .62, .71)), 4); rep, size = 8, (.8, 1.4)
    else:
        lv_ = coll("leaves", hide=True); lm = leaf_mat("foliage", [(p_, c_) for p_, c_ in ([(0, (.035, .085, .018)), (.5, (.10, .19, .035)), (1, (.26, .36, .07))] if summer else [(0, (.30, .045, .018)), (.4, (.66, .17, .022)), (.75, (.88, .42, .045)), (1, (.80, .58, .12))])], .7, .55)
        for i in range(4):
            vv, ff_ = leaf_cluster(i, 18, .062, .17, "beech"); obj(f"lc{i}", mesh(f"lc{i}", vv, ff_, lm, True, {"c": np.repeat(R(i).random(18), len(vv) // 18)}), lv_)
        rep, size = 5, (.8, 1.35)
    P = np.repeat(tips, rep, 0) + q.normal(0, .085, (n * rep, 3)); k = ~title_zone(P - [0, 0, .06]); scatter("crown", lv_, P[k], (q.uniform(-1, 1, P.shape) * [.9, .9, 3.1])[k], q.uniform(*size, len(P))[k], c=NEAR)
print("LOG tips", n)

# ── light: the camera looks south over the lake; mornings come from the left, evenings from the right ─────
SUN = {"spring": (-58, 14), "summer": (62, 17), "autumn": (52, 13), "winter": (-52, 14)}[season]
MOON = spot((11.05, 12.9), (9.3, 13.2))
if not night:
    sky = {"spring": [(0, (1., .80, .68)), (.035, (.95, .80, .80)), (.09, (.62, .74, .92)), (.20, (.30, .52, .86)), (.6, (.20, .42, .78)), (1, (.16, .36, .74))], "summer": [(0, (.95, .84, .62)), (.035, (.70, .80, .84)), (.09, (.32, .62, .90)), (.20, (.11, .38, .80)), (.6, (.06, .26, .66)), (1, (.05, .22, .60))],
           "autumn": [(0, (1., .76, .46)), (.035, (.92, .76, .60)), (.09, (.50, .67, .86)), (.20, (.24, .46, .78)), (.6, (.16, .36, .68)), (1, (.13, .31, .64))], "winter": [(0, (1., .80, .70)), (.035, (.78, .76, .86)), (.09, (.44, .60, .86)), (.20, (.20, .40, .76)), (.6, (.14, .32, .66)), (1, (.12, .28, .60))]}[season]
    warm = {"spring": (1., .82, .66), "summer": (1., .80, .52), "autumn": (1., .72, .40), "winter": (1., .82, .66)}[season]
    lamp(*SUN, {"spring": 4.4, "summer": 5.6, "autumn": 5.2, "winter": 3.3}[season], warm, 1.); lamp(150, 50, .30, (.86, .92, 1.), 14, "sky"); world(sky, {"winter": .50}.get(season, .68), (SUN[0], SUN[1], 30, warm, 1.2))
elif winter:
    lamp(38, 24, 1.5, (.66, .80, 1.), .8); lamp(-120, 35, .08, (.5, .65, 1.), 12, "fill"); world([(0, (.050, .085, .165)), (.10, (.022, .044, .105)), (.35, (.008, .018, .052)), (1, (.003, .007, .024))], 1., [(*MOON, 16000, (.85, .92, 1.), 30.), (*MOON, 60, (.30, .42, .70), .10)])
else:
    gl = {"spring": ((.36, .17, .30), (.17, .11, .26), (.046, .046, .155), (.010, .016, .065)), "summer": ((.90, .32, .12), (.36, .15, .15), (.050, .066, .145), (.007, .018, .056)), "autumn": ((.74, .21, .07), (.28, .095, .095), (.058, .044, .090), (.010, .012, .036))}[season]
    lamp(28, 6, .05, {"spring": (1., .56, .66), "summer": (1., .52, .28), "autumn": (1., .46, .20)}[season], 4, "afterglow"); lamp(60, 50, .10, (.55, .66, 1.), 10, "sky"); world([(0, gl[0]), (.022, gl[1]), (.075, gl[2]), (.18, gl[3]), (1, gl[3])], .85, (17, 0, 90, gl[0], .5))

# ── the picture, or what is where in it ───────────────────────────────────────────────────────────────────
s = scene; s.render.engine = "CYCLES"; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = .03; s.render.resolution_x, s.render.resolution_y = W, H_
s.render.image_settings.file_format = "PNG"; t = time.time()


def shot(name):
    s.render.filepath = os.path.abspath(OUT) + name + ".png"; bpy.ops.render.render(write_still=True)


if os.environ.get("LAKE_MASKS"):
    # one sheet for each kind of thing: white where it is seen, with everything in front of it cut out
    s.cycles.device = "CPU"; s.render.threads_mode = "FIXED"; s.render.threads = 8; s.cycles.samples = 24; s.cycles.use_denoising = False; s.cycles.max_bounces = 0
    s.render.film_transparent = True; s.render.image_settings.color_mode = "RGBA"; world([(0, (0, 0, 0)), (1, (0, 0, 0))], 0.)
    kind = lambda o: ("boat" if o.name.startswith("inst_boat") else "water" if o.name.startswith("lake") else "leaves" if o.name.startswith(("crown",)) and o.name in NEAR.objects else "grass" if o.name.startswith(("sward", "sf", "reeds")) else
                      "tree" if o.name.startswith(("cherrywood", "limbsnow", "twigsnow")) else "far" if o.name.startswith(("massif", "hill", "w2")) else "near")
    for g in ("water", "leaves", "grass", "tree", "far", "near", "boat"):
        for c in (FAR, NEAR):
            for o in c.objects: o.is_holdout = kind(o) != g
        shot("-" + g)
    cam = scene.camera; import bpy_extras
    def seen(x, y, z): v = bpy_extras.object_utils.world_to_camera_view(scene, cam, Vector((x, y, z))); return f"{v.x:.3f} {1 - v.y:.3f}"
    print("LOG boat", seen(*bp, .2), "lantern", seen(arm[0], arm[1], LAMP), "window", seen(bx_, by_ - 2, HOUSE_Z + 1.25))
else:
    s.cycles.samples = SPP; s.cycles.use_denoising = True
    s.cycles.max_bounces, s.cycles.diffuse_bounces, s.cycles.glossy_bounces, s.cycles.transparent_max_bounces = 5, 2, 2, 6; s.cycles.sample_clamp_indirect = 4
    pr = bpy.context.preferences.addons["cycles"].preferences; pr.compute_device_type = "OPTIX"; pr.get_devices()
    for dv in pr.devices: dv.use = dv.type == "OPTIX"
    s.cycles.device = "CPU" if os.environ.get("LAKE_CPU") else "GPU"; s.view_settings.view_transform = "AgX"; s.view_settings.look = "AgX - Medium High Contrast"; s.view_settings.exposure = 1.0 if night else .35 if winter else .75
    shot("")
print(f"RENDERED {OUT} {time.time() - t:.1f}s", flush=True)
