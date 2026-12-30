"""Terrain, water and tree placement shared by the green seasons."""
from assets import *
def sheet(name, x0, x1, y0, y1, nx, ny, hf, mat, c, cut=None, pw=1.):
    X, Y = np.meshgrid(np.linspace(x0, x1, nx), y0 + (y1 - y0) * np.linspace(0, 1, ny) ** pw); Z = hf(X, Y); F = grid_faces(nx, ny)
    if cut is not None: F = F[Z.ravel()[F].max(1) > cut]
    return obj(name, mesh(name, np.stack([X, Y, Z], -1), F, mat), c)
def fan(name, y0, y1, spread, nx, ny, hf, mat, c, cut=None, pw=1.7):
    """Ground that widens with distance, so detail stays near the camera."""
    X, Y = np.meshgrid(np.linspace(-1, 1, nx), y0 + (y1 - y0) * np.linspace(0, 1, ny) ** pw); X = X * (spread[0] + Y * spread[1]); Z = hf(X, Y); F = grid_faces(nx, ny)
    if cut is not None: F = F[Z.ravel()[F].max(1) > cut]
    return obj(name, mesh(name, np.stack([X, Y, Z], -1), F, mat), c)
def water(name, x0, x1, y0, y1, c, deep=(.010, .022, .024), rough=.03, ripple=(.35, .10, .10), scale=1., z=0., wind=0.):
    """Calm lake: mirror with small ripples that are finer near the shore."""
    m = Mat(name); p = m.geo(); mp = m.n("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (.9 * scale, .42 * scale, 1); m.l(p, mp.inputs[0]); a = m.noise(1.1, 5, .5, mp.outputs[0], .3); mp2 = m.n("ShaderNodeMapping"); mp2.inputs["Scale"].default_value = (.10 * scale, .035 * scale, 1); m.l(p, mp2.inputs[0]); b = m.noise(1., 4, .5, mp2.outputs[0], .4)
    h = m.math("ADD", m.math("MULTIPLY", a, m.math("ADD", .35, m.math("MULTIPLY", b, 1.3))), m.math("MULTIPLY", b, wind)); g = m.n("ShaderNodeBsdfPrincipled"); g.inputs["Base Color"].default_value = (*deep, 1); g.inputs["Roughness"].default_value = rough; g.inputs["IOR"].default_value = 1.333; g.inputs["Specular IOR Level"].default_value = .5; m.l(m.bump(h, ripple[0], ripple[1]), g.inputs["Normal"]); m.aov(sway=0., shine=1.); m.done(g.outputs[0])
    return obj(name, mesh(name, [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [[0, 1, 2, 3]], m.m, False), c)
def forest_tree(seed, H, src, bark, leafm, clusters=1100, kind="beech", size=.10, rad=.42, n=20, trunk=.020, levels=4, first=.42, split=.46, spread=.62, squash=1.):
    """One whole broadleaf tree (wood + leaves as two meshes) in collection `src`; leaves carry a colour value `c`."""
    segs, tips = grow(seed, H, H * trunk, levels, first=first, split=split, spread=spread, gnarl=.09); r = R(seed + 5); obj(f"w{seed}", mesh(f"w{seed}", *tree_mesh(segs), bark), src)
    t = tips[r.integers(0, len(tips), clusters)] + r.normal(0, .16, (clusters, 3)); kit = [leaf_cluster(k, n, size, rad, kind) for k in range(4)]; V, F, A, o = [], [], [], 0
    for i, p in enumerate(t):
        v, f = kit[i % 4]; a = r.random() * 6.28; ca, sa = math.cos(a), math.sin(a); s = r.uniform(.7, 1.35); q = v * s; q = np.stack([q[:, 0] * ca - q[:, 1] * sa, q[:, 0] * sa + q[:, 1] * ca, q[:, 2] * squash], -1) + p; V.append(q); F.append(f + o); o += len(v); A.append(np.repeat(np.clip(r.normal(.5, .20) + r.normal(0, .12, n), 0, 1), len(v) // n))
    obj(f"l{seed}", mesh(f"l{seed}", np.concatenate(V), np.concatenate(F), leafm, True, {"c": np.concatenate(A)}), src); return src
def leaf_mat(name, stops, sway=.6, trans=.5, tint=None, boost=1.25):
    m = Mat(name); k = m.math("ADD", m.math("MULTIPLY", m.attr("c"), .72), m.math("MULTIPLY", m.rand(), .28)); col = m.ramp(k, stops); m.aov(sway=sway, shine=0.); return m.done(m.leaf(col, trans, .55, tcolor=m.ramp(k, [(p, tuple(min(1, x * boost) for x in c)) for p, c in stops])))
