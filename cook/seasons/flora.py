"""Blossom, grass and wild flowers for the spring and summer shores. Everything is original geometry."""
from land import *

def _rot(v, e): return v @ np.array(Euler(e).to_matrix()).T
def _look(d):
    """Rotation matrix whose +Z is `d`."""
    d = d / np.linalg.norm(d); a = np.array([0, 0, 1.]) if abs(d[2]) < .9 else np.array([1., 0, 0]); x = np.cross(a, d); x /= np.linalg.norm(x); return np.stack([x, np.cross(d, x), d], 1)
def petal():
    """One notched cherry petal, 1 unit long along +X, cupped."""
    x = np.array([0, .16, .40, .66, .88, 1.0]); w = np.array([.05, .17, .33, .42, .35, .15]); mid = np.stack([np.minimum(x, .88), 0 * x, .10 * x ** 2 - .02], -1); L = np.stack([x, w, .10 * x ** 2 + .16 * w], -1); Rr = L * [1, -1, 1]; n = len(x); i = np.arange(n - 1)
    return np.concatenate([mid, L, Rr]), np.concatenate([np.stack([i, i + 1, i + 1 + n, i + n], -1), np.stack([i, i + 2 * n, i + 1 + 2 * n, i + 1], -1)]), np.concatenate([x, x, x])
def flower(r, size=.022, open_=.45, petals=5, double=False):
    """A blossom facing +Z: petals, a small darker heart. Attribute c: 0 heart .. 1 petal edge."""
    v0, f0, c0 = petal(); V, F, C, o = [], [], [], 0
    for ring, (s, tilt, k) in enumerate([(1., open_, petals)] + ([(.72, open_ + .45, petals)] if double else [])):
        for i in range(k):
            q = _rot(v0 * size * s * r.uniform(.92, 1.08), (r.normal(0, .10), -tilt + r.normal(0, .10), 0)); q = _rot(q, (0, 0, 6.283 * i / k + ring * .6 + r.normal(0, .06))); V.append(q); F.append(f0 + o); C.append(.18 + .82 * c0); o += len(q)
    for i in range(7):
        a = r.uniform(0, 6.28); l = size * r.uniform(.30, .5); b = np.array([[math.cos(a) * l * .5 - .0006, math.sin(a) * l * .5, l * .75], [math.cos(a) * l * .5 + .0012, math.sin(a) * l * .5, l * .8], [0, 0, 0]]); V.append(b); F.append(np.array([[0, 1, 2, 2]]) + o); C.append(np.zeros(3)); o += 3
    F = [np.concatenate([f for f in F if len(set(f[0])) == 4]), np.concatenate([f[:, :3] for f in F if len(set(f[0])) == 3])]; return np.concatenate(V), F, np.concatenate(C)
def blossom_cluster(seed, n=9, rad=.040, size=.023, buds=3, leaves=2, double=False):
    """An umbel of cherry blossom hanging from one point: flowers, buds on stalks, a young bronze leaf or two.  c: 0..1 flower, 1.5 bud, 2 stalk, 2.5 leaf."""
    r = R(seed); V, F3, F4, C, o = [], [], [], [], 0
    def add(v, fs, c):
        nonlocal o
        for f in (fs if isinstance(fs, list) else [fs]): (F3 if f.shape[1] == 3 else F4).append(f + o)
        V.append(v); C.append(c); o += len(v)
    for i in range(n + buds):
        d = r.normal(size=3); d[2] = d[2] * .8 - .25; d /= np.linalg.norm(d); p = d * rad * r.uniform(.72, 1.15)
        if i < n: v, f, c = flower(r, size * r.uniform(.85, 1.15), r.uniform(.15, .75), double=double); add(v @ _look(d + r.normal(0, .3, 3)).T + p, f, c)
        else: v, f = tube(np.stack([p + d * t * size * .75 for t in np.linspace(0, 1, 5)]), np.array([.15, .42, .46, .28, .02]) * size * .62, 6); add(v, f, np.full(len(v), 1.5))
        v, f = tube(np.stack([np.zeros(3), p * .5 + [0, 0, -.004], p]), [.0009] * 3, 3); add(v, f, np.full(len(v), 2.))
    lv, lf = leaf_shape("beech")
    for i in range(leaves): a = r.uniform(0, 6.28); v = _rot(lv * r.uniform(.028, .050), (r.normal(0, .5), r.uniform(-.2, .7), a)) + [math.cos(a) * rad * .4, math.sin(a) * rad * .4, .01]; add(v, lf, np.full(len(v), 2.5))
    return np.concatenate(V), [np.concatenate(F3), np.concatenate(F4)], np.concatenate(C)
def blossom_mat(name, edge=(.94, .72, .79), mid=(.90, .50, .62), heart=(.55, .10, .20), bud=(.72, .16, .32), stalk=(.16, .20, .06), leaf=(.22, .13, .05), sway=1., trans=.5):
    m = Mat(name); c = m.math("DIVIDE", m.attr("c"), 3.); col = m.ramp(c, [(0, heart), (.075, mid), (.20, tuple(a * .55 + b * .45 for a, b in zip(edge, mid))), (.333, edge), (.42, edge), (.50, bud), (.58, bud), (.64, stalk), (.72, stalk), (.80, leaf), (1, leaf)]); t = m.rand(); col = m.mix(m.math("MULTIPLY", t, .34), col, tuple(x * .82 + .02 for x in mid)); m.aov(sway=sway, shine=0.); return m.done(m.leaf(col, trans, .5, spec=.2))

def tuft(seed, blades=26, h=(.16, .42), w=.0045, spread=.07, bend=.55):
    """A tuft of grass; c runs from the root (0) to the tip (1)."""
    r = R(seed); V, F, C, o = [], [], [], 0; t = np.linspace(0, 1, 5)
    for i in range(blades):
        a, l = r.uniform(0, 6.28), r.uniform(*h); b = bend * r.uniform(.2, 1.) * l; p0 = np.array([*r.normal(0, spread, 2), 0]); d = np.array([math.cos(a), math.sin(a), 0]); s = np.array([-math.sin(a), math.cos(a), 0]) * math.cos(r.uniform(-1, 1)); P = p0 + np.outer(t, [0, 0, l]) + np.outer(t ** 2.1, d) * b - np.outer(t ** 3, [0, 0, .30 * b]); ww = w * r.uniform(.7, 1.3) * (1 - t ** 1.6) + .0004
        V.append(np.concatenate([P - s * ww[:, None], P + s * ww[:, None]])); k = np.arange(4); F.append(np.stack([k, k + 5, k + 6, k + 1], -1) + o); C.append(np.concatenate([t, t])); o += 10
    return np.concatenate(V), np.concatenate(F), np.concatenate(C)
def grass_mat(name, root=(.030, .055, .018), tip=(.26, .38, .085), dry=(.42, .36, .13), dryness=.25, sway=.8, trans=.45):
    m = Mat(name); c = m.attr("c"); col = m.mix(m.math("MULTIPLY", m.rand(), dryness), m.ramp(c, [(0, root), (.55, tuple((a + b) / 2 for a, b in zip(root, tip))), (1, tip)]), dry); m.aov(sway=m.math("MULTIPLY", c, sway), shine=0.); return m.done(m.leaf(col, trans, .5, spec=.25))
def bloom(seed, h=.28, size=.020, petals=9, heads=3, stalk=.0016, kind="daisy"):
    """Small wild flowers on stalks. c: 0 heart, 1 petal, 2 stalk."""
    r = R(seed); V, F3, F4, C, o = [], [], [], [], 0
    def add(v, f, c):
        nonlocal o; (F3 if f.shape[1] == 3 else F4).append(f + o); V.append(v); C.append(np.full(len(v), float(c))); o += len(v)
    for k in range(heads):
        a = r.uniform(0, 6.28); l = h * r.uniform(.65, 1.15); b = l * r.uniform(.08, .35); t = np.linspace(0, 1, 6)[:, None]; base = np.array([*r.normal(0, .035, 2), 0]); P = base + t * [0, 0, l] + t ** 2 * np.array([math.cos(a), math.sin(a), 0]) * b; v, f = tube(P, np.linspace(stalk, stalk * .7, 6), 4); add(v, f, 2)
        d = np.array([math.cos(a) * .5, math.sin(a) * .5 - .35, .85]); M = _look(d); top = P[-1]
        if kind == "daisy":
            pv = np.array([[.18, -.10, 0], [.18, .10, 0], [.75, .17, .06], [1., .05, .04], [1., -.05, .04], [.75, -.17, .06]]); pf = np.array([[0, 1, 2, 5], [5, 2, 3, 4]])
            for i in range(petals): v = _rot(pv * size * r.uniform(.9, 1.1), (r.normal(0, .15), -r.uniform(.0, .3), 6.283 * i / petals)); add(v @ M.T + top, pf, 1)
            g = np.linspace(0, 6.283, 9)[:-1]; v = np.concatenate([[[0, 0, .20]], np.stack([.24 * np.cos(g), .24 * np.sin(g), 0 * g + .02], -1)]) * size; add(v @ M.T + top, np.stack([np.zeros(8, int), 1 + np.arange(8), 1 + (np.arange(8) + 1) % 8], -1), 0)
        elif kind == "umbel":
            for i in range(14):
                q = r.uniform(0, 6.28); rr = size * 2.6 * math.sqrt(r.random()); tip = top + np.array([math.cos(q) * rr, math.sin(q) * rr, size * 1.1 - rr * .25]); v, f = tube(np.stack([top, (top + tip) / 2 + [0, 0, .002], tip]), [stalk * .4] * 3, 3); add(v, f, 2)
                for j in range(7): e = tip + r.normal(0, size * .20, 3) * [1, 1, .45]; s = size * .12; add(np.array([[-s, -s, 0], [s, -s, 0], [s, s, .001], [-s, s, 0]]) + e, np.array([[0, 1, 2, 3]]), 1)
        else:  # poppy: four broad cupped petals
            v0, f0, _ = petal()
            for i in range(4): v = _rot(v0 * [1, 1.5, 1.6] * size * 1.25, (r.normal(0, .12), -r.uniform(.45, .85), 6.283 * i / 4 + r.normal(0, .1))); add(v @ M.T + top, f0, 1)
            v, f = tube(np.stack([top, top + d / np.linalg.norm(d) * size * .4]), [size * .16, size * .10], 6); add(v, f, 0)
    return np.concatenate(V), [np.concatenate(x) for x in (F3, F4) if x], np.concatenate(C)
def bloom_mat(name, petal_=(.92, .90, .88), heart=(.80, .50, .05), stalk=(.10, .17, .04), sway=.8, trans=.35):
    m = Mat(name); m.aov(sway=sway, shine=0.); return m.done(m.leaf(m.ramp(m.math("DIVIDE", m.attr("c"), 2.), [(0, heart), (.24, heart), (.26, petal_), (.70, petal_), (.76, stalk), (1, stalk)], "CONSTANT"), trans, .5, spec=.2))
def seedhead(seed, h=1.15, n=5, plume=.20):
    """Tall meadow grass gone to seed: thin stems with feathery drooping heads. c: 0 stem .. 1 head."""
    r = R(seed); V, F, C, o = [], [], [], 0
    def add(v, f, c): nonlocal o; V.append(v); F.append(f + o); C.append(c); o += len(v)
    for k in range(n):
        a = r.uniform(0, 6.28); l = h * r.uniform(.62, 1.12); b = l * r.uniform(.10, .42); t = np.linspace(0, 1, 11)[:, None]; d = np.array([math.cos(a), math.sin(a), 0]); P = np.array([*r.normal(0, .05, 2), 0]) + t * [0, 0, l] + t ** 2.6 * d * b - t ** 5 * [0, 0, b * .5]; v, f = tube(P, np.linspace(.0024, .0008, 11), 3); add(v, f, np.zeros(len(v)))
        T = P[-1] - P[-2]; T /= np.linalg.norm(T); pl = plume * r.uniform(.7, 1.2)
        for i in range(46):
            s = r.random(); p = P[-1] - T * pl * (1 - s) + T * pl * .25 * s; q = r.normal(size=3); q -= T * (q @ T); q /= np.linalg.norm(q); wd = pl * .20 * math.sin(math.pi * (s * .86 + .10)); e = p + T * pl * .13 + q * wd * r.uniform(.3, 1.); side = np.cross(T, q) * .0021; m = (p + e) / 2; add(np.stack([p, m - side, e, m + side]), np.array([[0, 1, 2, 3]]), np.ones(4))
    return np.concatenate(V), np.concatenate(F), np.concatenate(C)
def seed_mat(name, stem=(.20, .22, .07), head=(.62, .47, .22), sway=1., trans=.55):
    m = Mat(name); m.aov(sway=sway, shine=0.); return m.done(m.leaf(m.ramp(m.attr("c"), [(.2, stem), (.8, head)]), trans, .6, spec=.15))
def add_variants(name, make, mat, count, attr="c"):
    """A hidden collection holding `count` variants built by make(i) -> (verts, faces, c)."""
    c = coll(name, hide=True)
    for i in range(count): v, f, a = make(i); obj(f"{name}{i}", mesh(f"{name}{i}", v, f, mat, True, {attr: a}), c)
    return c
def lantern(c, loc, power=6., glow=5., size=1.):
    """A small paper lantern: warm, the only made light in the picture."""
    m = Mat("paper"); e = m.n("ShaderNodeEmission"); e.inputs[0].default_value = (1., .52, .20, 1); e.inputs[1].default_value = glow; m.aov(sway=0., shine=0.); m.done(e.outputs[0]); t = np.linspace(-1, 1, 9); v, f = tube(np.stack([0 * t, 0 * t, t * .10 * size], -1) + loc, (.055 + .028 * np.sqrt(np.maximum(0, 1 - t ** 2))) * size, 14); obj("lantern", mesh("lantern", v, f, m.m), c)
    cap = Mat("cap"); cap.aov(sway=0., shine=0.); cap = cap.done(cap.principled((.03, .025, .02), .6))
    for s in (-1, 1): v, f = tube(np.stack([0 * t[:3], 0 * t[:3], s * .10 * size + np.array([-.008, 0, .008])], -1) + loc, [.058 * size] * 3, 14); obj("cap", mesh("cap", v, f, cap), c)
    d = bpy.data.lights.new("lantern", "POINT"); d.energy = power; d.color = (1., .50, .20); d.shadow_soft_size = .07; o = bpy.data.objects.new("lantern_l", d); o.location = np.array(loc) + [0, 0, .02]; c.objects.link(o)
