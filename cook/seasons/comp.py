"""Turns raw render passes into finished plates: painted sky, mist by true depth, light, grade, painterly finish."""
import numpy as np, cv2, sys
cv2.setNumThreads(12)
class Noise2:
    def __init__(s, seed): r = np.random.default_rng(seed); s.p = np.tile(r.permutation(512), 3); a = r.random(512) * 2 * np.pi; s.gx, s.gy = np.cos(a).astype(np.float32), np.sin(a).astype(np.float32)
    def __call__(s, x, y):
        xi = np.floor(x); yi = np.floor(y); fx = (x - xi).astype(np.float32); fy = (y - yi).astype(np.float32); xi = xi.astype(np.int64) & 511; yi = yi.astype(np.int64) & 511
        u = fx * fx * fx * (fx * (fx * 6 - 15) + 10); v = fy * fy * fy * (fy * (fy * 6 - 15) + 10); A, B = s.p[xi] + yi, s.p[xi + 1] + yi
        g = lambda h, a, b: s.gx[h] * a + s.gy[h] * b
        n0 = g(s.p[A], fx, fy); n1 = g(s.p[B], fx - 1, fy); n2 = g(s.p[A + 1], fx, fy - 1); n3 = g(s.p[B + 1], fx - 1, fy - 1); p = n0 + u * (n1 - n0); q = n2 + u * (n3 - n2); return (p + v * (q - p)) * 1.5
    def fbm(s, x, y, o=5, g=.5, lac=2.03):
        t, a, n = 0., 1., 0.
        for i in range(o): t = t + a * s(x * lac ** i + 13.1 * i, y * lac ** i + 7.7 * i); n += a; a *= g
        return t / n
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
C = lambda *c: np.array(c, np.float32)
mix = lambda a, b, t: a + (b - a) * t
def blur(a, s): return cv2.GaussianBlur(a, (0, 0), s) if s < 30 else cv2.resize(cv2.GaussianBlur(cv2.resize(a, None, fx=1 / 8, fy=1 / 8, interpolation=cv2.INTER_AREA), (0, 0), s / 8), (a.shape[1], a.shape[0]), interpolation=cv2.INTER_CUBIC)
def lum(a): return a[..., 0] * .2126 + a[..., 1] * .7152 + a[..., 2] * .0722
def ramp(x, stops):
    p = [q[0] for q in stops]; return np.stack([np.interp(x, p, [q[1][i] for q in stops]) for i in range(3)], -1).astype(np.float32)
class Frame:
    """Pixel -> view direction for the level camera used by every scene."""
    def __init__(s, w, h, fov, horizon):
        s.w, s.h = w, h; s.k = 2 * np.tan(np.radians(fov / 2)); u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); s.u, s.v = u.astype(np.float32), v.astype(np.float32)
        s.dx = (s.u - .5) * s.k; s.dz = (horizon - s.v) * s.k * h / w; s.hz = horizon; q = np.sqrt(1 + s.dx ** 2); s.az = np.degrees(np.arctan(s.dx)); s.el = np.degrees(np.arctan(s.dz / q)); n = np.sqrt(1 + s.dx ** 2 + s.dz ** 2); s.dir = np.stack([s.dx / n, 1 / n, s.dz / n], -1); s.px = w / 2560
    def ang(s, az, el): a, e = np.radians(az), np.radians(el); return np.degrees(np.arccos(np.clip(s.dir @ C(np.sin(a) * np.cos(e), np.cos(a) * np.cos(e), np.sin(e)), -1, 1)))
    def height(s, z, cam=1.75): return cam + z * s.dz
def load(p, w, h):
    d = np.load(p + ".npz"); o = {}
    for k in d.files:
        a = d[k].astype(np.float32); o[k] = a if a.shape[:2] == (h, w) else cv2.resize(a, (w, h), interpolation=cv2.INTER_CUBIC if k == "rgba" else cv2.INTER_LINEAR)
    return o
def tone(x, white=4.):
    """Soft film shoulder, keeps hue: works on luminance, lets only the hottest light go white."""
    x = np.maximum(x, 0); l = lum(x)[..., None] + 1e-6; t = l * (1 + l / white ** 2) / (1 + l); y = x * (t / l); over = np.clip(y.max(-1, keepdims=True) - 1, 0, None); return np.clip(y + over * .5, 0, 1)
enc = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-8) ** (1 / 2.4) - .055)
dec = lambda x: np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
def kuwahara(img, rad=5, q=8., aniso=1.4, passes=1):
    """Anisotropic Kuwahara filter: strokes follow the forms, like a brush. img: encoded 0..1."""
    img = img.astype(np.float32); h, w = img.shape[:2]
    for _ in range(passes):
        g = lum(img); gx = cv2.Sobel(g, cv2.CV_32F, 1, 0, ksize=3); gy = cv2.Sobel(g, cv2.CV_32F, 0, 1, ksize=3); E, F, G = (cv2.GaussianBlur(a, (0, 0), 2.6) for a in (gx * gx, gx * gy, gy * gy)); D = np.sqrt((E - G) ** 2 + 4 * F * F); l1, l2 = (E + G + D) / 2, (E + G - D) / 2; phi = np.arctan2(l1 - E, F + 1e-12) ; phi = np.where(np.abs(F) < 1e-12, np.where(E > G, np.pi / 2, 0), np.arctan2(-(E - l1), F)); A = np.where(l1 + l2 > 1e-9, (l1 - l2) / (l1 + l2 + 1e-12), 0)
        phi = np.arctan2(np.sin(phi), np.cos(phi)); a = rad * np.clip((aniso + A) / aniso, .1, 2.); b = rad * np.clip(aniso / (aniso + A), .1, 2.); cs, sn = np.cos(phi).astype(np.float32), np.sin(phi).astype(np.float32); a = a.astype(np.float32); b = b.astype(np.float32); X, Y = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
        m = np.zeros((8, h, w, 4), np.float32); s2 = np.zeros((8, h, w), np.float32); N = [(0, 0)] + [(r_ * np.cos(t), r_ * np.sin(t)) for r_, n in ((.28, 6), (.56, 10), (.84, 14)) for t in np.arange(n) * 2 * np.pi / n + r_]
        for (x, y) in N:
            px = a * x * cs - b * y * sn; py = a * x * sn + b * y * cs; c = cv2.remap(img, (X + px).astype(np.float32), (Y + py).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101); th = np.arctan2(y, x); rr = np.hypot(x, y); cl = lum(c)
            for k in range(8):
                d = (th - k * np.pi / 4 + np.pi) % (2 * np.pi) - np.pi; wt = (np.exp(-(d / .55) ** 2) if rr > 0 else 1 / 8) * np.exp(-2.2 * rr * rr)
                if wt > .02: m[k, ..., :3] += c * wt; m[k, ..., 3] += wt; s2[k] += cl * cl * wt
        m[..., :3] /= m[..., 3:]; sd = np.sqrt(np.maximum(s2 / m[..., 3] - lum(m[..., :3]) ** 2, 0)); wk = 1 / (1 + (255 * sd) ** q * 1e-3) ; wk /= wk.sum(0, keepdims=True); img = (m[..., :3] * wk[..., None]).sum(0).astype(np.float32)
    return img
def glow(x, thr, amt, sizes=(6, 24, 90), px=1., tint=(1, 1, 1)):
    b = np.maximum(x - thr, 0); b = np.minimum(b, 8); return x + sum(blur(b, max(.6, s * px)) for s in sizes) * (amt / len(sizes)) * C(*tint)
def softclip(x, m):
    """Roll bright light off at m without changing its colour."""
    l = np.maximum(x.max(-1, keepdims=True), 1e-6); return x * (m * (1 - np.exp(-l / m)) / l)
def over(fg, bg): return fg[..., :3] + bg * (1 - fg[..., 3:])
def save(p, x, q=92): cv2.imwrite(p, (np.clip(x, 0, 1)[..., ::-1] * 255 + .5).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q] if p.endswith("jpg") else [])
