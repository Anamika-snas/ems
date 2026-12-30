"""Shared last steps for every season: reading room for text, painterly finish in tiles (low memory), report, save."""
from comp import *

def clouds(F, n, sx=(.42, 1.05), sy=(1.3, 3.1), warp=1.1, bias=.06, lo=-.10, hi=.52, start=3.5):
    """High thin cloud on a flat ceiling, so it runs to the horizon in perspective."""
    q = 1 / (np.maximum(F.dz, 0) + .055); cx, cy = F.dx * q, q; wp = n.fbm(cx * .5, cy * .5, 3)
    a = n.fbm(cx * sx[0] + wp * warp + 4, cy * sx[1] + wp * .8, 6, .54); b = n.fbm(cx * sy[0] - 8, cy * sy[1] + wp, 5, .55)
    return ss(lo, hi, a + .30 * b + bias) * ss(0, start, F.el)

def cumulus(F, n, seed, base, tops, scale=1., density=0., lx=-.5, ly=.8):
    """Piled summer cloud: billowed noise in view space, lit from (lx, ly). Returns (cover, light 0..1)."""
    x = F.az / 14 * scale + seed; y = F.el / 9 * scale
    def body(x, y):
        t, a, m = 0., 1., 0.
        for i in range(6): v = 1 - np.abs(n(x * 2.02 ** i + 9.1 * i, y * 2.02 ** i + 3.3 * i)) * 1.75; t = t + a * v; m += a; a *= .52
        return t / m
    b = body(x, y); hgt = np.clip((F.el - base) / tops, 0, 1.6); cover = ss(.0, .16, b - .60 - density + .34 * n.fbm(x * .42 + 3, y * .30, 3) - .46 * hgt ** 1.3) * ss(base - .5, base + .7, F.el)
    b2 = body(x + lx * .10, y + ly * .10); light = np.clip(.5 + (b - b2) * 3.2 + .28 * (hgt - .35), 0, 1); return cover, light

def rays(src, F, sun, n=48, reach=.55, decay=.965):
    """Light shafts: smear the bright gaps away from the sun (a radial blur, worked out small and scaled up)."""
    h, w = src.shape[:2]; sw = 480; sh = round(h * sw / w); a = cv2.resize(src, (sw, sh), interpolation=cv2.INTER_AREA).astype(np.float32); sx, sy = sun[0] * sw, sun[1] * sh
    X, Y = np.meshgrid(np.arange(sw, dtype=np.float32), np.arange(sh, dtype=np.float32)); out = np.zeros_like(a); k, t = 1., 0.
    for i in range(n):
        f = 1 - reach * i / n; out += k * cv2.remap(a, (sx + (X - sx) * f).astype(np.float32), (sy + (Y - sy) * f).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); t += k; k *= decay
    return cv2.resize(cv2.GaussianBlur(out / t, (0, 0), 1.2), (w, h), interpolation=cv2.INTER_CUBIC)

def on_screen(F, az, el):
    """Direction -> picture position 0..1."""
    dx = np.tan(np.radians(az)); dz = np.tan(np.radians(el)) * np.sqrt(1 + dx * dx); return .5 + dx / F.k, F.hz - dz / (F.k * F.h / F.w)

def starfield(F, seed, m, el0=1.5, el1=9, top=.56, gain=.10):
    r = np.random.default_rng(seed); W, H = F.w, F.h; st = np.zeros((H, W), np.float32); xs, ys = r.random(m) * W, r.random(m) * H * top; mag = r.pareto(1.7, m) * gain + .05
    for x, y, g in zip(xs, ys, np.minimum(mag, 1.6)):
        s = (.75 + .35 * min(g, 1)) * max(F.px, .5); R = int(4 * s + 2); x0, y0 = int(x), int(y)
        if R < x0 < W - R and R < y0 < H - R: yy, xx = np.mgrid[y0 - R:y0 + R + 1, x0 - R:x0 + R + 1]; st[y0 - R:y0 + R + 1, x0 - R:x0 + R + 1] += g * np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / (2 * s * s))
    return st * ss(el0, el1, F.el)

def room(F, x0=.150, x1=.858, soft=.075, y0=.03):
    """0 at the edges, 1 where headings, text and cards sit; the edge drifts like mist instead of running straight."""
    if F.h > F.w: return ss(-.3, .1, F.u) * ss(1.3, .9, F.u) * ss(.02, .16, F.v)
    n = Noise2(404); w = .075 * n.fbm(F.u * 5.0, F.v * 3.2, 4) + .030 * n.fbm(F.u * 14 + 5, F.v * 9, 3); u = F.u + w; return ss(x0 - soft, x0 + soft, u) * ss(x1 + soft, x1 - soft, u) * ss(y0 - .10, y0 + .06, F.v)

def halo(F, az, el, r0, r1, squash=.8):
    """0 round a low light and its path on the water, 1 away from it: the quiet part then ends in a curve, not in an upright edge."""
    return ss(r0, r1, np.hypot(F.az - az, (np.abs(F.el) - el) * squash))

def calm(x, r, night, pale=None, target=None, F=None, hard=.35):
    """Quiet the middle of the picture so text reads on it: thicker mist where it is too dark (day), less light where it is too bright (night).
    Works on the broad light and dark shapes first (so detail survives), then a little on what still sticks out."""
    x = np.clip(x, 0, 1); lin = dec(x); l = lum(lin); px = x.shape[1] / 2560; big = blur(l.astype(np.float32), 46 * px)
    if night:
        t = target or (.046 if x.shape[1] > x.shape[0] else .055); g1 = np.minimum(1, (t / np.maximum(big, 1e-4)) ** .80); l1 = l * (1 - r[..., 0] + r[..., 0] * g1); g2 = np.minimum(1, (t * 1.35 / np.maximum(l1, 1e-4)) ** .75); k = g1 * g2; return enc(lin * (1 - r + r * k[..., None]))
    t = target or (.53 if x.shape[1] > x.shape[0] else .46); lp = float(lum(dec(pale[None]))[0]); need = np.clip((t - big) / np.maximum(lp - big, 1e-3), 0, .80); need = blur(need.astype(np.float32), 30 * px); l1 = l + (lp - l) * need; more = np.clip((t * .74 - l1) / np.maximum(lp - l1, 1e-3), 0, .6); q = (need + (1 - need) * more)[..., None]; return mix(x, pale, r * q)

def paint(img, rad, tile=640):
    """Kuwahara in overlapping tiles so a full-size plate stays under ~400 MB."""
    h, w = img.shape[:2]; pad = int(rad * 3) + 10; out = np.empty_like(img, np.float32)
    if h * w < 900 * 1600: return kuwahara(img, rad)
    for y in range(0, h, tile):
        for x in range(0, w, tile):
            a, b, c, d = max(0, y - pad), min(h, y + tile + pad), max(0, x - pad), min(w, x + tile + pad); k = kuwahara(img[a:b, c:d], rad); out[y:y + tile, x:x + tile] = k[y - a:y - a + tile, x - c:x - c + tile]
    return out

def own(G, al, px):
    """The front colours carried a little past their edges: thin stems then keep their colour when painted."""
    a = al[..., 0].astype(np.float32); g = (G * al).astype(np.float32); near, wide = blur(a, 5 * px), blur(a, 34 * px); c1 = blur(g, 5 * px) / (near + 1e-4)[..., None]; c2 = blur(g, 34 * px) / (wide + 1e-4)[..., None]
    return np.clip(mix(c2, c1, ss(.004, .06, near)[..., None]), 0, 1)

def finish(O, F, B, G, al, bg, fg, f, night, fast, rad=5.2, vig=None, text=None, sway=None, shine=None, keep=.62):
    """B, G: encoded colours of the back plate and the (un-premultiplied) front plate."""
    al = np.clip(al, 0, 1)
    if not fast: r = rad * F.px * (1 if F.h < F.w else 1.5); B0 = B; B = paint(B, r); G = paint(np.where(al > .02, G, mix(B0, own(G, al, F.px), keep)), r * .8)
    vg = (1 - (vig if vig is not None else (.22 if night else .04)) * ss(.45, 1.15, np.hypot((F.u - .5) * 1.15, (F.v - .46) * 1.0) * 1.35))[..., None]; B = np.clip(B * vg, 0, 1); G = np.clip(G * vg, 0, 1)
    z = np.minimum(bg["z"], 6e4); fz = np.minimum(fg["z"], 6e4)
    np.savez(O + ".npz", bg=B.astype(np.float16), fg=np.concatenate([G, al], -1).astype(np.float16), z=z.astype(np.float32), fz=fz.astype(np.float32), sway=(fg["sway"] if sway is None else sway).astype(np.float16), bsway=bg["sway"].astype(np.float16), shine=(bg["shine"] if shine is None else shine).astype(np.float16), f=f.astype(np.float16))
    full = B * (1 - al) + G * al; save(O + ".jpg", full); save(O + ".png", full); report(O, F, full, night); return full

def report(O, F, full, night):
    """Contrast of the site's own text colours against the picture where text can sit (WCAG)."""
    L = lum(dec(full)); rl = lambda h: float(lum(dec(np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)))); W = F.w; H = F.h
    a = L[int(H * .07):int(H * .97), int(W * (.17 if F.h < F.w else .02)):int(W * (.86 if F.h < F.w else .98))]; a = cv2.resize(a, None, fx=1 / 4, fy=1 / 4, interpolation=cv2.INTER_AREA)
    cr = lambda t, q: (max(rl(t), q) + .05) / (min(rl(t), q) + .05)
    w = np.percentile(a, 98 if night else 2); m = np.percentile(a, 50); t = ("#eceef4", "#c4c9d8") if night else ("#15151c", "#363642"); print(O, "mean %.3f centre p2 %.3f p50 %.3f p98 %.3f | text %s: worst %.1f mid %.1f, dim %s: worst %.1f mid %.1f" % (L.mean(), np.percentile(a, 2), m, np.percentile(a, 98), t[0], cr(t[0], w), cr(t[0], m), t[1], cr(t[1], w), cr(t[1], m)))
