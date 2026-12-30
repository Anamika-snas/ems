"""Original models, all made from code: spruce, snow, broadleaf trees, blossom, leaves, grass, and the little boat."""
from blc import *
R = lambda s: np.random.default_rng(s)

# ───────────────────────── spruce ─────────────────────────
def _axis(x, droop): return np.stack([x, 0 * x, -droop * np.abs(x) ** 1.5 + droop * .55 * np.abs(x) ** 4], -1)
def _twigs(r, droop, n=22):
    out = []
    for i in range(n):
        t = .07 + .9 * (i + r.random() * .6) / n
        for side in (-1, 1):
            l = (.44 * (1 - t) ** .7 * (.35 + .65 * smooth(0, .22, t)) + .035) * r.uniform(.8, 1.15); a = math.radians(r.uniform(38, 58)); p0 = _axis(np.array([t]), droop)[0]
            s = np.linspace(0, 1, 6)[:, None]; d = np.array([math.cos(a), side * math.sin(a), -.18 - .5 * droop])
            out.append(p0 + d * l * s + np.array([0, 0, -.22 * l]) * s ** 2)
    return out
def frond(seed, droop=.24, dens=1.0):
    """One spruce branch, 1 unit long along +X: thousands of short needle blades."""
    r = R(seed); tw = _twigs(r, droop); paths = [_axis(np.linspace(0, 1, 14), droop)] + tw; V = []; stems = []
    for k, P in enumerate(paths):
        seg = np.linalg.norm(np.diff(P, axis=0), axis=1); L = seg.sum(); n = max(5, int(L * 130 * dens)); s = np.sort(r.random(n)) * L; c = np.concatenate([[0], np.cumsum(seg)])
        q = np.stack([np.interp(s, c, P[:, j]) for j in range(3)], -1); d = np.stack([np.gradient(P[:, j]) for j in range(3)], -1); T = np.stack([np.interp(s, c, d[:, j]) for j in range(3)], -1); T /= np.linalg.norm(T, axis=1, keepdims=True)
        for rep in range(4):
            ph = r.uniform(-1.9, 1.9, n) + (0 if rep % 2 else math.pi); side = np.cross(T, [0, 0, 1.]); side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-6; upv = np.cross(side, T)
            dirv = T * r.uniform(.55, .95, n)[:, None] + side * np.cos(ph)[:, None] * .75 + upv * np.sin(ph)[:, None] * .5; dirv /= np.linalg.norm(dirv, axis=1, keepdims=True)
            ln = r.uniform(.016, .034, n)[:, None]; w = np.cross(dirv, r.normal(size=(n, 3))); w /= np.linalg.norm(w, axis=1, keepdims=True) + 1e-6
            V.append(np.stack([q - w * .0023, q + w * .0023, q + dirv * ln], 1).reshape(-1, 3))
        stems.append(tube(P, np.linspace(.011 if k == 0 else .004, .0012, len(P)), 4))
    v = np.concatenate(V); parts = [(v, np.arange(len(v)).reshape(-1, 3))] + stems; return join(parts)[:2]
def snowpad(seed, droop=.24, amount=1.0, res=(88, 64)):
    """Snow lying on the same branch: a pillowy sheet that thins to nothing at its ragged edge."""
    r = R(seed); tw = _twigs(r, droop); nz = Noise(seed + 50); nx, ny = res; X, Y = np.meshgrid(np.linspace(-.02, 1.06, nx), np.linspace(-.46, .46, ny)); f = np.zeros_like(X); segs = [(_axis(np.linspace(0, 1, 9), droop), .034)] + [(P, .021) for P in tw]
    for P, w in segs:
        d2 = np.full_like(X, 9.)
        for a, b in zip(P[:-1], P[1:]):
            ab = b[:2] - a[:2]; t = np.clip(((X - a[0]) * ab[0] + (Y - a[1]) * ab[1]) / (ab @ ab + 1e-9), 0, 1); d2 = np.minimum(d2, (X - a[0] - t * ab[0]) ** 2 + (Y - a[1] - t * ab[1]) ** 2)
        f = np.maximum(f, np.exp(-d2 / (2 * w * w))) + .22 * np.exp(-d2 / (2 * w * w))
    f = np.clip(f, 0, 1.35) * (1 + .5 * nz.fbm(X * 9, Y * 9, 3)) - (.40 - .16 * amount) - .30 * np.clip(nz(X * 5 + 9, Y * 5), 0, 1); th = .052 * amount * np.clip(f, 0, 1.2) ** .6
    base = _axis(X.ravel().clip(0, 1.05), droop)[:, 2].reshape(X.shape) - np.abs(Y) * (.24 + .5 * droop) - .10 * np.abs(Y) ** 1.6; Z = base + th * (1 + .25 * nz(X * 22, Y * 22)) - .004
    F = grid_faces(nx, ny); keep = (f.ravel()[F] > 0).sum(1) >= 2; F = F[keep]; used, inv = np.unique(F, return_inverse=True); return np.stack([X, Y, Z], -1).reshape(-1, 3)[used], inv.reshape(F.shape)
def spruce(seed, H, base, skirt=.05, spread=.21):
    """Branch placements for one tree: positions, rotations, sizes; and its trunk."""
    r = R(seed); P, A, S = [], [], []; z = H * skirt; b = np.asarray(base, float); lean = r.uniform(-.012, .012, 2)
    while z < H * .985:
        t = z / H; L = H * spread * (1 - t) ** .82 * r.uniform(.88, 1.1) + .10; n = int(r.integers(5, 8)); a0 = r.random() * 6.28
        for i in range(n):
            a = a0 + i * 6.283 / n + r.normal(0, .16); pitch = math.radians(np.interp(t, [0, .5, .85, 1], [16, 6, -14, -48]) + r.normal(0, 5)); P.append(b + [lean[0] * z, lean[1] * z, z + r.normal(0, .03 * H * .1)]); A.append([r.normal(0, .12), pitch, a]); S.append(L * r.uniform(.78, 1.12))
        z += H * (.030 * (1 - t) + .012) * r.uniform(.8, 1.2)
    zz = np.linspace(0, H, 14); path = np.stack([b[0] + lean[0] * zz, b[1] + lean[1] * zz, b[2] + zz], -1); return np.array(P), np.array(A), np.array(S), tube(path, np.interp(zz / H, [0, 1], [H * .0135, .01]), 9)
def cone_tree(seed, tiers=9, n=13):
    """A far spruce, 1 unit tall: ragged tiers, a few hundred faces."""
    r = R(seed); V, F, o = [], [], 0
    for k in range(tiers):
        t = k / tiers; z0 = .06 + .90 * t; rad = .175 * (1 - t) ** .85 + .012; a = np.linspace(0, 6.283, n * 2, endpoint=False) + r.random(); rr = rad * np.where(np.arange(n * 2) % 2, r.uniform(.45, .7, n * 2), r.uniform(.85, 1.2, n * 2)); dz = -.055 * (1 - t * .5) * np.where(np.arange(n * 2) % 2, .5, 1.15)
        ring = np.stack([rr * np.cos(a), rr * np.sin(a), z0 + dz], -1); top = [[0, 0, z0 + .115 * (1 - t * .35)]]; V += [ring, np.array(top)]; i = np.arange(n * 2); F.append(np.stack([o + i, o + (i + 1) % (n * 2), np.full(n * 2, o + n * 2)], -1)); o += n * 2 + 1
    return np.concatenate(V), np.concatenate(F)

# ───────────────────────── boat ─────────────────────────
def boat(paint=(.125, .085, .34), snow=0., wet=True, seed=3):
    """A small clinker rowing boat, 3.4 m, bow towards +Y. Returns a collection of objects parented to an empty."""
    c = coll("boat_src", hide=True); L, B, D = 3.4, 1.28, .52; ns, nc = 40, 25; u = np.linspace(0, 1, ns); beam = np.interp(u, [0, .06, .35, .6, .85, .97, 1], [.60, .70, .97, 1, .60, .16, .015]) * B / 2; keel = -.34 + .10 * np.interp(u, [0, .5, .8, 1], [.35, 0, .55, 3.0]); sheer = .16 + .20 * np.abs(u - .42) ** 2 * 3.4 + .04 * u
    a = np.linspace(-1, 1, nc); q = np.sign(a) * np.abs(a) ** .8; prof = np.abs(a) ** 2.3
    X = beam[:, None] * q[None]; Z = keel[:, None] + (sheer - keel)[:, None] * prof[None]; Y = (u[:, None] - .5) * L + 0 * X + (.10 * prof[None] * (u[:, None] > .93))
    lap = .030 * (((np.abs(a) * 5.5) % 1)[None]); out = np.stack([X * (1 + lap * 1.2), Y, Z - lap * .4], -1).reshape(-1, 3); inn = np.stack([X * .955, Y * .985, Z + .022], -1).reshape(-1, 3); F = grid_faces(nc, ns)
    def wood(name, col, dark, rough, scale=9., painted=None):
        m = Mat(name); p = m.n("ShaderNodeTexCoord").outputs["Object"]; mp = m.n("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (6, .8, 6); m.l(p, mp.inputs[0]); g = m.noise(scale, 8, .65, mp.outputs[0]); cc = m.ramp(g, [(.32, dark), (.62, col)])
        if painted: w = m.noise(3.2, 7, .7, mp.outputs[0]); cc = m.mix(m.ramp(w, [(.60, (0, 0, 0)), (.69, (1, 1, 1))]), m.mix(g, tuple(x * .72 for x in painted), tuple(x * 1.55 for x in painted)), cc)
        m.aov(sway=0., shine=0.); return m.done(m.principled(cc, rough, m.bump(g, .35, .01), spec=.35))
    hull = wood("hull", (.30, .20, .125), (.10, .065, .045), .62, painted=paint); inside = wood("inside", (.36, .25, .16), (.13, .085, .055), .7)
    obj("hull", mesh("hull", out, F, hull), c); obj("inner", mesh("inner", inn, F[:, ::-1], inside), c)
    for sgn in (0, -1):
        e = out.reshape(ns, nc, 3)[:, sgn]; obj("rail", mesh("rail", *tube(e + [0, 0, .012], np.full(ns, .026), 6), inside), c)
    tr = np.concatenate([out.reshape(ns, nc, 3)[0], [[0, -.5 * L, sheer[0]]]]); obj("transom", mesh("transom", tr, np.stack([np.arange(nc - 1), np.arange(1, nc), np.full(nc - 1, nc)], -1), hull, False), c)
    for y, w in ((-1.15, .30), (-.05, .24), (.85, .22)):
        k = np.interp(y / L + .5, u, beam) * .93; zz = .03; v = np.array([[sx * k, y + sy * w / 2, zz + sz * .016] for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)]); obj("seat", mesh("seat", v, [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]], inside, False), c)
    for s in (-1, 1):
        p = np.linspace([s * .30, -1.45, .10], [s * .34, 1.15, .16], 12); obj("oar", mesh("oar", *tube(p, np.interp(np.arange(12), [0, 9, 10, 11], [.019, .022, .060, .055]), 7), inside), c)
    if snow:
        nz = Noise(seed); gx, gy = np.meshgrid(np.linspace(-1, 1, 40), np.linspace(.01, .985, 90)); bw = np.interp(gy, u, beam) * 1.05; sh = np.interp(gy, u, sheer); x = gx * bw; y = (gy - .5) * L; h = sh - .10 * (1 - np.abs(gx) ** 4) + snow * (.10 + .09 * nz.fbm(x * 1.6, y * 1.6, 4) + .07 * (1 - gx ** 2)) * np.clip((1 - np.abs(gx)) * 9, 0, 1) ** .5
        obj("snowfill", mesh("snowfill", np.stack([x, y, h], -1), grid_faces(40, 90), snow_mat("boat_snow")), c)
    return c
def place(c, loc, rot, scale=1., to=None):
    """Put a whole source collection in the scene as one instance."""
    e = bpy.data.objects.new("inst_" + c.name, None); e.instance_type = "COLLECTION"; e.instance_collection = c; e.location = loc; e.rotation_euler = rot; e.scale = (scale,) * 3; (to or bpy.context.scene.collection).objects.link(e); return e

# ───────────────────────── materials used in more than one season ─────────────────────────
def snow_mat(name, tint=(.86, .91, .98), grain=1.):
    m = Mat(name); p = m.geo(); h = m.math("ADD", m.math("MULTIPLY", m.noise(1.7, 5, .55, p), .6), m.math("MULTIPLY", m.noise(38, 3, .6, p), .05 * grain)); m.aov(sway=0., shine=0.); return m.done(m.principled(tint, .62, m.bump(h, .35, .12), spec=.35, sub=.12, subcol=(.25, .45, .8)))
def needle_mat(name, a=(.012, .030, .026), b=(.030, .062, .048), sway=1.):
    m = Mat(name); m.aov(sway=sway, shine=0.); return m.done(m.leaf(m.mix(m.rand(), a, b), .18, .55))
def bark_mat(name, a=(.045, .034, .028), b=(.13, .10, .082), scale=5., strength=.8, sway=0.):
    m = Mat(name); p = m.n("ShaderNodeTexCoord").outputs["Object"]; mp = m.n("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 1, .22); m.l(p, mp.inputs[0]); g = m.noise(scale, 9, .68, mp.outputs[0], .5); m.aov(sway=sway, shine=0.); return m.done(m.principled(m.ramp(g, [(.33, a), (.66, b)]), .86, m.bump(g, strength, .05), spec=.2))

# ───────────────────────── broadleaf trees ─────────────────────────
def grow(seed, H, trunk_r, levels=4, lean=(0, 0), split=.42, spread=.62, up=.16, kids=(3, 5), gnarl=.10, first=.45):
    """A branching skeleton: list of (path, radii, level) and the twig tips where leaves go."""
    r = R(seed); segs, tips = [], []
    def limb(p, d, L, rad, lv):
        n = max(5, int(9 - lv)); P = [p]; q = d / np.linalg.norm(d)
        for i in range(n):
            q = q + r.normal(0, gnarl * (1 + .35 * lv), 3) + np.array([0, 0, up * (.35 if lv else .05)]) / n * 2; q /= np.linalg.norm(q); P.append(P[-1] + q * L / n)
        P = np.array(P); end = rad * (.55 if lv < levels else .25); segs.append((P, np.linspace(rad, end, len(P)), lv))
        if lv >= levels: tips.extend(P[2:]); return
        k = int(r.integers(kids[0], kids[1] + 1)); a0 = r.random() * 6.28
        for i in range(k + (2 if lv == 0 else 0)):
            t = r.uniform(first if lv == 0 else .35, 1.) if i else 1.; j = min(n, int(t * n)); base = P[j]; ax = P[j] - P[j - 1]; ax /= np.linalg.norm(ax); a = a0 + i * 2.4 + r.normal(0, .3); o = np.cross(ax, [.3, .7, .2]); o /= np.linalg.norm(o); o2 = np.cross(ax, o); s = spread * r.uniform(.7, 1.25) * (.45 if i == 0 else 1); nd = ax * math.cos(s) + (o * math.cos(a) + o2 * math.sin(a)) * math.sin(s); limb(base, nd, L * r.uniform(.55, .80) * (1 if lv else .85), end * r.uniform(.62, .92) * (1 if i == 0 else .8), lv + 1)
    limb(np.zeros(3), np.array([lean[0], lean[1], 1.]), H * split, trunk_r, 0); return segs, np.array(tips)
def tree_mesh(segs, sides=(12, 8, 6, 4, 3, 3), flare=1.35):
    parts = []
    for P, rad, lv in segs:
        rad = np.array(rad); rad[0] *= flare if lv == 0 else 1.; parts.append(tube(P, rad, sides[min(lv, len(sides) - 1)]))
    return join(parts)[:2]
def leaf_shape(kind):
    """Outline halves -> small folded leaf, 1 unit long along +X."""
    if kind == "beech": x = np.array([0, .12, .32, .55, .78, 1.]); w = np.array([.01, .15, .27, .27, .15, 0.])
    elif kind == "petal": x = np.array([0, .18, .45, .72, .92, .86]); w = np.array([.03, .16, .33, .40, .24, 0.])
    else: x = np.array([0, .25, .6, 1.]); w = np.array([.02, .20, .20, 0.])
    n = len(x); mid = np.stack([x, 0 * x, .06 * np.sin(x * 3)], -1); L = np.stack([x, w, .10 * w + mid[:, 2] + .06], -1); Rr = L * [1, -1, 1]; v = np.concatenate([mid, L, Rr]); i = np.arange(n - 1); f = np.concatenate([np.stack([i, i + 1, i + 1 + n, i + n], -1), np.stack([i, i + 2 * n, i + 1 + 2 * n, i + 1], -1)]); return v, f
def maple_shape():
    a = np.radians([-168, -140, -112, -92, -70, -52, -36, -20, 0, 20, 36, 52, 70, 92, 112, 140, 168]); rr = np.array([.22, .34, .30, .62, .34, .46, .86, .44, 1.0, .44, .86, .46, .34, .62, .30, .34, .22]); v = np.stack([rr * np.cos(a) * .62 + .30, rr * np.sin(a) * .62, .10 * rr ** 2], -1); v = np.concatenate([[[.22, 0, 0]], v]); i = np.arange(1, len(a)); return v, np.stack([np.zeros_like(i), i, i + 1], -1)
def leaf_cluster(seed, n=26, size=.085, rad=.34, kind="beech", droop=.35):
    r = R(seed); v0, f0 = maple_shape() if kind == "maple" else leaf_shape(kind); V, F = [], []
    d = r.normal(size=(n, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True); p = d * (r.random(n) ** .5 * rad)[:, None] * [1, 1, .62]
    for i in range(n):
        e = Euler((r.uniform(-1.0, 1.0), r.uniform(-.4, 1.2) * droop * 2, r.uniform(0, 6.28))).to_matrix(); V.append(v0 * size * r.uniform(.7, 1.25) @ np.array(e).T + p[i]); F.append(f0 + i * len(v0))
    return np.concatenate(V), np.concatenate(F)
