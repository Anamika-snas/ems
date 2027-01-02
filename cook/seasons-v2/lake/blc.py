"""Shared Blender helpers: numpy noise, mesh building, instancing, materials, rendering to .npz passes."""
import bpy, math, os, sys, time
import numpy as np
from mathutils import Vector, Matrix, Euler

# ───────────────────────── noise ─────────────────────────
class Noise:
    def __init__(s, seed=0):
        r = np.random.default_rng(seed); s.p = np.tile(r.permutation(256), 3).astype(np.int32)
        a = r.random(256) * 2 * np.pi; s.gx, s.gy = np.cos(a).astype(np.float32), np.sin(a).astype(np.float32)
    def d(s, x, y):
        """Gradient noise with analytic derivatives: value, d/dx, d/dy."""
        x = np.asarray(x, np.float32); y = np.asarray(y, np.float32)
        xi = np.floor(x); yi = np.floor(y); fx, fy = x - xi, y - yi; xi = xi.astype(np.int64) & 255; yi = yi.astype(np.int64) & 255
        u = fx ** 3 * (fx * (fx * 6 - 15) + 10); v = fy ** 3 * (fy * (fy * 6 - 15) + 10)
        du = 30 * fx * fx * (fx * (fx - 2) + 1); dv = 30 * fy * fy * (fy * (fy - 2) + 1)
        p = s.p; A = p[xi] + yi; B = p[xi + 1] + yi
        h = [p[A], p[B], p[A + 1], p[B + 1]]
        gx = [s.gx[i] for i in h]; gy = [s.gy[i] for i in h]
        va = gx[0] * fx + gy[0] * fy; vb = gx[1] * (fx - 1) + gy[1] * fy; vc = gx[2] * fx + gy[2] * (fy - 1); vd = gx[3] * (fx - 1) + gy[3] * (fy - 1)
        k = va - vb - vc + vd
        n = va + u * (vb - va) + v * (vc - va) + u * v * k
        dx = gx[0] + u * (gx[1] - gx[0]) + v * (gx[2] - gx[0]) + u * v * (gx[0] - gx[1] - gx[2] + gx[3]) + du * (v * k + vb - va)
        dy = gy[0] + u * (gy[1] - gy[0]) + v * (gy[2] - gy[0]) + u * v * (gy[0] - gy[1] - gy[2] + gy[3]) + dv * (u * k + vc - va)
        return n, dx, dy
    def __call__(s, x, y): return s.d(x, y)[0]
    def fbm(s, x, y, o=5, lac=2.0, g=.5):
        a, t, n = 1., 0., 0.
        for i in range(o): t = t + a * s(x * lac ** i + 17.3 * i, y * lac ** i - 9.1 * i); n += a; a *= g
        return t / n
    def ridged(s, x, y, o=6, lac=2.03, g=.5):
        a, t, w, n = 1., 0., 1., 0.
        for i in range(o):
            r = (1 - np.abs(s(x * lac ** i + 31.7 * i, y * lac ** i + 5.9 * i)) * 1.9); r = np.clip(r, 0, 1) ** 2 * w; w = np.clip(r * 1.6, 0, 1); t = t + a * r; n += a; a *= g
        return t / n
    def eroded(s, x, y, o=10):
        """Fbm whose detail fades on slopes, which reads as eroded rock."""
        t, a, dx, dy = 0., 1., 0., 0.
        for i in range(o):
            n, nx, ny = s.d(x, y); dx = dx + nx; dy = dy + ny; t = t + a * n / (1 + dx * dx + dy * dy); a *= .5
            x, y = (1.6 * x + 1.2 * y), (-1.2 * x + 1.6 * y)
        return t
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

# ───────────────────────── scene ─────────────────────────
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; w = bpy.data.worlds.new("w"); s.world = w; w.use_nodes = True; return s
def coll(name, parent=None, hide=False):
    c = bpy.data.collections.new(name)
    if not hide: (parent or bpy.context.scene.collection).children.link(c)
    return c
def mesh(name, v, f, mat=None, smooth_=True, attrs=None):
    v = np.asarray(v, np.float32).reshape(-1, 3); me = bpy.data.meshes.new(name)
    fs = f if isinstance(f, list) and len(f) and isinstance(f[0], np.ndarray) and f[0].ndim == 2 else [np.asarray(f, np.int32)]
    fs = [np.asarray(x, np.int32) for x in fs if len(x)]
    me.vertices.add(len(v)); me.vertices.foreach_set("co", v.ravel())
    loops = np.concatenate([x.ravel() for x in fs]); me.loops.add(len(loops)); me.loops.foreach_set("vertex_index", loops)
    starts, o = [], 0
    for x in fs: starts.append(o + np.arange(len(x)) * x.shape[1]); o += x.size
    starts = np.concatenate(starts).astype(np.int32); me.polygons.add(len(starts)); me.polygons.foreach_set("loop_start", starts)
    me.update(calc_edges=True); me.validate()
    me.polygons.foreach_set("use_smooth", np.full(len(me.polygons), smooth_))
    for k, a in (attrs or {}).items():
        a = np.asarray(a, np.float32)
        if a.ndim == 1: me.attributes.new(k, "FLOAT", "POINT").data.foreach_set("value", a)
        else: me.attributes.new(k, "FLOAT_VECTOR", "POINT").data.foreach_set("vector", a.ravel())
    if mat: me.materials.append(mat)
    return me
def obj(name, me, c=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    o = bpy.data.objects.new(name, me); o.location = loc; o.rotation_euler = rot; o.scale = scale; (c or bpy.context.scene.collection).objects.link(o); return o
def grid_faces(nx, ny):
    i = np.arange(nx * ny).reshape(ny, nx); return np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)
def join(parts):
    """Join (verts, faces[, attr dict]) parts into one."""
    vs, f3, f4, at, o = [], [], [], {}, 0
    for p in parts:
        v, f = np.asarray(p[0], np.float32).reshape(-1, 3), np.asarray(p[1], np.int32)
        (f3 if f.shape[1] == 3 else f4).append(f + o); vs.append(v); o += len(v)
        for k, a in (p[2] if len(p) > 2 else {}).items(): at.setdefault(k, []).append(np.asarray(a, np.float32))
    F = [np.concatenate(x) for x in (f3, f4) if x]
    return np.concatenate(vs), F, {k: np.concatenate(a) for k, a in at.items()}
def tube(path, rad, n=8, cap=False):
    """Tapered tube along a path (N x 3) with radii (N)."""
    P = np.asarray(path, np.float32); R = np.asarray(rad, np.float32); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    up = np.where(np.abs(T[:, 2:3]) > .9, np.array([[1, 0, 0]], np.float32), np.array([[0, 0, 1]], np.float32))
    U = np.cross(T, up); U /= np.linalg.norm(U, axis=1, keepdims=True) + 1e-9; V = np.cross(T, U)
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    v = P[:, None] + R[:, None, None] * (np.cos(a)[None, :, None] * U[:, None] + np.sin(a)[None, :, None] * V[:, None])
    i = np.arange(len(P) * n).reshape(len(P), n); j = np.roll(i, -1, 1)
    return v.reshape(-1, 3), np.stack([i[:-1], j[:-1], j[1:], i[1:]], -1).reshape(-1, 4)

_inst = {}
def scatter(name, variants, pts, rot, scl, idx=None, c=None):
    """Instance the objects of collection `variants` on points (geometry nodes, so thousands cost no memory)."""
    n = len(pts); me = bpy.data.meshes.new(name); me.vertices.add(n); me.vertices.foreach_set("co", np.asarray(pts, np.float32).ravel())
    scl = np.asarray(scl, np.float32); scl = np.repeat(scl[:, None], 3, 1) if scl.ndim == 1 else scl
    me.attributes.new("rot", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", np.asarray(rot, np.float32).ravel())
    me.attributes.new("scl", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", scl.ravel())
    idx = np.random.default_rng(len(pts)).integers(0, max(1, len(variants.objects)), n) if idx is None else idx
    me.attributes.new("idx", "INT", "POINT").data.foreach_set("value", np.asarray(idx, np.int32))
    o = obj(name, me, c); m = o.modifiers.new("i", "NODES")
    if variants.name not in _inst:
        g = bpy.data.node_groups.new("inst_" + variants.name, "GeometryNodeTree"); g.interface.new_socket("G", in_out="INPUT", socket_type="NodeSocketGeometry"); g.interface.new_socket("G", in_out="OUTPUT", socket_type="NodeSocketGeometry")
        N, L = g.nodes, g.links; gi, go = N.new("NodeGroupInput"), N.new("NodeGroupOutput"); ci = N.new("GeometryNodeCollectionInfo"); ci.inputs["Collection"].default_value = variants; ci.inputs["Separate Children"].default_value = True; ci.inputs["Reset Children"].default_value = True
        ip = N.new("GeometryNodeInstanceOnPoints"); ip.inputs["Pick Instance"].default_value = True
        def attr(nm, t): a = N.new("GeometryNodeInputNamedAttribute"); a.data_type = t; a.inputs["Name"].default_value = nm; return next(s for s in a.outputs if s.enabled and s.name == "Attribute")
        e = N.new("FunctionNodeEulerToRotation"); L.new(attr("rot", "FLOAT_VECTOR"), e.inputs[0]); L.new(e.outputs[0], ip.inputs["Rotation"]); L.new(attr("scl", "FLOAT_VECTOR"), ip.inputs["Scale"]); L.new(attr("idx", "INT"), ip.inputs["Instance Index"])
        L.new(gi.outputs[0], ip.inputs["Points"]); L.new(next(s for s in ci.outputs if s.enabled), ip.inputs["Instance"]); L.new(ip.outputs[0], go.inputs[0]); _inst[variants.name] = g
    m.node_group = _inst[variants.name]; return o

# ───────────────────────── materials ─────────────────────────
class Mat:
    """Tiny node-material builder."""
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.t.nodes.clear(); s.out = s.t.nodes.new("ShaderNodeOutputMaterial")
    def n(s, t, **kw):
        x = s.t.nodes.new(t)
        for k, v in kw.items():
            if k.startswith("i_"): x.inputs[k[2:].replace("_", " ")].default_value = v
            else: setattr(x, k, v)
        return x
    def l(s, a, b): s.t.links.new(a, b)
    def ramp(s, fac, stops, interp="LINEAR"):
        r = s.n("ShaderNodeValToRGB"); e = r.color_ramp; e.interpolation = interp
        while len(e.elements) < len(stops): e.elements.new(.5)
        for el, (p, c) in zip(e.elements, stops): el.position = p; el.color = (*c, 1) if len(c) == 3 else c
        if fac is not None: s.l(fac, r.inputs[0])
        return r.outputs[0]
    def noise(s, scale, detail=6, rough=.55, coord=None, dist=0.):
        x = s.n("ShaderNodeTexNoise"); x.inputs["Scale"].default_value = scale; x.inputs["Detail"].default_value = detail; x.inputs["Roughness"].default_value = rough; x.inputs["Distortion"].default_value = dist
        if coord is not None: s.l(coord, x.inputs["Vector"])
        return x.outputs[0]
    def math(s, op, a, b=0., clamp=False):
        x = s.n("ShaderNodeMath"); x.operation = op; x.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if hasattr(v, "is_output"): s.l(v, x.inputs[i])
            else: x.inputs[i].default_value = v
        return x.outputs[0]
    def mix(s, f, a, b):
        x = s.n("ShaderNodeMix"); x.data_type = "RGBA"
        for sock, v in ((x.inputs[0], f), (x.inputs[6], a), (x.inputs[7], b)):
            if hasattr(v, "is_output"): s.l(v, sock)
            elif isinstance(v, (int, float)): sock.default_value = v
            else: sock.default_value = (*v, 1)
        return x.outputs[2]
    def geo(s, k="Position"): return s.n("ShaderNodeNewGeometry").outputs[k]
    def attr(s, k): a = s.n("ShaderNodeAttribute"); a.attribute_name = k; return a.outputs["Fac"]
    def rand(s): return s.n("ShaderNodeObjectInfo").outputs["Random"]
    def up(s): x = s.n("ShaderNodeSeparateXYZ"); s.l(s.geo("Normal"), x.inputs[0]); return x.outputs[2]
    def xyz(s, v): x = s.n("ShaderNodeSeparateXYZ"); s.l(v, x.inputs[0]); return x.outputs
    def bump(s, h, strength=.4, dist=.1):
        b = s.n("ShaderNodeBump"); b.inputs["Strength"].default_value = strength; b.inputs["Distance"].default_value = dist; s.l(h, b.inputs["Height"]); return b.outputs[0]
    def aov(s, **kw):
        for k, v in kw.items():
            a = s.n("ShaderNodeOutputAOV"); a.aov_name = k
            if hasattr(v, "is_output"): s.l(v, a.inputs["Value"])
            else: a.inputs["Value"].default_value = v
        return s
    def principled(s, color, rough=.8, normal=None, spec=.3, trans=0., sub=0., subcol=None, metal=0.):
        b = s.n("ShaderNodeBsdfPrincipled")
        for sock, v in (("Base Color", color), ("Roughness", rough)):
            if hasattr(v, "is_output"): s.l(v, b.inputs[sock])
            else: b.inputs[sock].default_value = (*v, 1) if sock == "Base Color" else v
        b.inputs["Specular IOR Level"].default_value = spec; b.inputs["Metallic"].default_value = metal
        if normal is not None: s.l(normal, b.inputs["Normal"])
        if sub: b.inputs["Subsurface Weight"].default_value = sub; b.inputs["Subsurface Radius"].default_value = subcol or (.3, .5, .8); b.inputs["Subsurface Scale"].default_value = .08
        return b.outputs[0]
    def leaf(s, color, trans=.45, rough=.6, spec=.25, tcolor=None):
        """Diffuse + translucent: leaves, petals and blades glow when the light is behind them."""
        t = s.n("ShaderNodeBsdfTranslucent"); m = s.n("ShaderNodeMixShader"); m.inputs[0].default_value = trans; p = s.principled(color, rough, spec=spec)
        tc = tcolor if tcolor is not None else color
        if hasattr(tc, "is_output"): s.l(tc, t.inputs[0])
        else: t.inputs[0].default_value = (*tc, 1)
        s.l(p, m.inputs[1]); s.l(t.outputs[0], m.inputs[2]); return m.outputs[0]
    def done(s, surf): s.l(surf, s.out.inputs[0]); return s.m

def lamp(az, el, strength, color, angle=.6, name="sun"):
    """Directional light coming FROM azimuth `az` (0 = straight ahead of the camera, + = right) and elevation `el`, degrees."""
    d = bpy.data.lights.new(name, "SUN"); d.energy = strength; d.color = color; d.angle = math.radians(angle); o = bpy.data.objects.new(name, d); bpy.context.scene.collection.objects.link(o); o.visible_glossy = False   # its reflection is painted in the grade
    a, e = math.radians(az), math.radians(el); v = Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))); o.rotation_euler = v.to_track_quat("Z", "Y").to_euler(); return o
def world(stops, strength=1., glow=None):
    """Vertical gradient dome (elevation 0..90 deg -> 0..1), optional soft glow at (az, el, power, color, gain) for reflections."""
    w = bpy.context.scene.world; t = w.node_tree; t.nodes.clear(); M = Mat.__new__(Mat); M.m = w; M.t = t; M.out = t.nodes.new("ShaderNodeOutputWorld")
    g = M.n("ShaderNodeTexCoord").outputs["Generated"]; z = M.xyz(g)[2]; ez = M.math("DIVIDE", M.math("ARCSINE", z), math.pi / 2, True); col = M.ramp(ez, stops)
    if glow:
        for az, el, pw, c, gain in (glow if isinstance(glow, list) else [glow]):
            a, e = math.radians(az), math.radians(el); d = M.n("ShaderNodeVectorMath"); d.operation = "DOT_PRODUCT"; M.l(g, d.inputs[0]); d.inputs[1].default_value = (math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))
            k = M.math("MULTIPLY", M.math("POWER", M.math("MAXIMUM", d.outputs["Value"], 0.), pw), gain); mm = M.n("ShaderNodeMix"); mm.data_type = "RGBA"; mm.blend_type = "ADD"; mm.clamp_factor = False; M.l(k, mm.inputs[0]); M.l(col, mm.inputs[6]); mm.inputs[7].default_value = (*c, 1); col = mm.outputs[2]
    b = M.n("ShaderNodeBackground"); M.l(col, b.inputs[0]); b.inputs[1].default_value = strength; M.l(b.outputs[0], M.out.inputs[0])
def camera(h=1.7, fov=54, horizon=.6, aspect=16 / 9, pan=0., fstop=0., focus=30., x=0., y=0.):
    """Level camera looking along +Y; the horizon sits at `horizon` (0 top, 1 bottom) by lens shift, so trunks stay upright."""
    c = bpy.data.cameras.new("cam"); o = bpy.data.objects.new("cam", c); bpy.context.scene.collection.objects.link(o); o.location = (x, y, h); o.rotation_euler = (math.pi / 2, 0, -math.radians(pan))
    c.sensor_fit = "HORIZONTAL"; c.sensor_width = 36; c.angle = math.radians(fov); H = 1 / aspect; c.shift_y = (horizon - .5) * H / max(1, H) if aspect < 1 else (horizon - .5) * H
    c.clip_end = 60000; c.clip_start = .02
    if fstop: c.dof.use_dof = True; c.dof.focus_distance = focus; c.dof.aperture_fstop = fstop
    bpy.context.scene.camera = o; return o

def render(out, w, h, spp=32, only=None, aovs=("sway", "shine"), threads=int(os.environ.get("BT","14")), adaptive=.02, bounces=(5, 3, 2, 3)):
    """Render the visible collections with a clear sky; passes go to <out>.npz as float16: rgba (premultiplied, linear), z, and the AOVs."""
    out = os.path.abspath(out); s = bpy.context.scene; s.render.engine = "CYCLES"; s.cycles.device = "CPU"; s.cycles.samples = spp; s.cycles.use_denoising = True; s.cycles.denoiser = "OPENIMAGEDENOISE"; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = adaptive
    s.cycles.max_bounces, s.cycles.diffuse_bounces, s.cycles.glossy_bounces, s.cycles.transmission_bounces = bounces; s.cycles.transparent_max_bounces = 6; s.cycles.sample_clamp_indirect = 4; s.cycles.sample_clamp_direct = 40; s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.render.threads_mode = "FIXED"; s.render.threads = threads; s.render.film_transparent = True; s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    vl = s.view_layers[0]; vl.use_pass_z = True
    for a in aovs:
        if a not in [x.name for x in vl.aovs]: x = vl.aovs.add(); x.name = a; x.type = "VALUE"
    mirror = bool(only) and tuple(only) == ("BG",) and "FG" in bpy.data.collections   # the near things stay as reflections in the water
    for lc in vl.layer_collection.children: lc.exclude = bool(only) and lc.name not in only and not (mirror and lc.name == "FG")
    for o in (bpy.data.collections["FG"].objects if "FG" in bpy.data.collections else ()): o.visible_camera = not mirror; o.visible_shadow = not mirror
    im = s.render.image_settings
    if hasattr(im, "media_type"): im.media_type = "MULTI_LAYER_IMAGE"
    im.file_format = "OPEN_EXR_MULTILAYER"; im.color_depth = "32"; im.exr_codec = "ZIP"; s.render.filepath = out + ".exr"; t = time.time(); bpy.ops.render.render(write_still=True)
    import OpenImageIO as oiio
    f = oiio.ImageInput.open(out + ".exr"); ch, i = {}, 0
    while f.seek_subimage(i, 0):
        n = [c.replace("ViewLayer.", "") for c in f.spec().channelnames]; p = f.read_image(i, 0, 0, len(n), "float"); ch.update({k: p[..., j] for j, k in enumerate(n)}); i += 1
    f.close()
    d = {"rgba": np.clip(np.stack([ch["Combined." + c] for c in "RGBA"], -1), 0, 6e4).astype(np.float16), "z": np.clip(ch["Depth.Z"], 0, 6e4).astype(np.float32)}
    for x in aovs: d[x] = next(v for k, v in ch.items() if k.startswith(x + ".")).astype(np.float16)
    np.savez(out + ".npz", **d); os.remove(out + ".exr"); print(f"RENDERED {out} {w}x{h} {spp}spp {time.time() - t:.1f}s", flush=True)
