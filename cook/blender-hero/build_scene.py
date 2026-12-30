"""Blender 5.x headless: iPhone floating in a dark violet studio, camera from cam.json (solve_cam.py).
usage: blender -b -P build_scene.py -- --frames 0,120,240 --out DIR [--scale 100] [--samples 128] [--track track.json] [--save scene.blend]
Units: metres in Blender (the phone is modelled in mm and scaled by 0.001). Screen plane z=0 is the glass top."""
import bpy, bmesh, math, json, sys, os
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default
HERE = os.path.dirname(os.path.abspath(__file__))
S = 0.001                                   # mm -> m

# ---------- reset ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
scn = bpy.context.scene
scn.unit_settings.system = "METRIC"

# ---------- helpers ----------
def mat(name, base, metal=0.0, rough=0.5, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*base, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    for k, v in kw.items():
        b.inputs[k.replace("_", " ")].default_value = v
    return m

def rrect(w, h, r, seg=14):
    pts = []
    for cx, cy, a0 in ((w/2-r, h/2-r, 0), (-w/2+r, h/2-r, 90), (-w/2+r, -h/2+r, 180), (w/2-r, -h/2+r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def slab(name, w, h, r, z0, z1, material, bevel=0.0, bevel_seg=4, seg=14):
    """Rounded-rectangle slab from z0 (back) to z1 (front), in mm."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    pts = rrect(w, h, r, seg)
    v0 = [bm.verts.new((x, y, z0)) for x, y in pts]; v1 = [bm.verts.new((x, y, z1)) for x, y in pts]
    bm.faces.new(v0[::-1]); bm.faces.new(v1)
    n = len(pts)
    for i in range(n):
        bm.faces.new((v0[i], v0[(i+1) % n], v1[(i+1) % n], v1[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); scn.collection.objects.link(ob)
    ob.data.materials.append(material); ob.scale = (S, S, S)
    if bevel > 0:
        md = ob.modifiers.new("bevel", "BEVEL"); md.width = bevel; md.segments = bevel_seg; md.limit_method = "ANGLE"; md.angle_limit = math.radians(35)
        md.harden_normals = False
    return ob

def smooth(ob, angle=40):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    ob.select_set(False)

def box(name, sx, sy, sz, loc, material, bevel=0.25):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(loc[0]*S, loc[1]*S, loc[2]*S))
    ob = bpy.context.active_object; ob.name = name; ob.scale = (sx*S, sy*S, sz*S)
    ob.data.materials.append(material)
    md = ob.modifiers.new("bevel", "BEVEL"); md.width = bevel/ max(1e-6, 1) * 1.0 / 1000 / 1.0 if False else bevel*S/ max(sx, sy, sz, 1e-6) * 0 + 0.0
    ob.modifiers.remove(md)
    return ob

# ---------- materials ----------
TITAN = mat("titanium", (0.085, 0.105, 0.20), metal=1.0, rough=0.26)
BLACK = mat("glass", (0.003, 0.003, 0.005), rough=0.05, Specular_IOR_Level=0.6)
PANEL = mat("panel", (0.0012, 0.0012, 0.002), rough=0.035, Specular_IOR_Level=0.7)
BTN = mat("button", (0.10, 0.12, 0.22), metal=1.0, rough=0.32)
CYC = mat("cyc", (0.125, 0.108, 0.160), rough=0.7, Specular_IOR_Level=0.25)

# ---------- phone (mm, centre of screen at origin, +z toward viewer, glass top at z=0) ----------
BW, BH, BT = 77.6, 163.4, 8.75
body = slab("body", BW, BH, 11.8, -BT, -0.45, TITAN, bevel=1.5, bevel_seg=6, seg=16)
glass = slab("glass", BW - 0.7, BH - 0.7, 11.45, -0.46, 0.0, BLACK, bevel=0.18, bevel_seg=3, seg=16)
SW, SH = 73.6, 159.2                          # the 390x844 screen rect the page paints
screen = slab("screen", SW, SH, 9.8, -0.02, 0.012, PANEL, bevel=0.0, seg=16)
for o in (body, glass, screen): smooth(o)
# buttons (left: action + volume, right: power)
def button(name, x, y, length, z=-BT/2, depth=0.7, thick=2.6):
    ob = slab(name, depth * 2, length, depth * 0.9, z - thick/2, z + thick/2, BTN, bevel=0.2, bevel_seg=3, seg=6)
    # slab is XY profile; rotate so its long axis is y and it sticks out along x
    ob.rotation_euler = (0, 0, 0); ob.location = (x * S, 0, 0)
    ob.data.transform(Matrix.Translation((0, y, 0)))
    return ob
for nm, x, y, ln in (("action", -BW/2, 52, 7), ("volup", -BW/2, 34, 12), ("voldn", -BW/2, 17, 12), ("power", BW/2, 28, 20), ("camctl", BW/2, -26, 9)):
    smooth(button(nm, x, y, ln))
phone = [body, glass, screen] + [bpy.data.objects[n] for n in ("action", "volup", "voldn", "power", "camctl")]

# ---------- studio ----------
def cyc():
    me = bpy.data.meshes.new("cyc"); bm = bmesh.new()
    prof = [(3.0, -0.45)]                      # (z, y): floor comes in from the camera side
    prof += [(-0.8, -0.45)]
    R = 1.9
    for i in range(1, 17):
        a = math.radians(90 * i / 16)
        prof.append((-0.8 - R * math.sin(a), -0.45 + R * (1 - math.cos(a))))
    prof += [(-0.8 - R, 5.0)]
    rows = []
    for z, y in prof:
        rows.append((bm.verts.new((-8, y, z)), bm.verts.new((8, y, z))))
    for i in range(len(rows) - 1):
        bm.faces.new((rows[i][0], rows[i][1], rows[i+1][1], rows[i+1][0]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new("cyc", me); scn.collection.objects.link(ob); ob.data.materials.append(CYC)
    for p in ob.data.polygons: p.use_smooth = True
    return ob
cyc()

def window_light():
    """A paned window with swaying leaf dapple, as an emission plane off to the left."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=(-1.9, 0.75, -0.25))
    w = bpy.context.active_object; w.name = "window"; w.scale = (1.5, 1.7, 1)
    w.rotation_euler = (math.radians(90), 0, 0); w.rotation_euler = (math.radians(90), math.radians(0), math.radians(-90))
    m = bpy.data.materials.new("window"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    N = nt.nodes.new; L = nt.links.new
    uv = N("ShaderNodeTexCoord"); mp = N("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (3, 4, 1)
    sep = N("ShaderNodeSeparateXYZ"); L(uv.outputs["UV"], mp.inputs["Vector"]); L(mp.outputs["Vector"], sep.inputs["Vector"])
    def mathn(op, a=None, b=None, clamp=False):
        n = N("ShaderNodeMath"); n.operation = op; n.use_clamp = clamp
        if a is not None: n.inputs[0].default_value = a
        if b is not None: n.inputs[1].default_value = b
        return n
    def pane(axis):
        wr = mathn("WRAP", None, 1.0); wr.inputs[2].default_value = 0.0; L(sep.outputs[axis], wr.inputs[0])
        sub = mathn("SUBTRACT", None, 0.5); L(wr.outputs[0], sub.inputs[0])
        ab = mathn("ABSOLUTE"); L(sub.outputs[0], ab.inputs[0])
        ls = mathn("LESS_THAN", None, 0.465); L(ab.outputs[0], ls.inputs[0])
        return ls
    px, py = pane("X"), pane("Y"); mm = mathn("MULTIPLY"); L(px.outputs[0], mm.inputs[0]); L(py.outputs[0], mm.inputs[1])
    # leaf dapple: 4D noise, w drifts with time
    gen = N("ShaderNodeTexCoord"); nz = N("ShaderNodeTexNoise"); nz.noise_dimensions = "4D"; nz.inputs["Scale"].default_value = 5.0; nz.inputs["Detail"].default_value = 2.0
    L(gen.outputs["Generated"], nz.inputs["Vector"])
    drv = nz.inputs["W"].driver_add("default_value"); drv.driver.expression = "frame / 60.0 * 0.12"
    cr = N("ShaderNodeValToRGB"); cr.color_ramp.elements[0].position = 0.38; cr.color_ramp.elements[1].position = 0.62
    L(nz.outputs["Fac"], cr.inputs["Fac"])
    lf = mathn("MULTIPLY_ADD", None, 0.45); lf.inputs[2].default_value = 0.55; L(cr.outputs["Color"], lf.inputs[0])
    tot = mathn("MULTIPLY"); L(mm.outputs[0], tot.inputs[0]); L(lf.outputs[0], tot.inputs[1])
    em = N("ShaderNodeEmission"); em.inputs["Color"].default_value = (0.80, 0.72, 1.0, 1); em.inputs["Strength"].default_value = 70.0
    mul = mathn("MULTIPLY"); mul.inputs[1].default_value = 1.0
    st = N("ShaderNodeMath"); st.operation = "MULTIPLY"; L(tot.outputs[0], st.inputs[0]); st.inputs[1].default_value = em.inputs["Strength"].default_value
    L(st.outputs[0], em.inputs["Strength"])
    tr = N("ShaderNodeBsdfTransparent"); mx = N("ShaderNodeMixShader"); L(tot.outputs[0], mx.inputs["Fac"])
    # outside the panes the plane is black (no light), not see-through: keeps it a valid area light
    bl = N("ShaderNodeBackground"); bl.inputs["Color"].default_value = (0, 0, 0, 1)
    L(bl.outputs[0], mx.inputs[1]); L(em.outputs[0], mx.inputs[2])
    out = N("ShaderNodeOutputMaterial"); L(mx.outputs[0], out.inputs["Surface"])
    w.data.materials.append(m)
    w.visible_camera = False
window_light()

def area(name, loc, size, power, rot, colour=(1, 1, 1), shape="RECTANGLE", size_y=None):
    ld = bpy.data.lights.new(name, "AREA"); ld.shape = shape; ld.size = size
    if size_y: ld.size_y = size_y
    ld.energy = power; ld.color = colour
    ob = bpy.data.objects.new(name, ld); scn.collection.objects.link(ob); ob.location = loc; ob.rotation_euler = rot
    return ob
def aim(ob, target):
    d = Vector(target) - ob.location; ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
# thin strips either side give the long highlights down the titanium rails; a top light catches the glass
for nm, x, p, c in (("rimL", -0.55, 60, (0.70, 0.72, 1.0)), ("rimR", 0.55, 50, (0.85, 0.70, 1.0))):
    o = area(nm, (x, 0.05, 0.35), 0.05, p, (0, 0, 0), c, size_y=0.55); aim(o, (0, 0, 0))
o = area("top", (0.0, 0.8, 0.5), 0.9, 9, (0, 0, 0), (0.8, 0.82, 1.0), size_y=0.18); aim(o, (0, 0, 0))
o = area("fill", (0.9, 0.2, 1.4), 1.2, 10, (0, 0, 0), (0.75, 0.65, 1.0), size_y=1.2); aim(o, (0, 0, -0.2))

# ---------- world ----------
scn.world = bpy.data.worlds.new("w"); scn.world.use_nodes = True
bg = scn.world.node_tree.nodes["Background"]; bg.inputs["Color"].default_value = (0.010, 0.009, 0.020, 1); bg.inputs["Strength"].default_value = 1.0

# soft haze: a thin scattering volume the window light travels through (what gives the old render its depth)
if arg("--haze", "1") == "1":
    wt = scn.world.node_tree; vs = wt.nodes.new("ShaderNodeVolumeScatter"); vs.inputs["Density"].default_value = float(arg("--density", 0.02)); vs.inputs["Anisotropy"].default_value = 0.45
    vs.inputs["Color"].default_value = (0.85, 0.80, 1.0, 1); wt.links.new(vs.outputs[0], wt.nodes["World Output"].inputs["Volume"])
    scn.cycles.volume_bounces = 1; scn.cycles.volume_step_rate = 2.0

# ---------- camera ----------
cam_d = bpy.data.cameras.new("cam"); cam = bpy.data.objects.new("cam", cam_d); scn.collection.objects.link(cam); scn.camera = cam
CAM = json.load(open(os.path.join(HERE, "cam.json")))
cam_d.sensor_fit = "HORIZONTAL"; cam_d.sensor_width = CAM["sensor_mm"]; cam_d.lens = CAM["lens_mm"]
cam_d.dof.use_dof = arg("--dof", "1") == "1"; cam_d.dof.focus_object = screen; cam_d.dof.aperture_fstop = 9.0
cam.rotation_mode = "QUATERNION"
for k, m in enumerate(CAM["mats"]):
    M = Matrix(m); M.translation = M.translation * S
    loc, quat, _ = M.decompose(); cam.location = loc; cam.rotation_quaternion = quat
    cam.keyframe_insert("location", frame=k); cam.keyframe_insert("rotation_quaternion", frame=k)
for fc in cam.animation_data.action.fcurves if hasattr(cam.animation_data.action, "fcurves") else []:
    for kp in fc.keyframe_points: kp.interpolation = "LINEAR"
scn.frame_start, scn.frame_end = 0, len(CAM["mats"]) - 1
scn.render.fps = int(CAM["fps"])

# ---------- render ----------
r = scn.render; r.engine = "CYCLES"
r.resolution_x, r.resolution_y = int(arg("--w", 1728)), int(arg("--h", 1080)); r.resolution_percentage = int(arg("--scale", 100))
r.image_settings.file_format = "PNG"; r.image_settings.color_depth = "16"
c = scn.cycles; c.samples = int(arg("--samples", 128)); c.use_adaptive_sampling = True; c.adaptive_threshold = 0.01
c.use_denoising = arg("--denoise", "1") == "1"; c.denoiser = "OPENIMAGEDENOISE"; c.max_bounces = 8; c.diffuse_bounces = 3; c.glossy_bounces = 6; c.transmission_bounces = 2
r.use_motion_blur = arg("--blur", "1") == "1"; r.motion_blur_shutter = 0.35
scn.view_settings.view_transform = "AgX"; scn.view_settings.look = "None"; scn.view_settings.exposure = float(arg("--exposure", -3.7))
scn.display_settings.display_device = "sRGB"
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = kind; prefs.refresh_devices() if hasattr(prefs, "refresh_devices") else prefs.get_devices()
            devs = [d for d in prefs.devices if d.type == kind]
            if devs:
                for d in prefs.devices: d.use = d.type == kind
                scn.cycles.device = "GPU"; print("GPU", kind, [d.name for d in devs]); break
        except Exception as e: print("gpu try", kind, e)
except Exception as e: print("no gpu", e)

# ---------- screen corner track (1440x900 reference frame, TL TR BR BL) ----------
if arg("--track"):
    from bpy_extras.object_utils import world_to_camera_view
    q = []
    for k in range(scn.frame_start, scn.frame_end + 1):
        scn.frame_set(k); row = []
        for x, y in ((-SW/2, SH/2), (SW/2, SH/2), (SW/2, -SH/2), (-SW/2, -SH/2)):
            u = world_to_camera_view(scn, cam, Vector((x * S, y * S, 0)))
            row += [round(u.x * 1440, 2), round((1 - u.y) * 900, 2)]
        q.append(row)
    json.dump({"fps": int(CAM["fps"]), "w": 1440, "h": 900, "q": q}, open(arg("--track"), "w"))
    print("track written", len(q))

if arg("--save"): bpy.ops.wm.save_as_mainfile(filepath=arg("--save"))
frames = arg("--frames")
if frames and arg("--out"):
    os.makedirs(arg("--out"), exist_ok=True)
    if ":" in frames:
        a, b = (int(x) for x in frames.split(":")); frames = list(range(a, b + 1))
    else:
        frames = [int(x) for x in frames.split(",")]
    for k in frames:
        scn.frame_set(k); r.filepath = os.path.join(arg("--out"), "f%04d.png" % k)
        bpy.ops.render.render(write_still=True); print("rendered", k, flush=True)
