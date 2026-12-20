"""One colour grade for every frame and still. Works at any resolution:
all positions are normalised to the 1440x900 reference frame."""
import json, numpy as np, cv2

_t = json.load(open("C:/Users/faiza/Documents/03_Projects/ems/ems/components/landing/phone-track.json"))
Q = np.array(_t["q"], np.float64)
TFPS = _t["fps"]

def quad_at(sec):
    f = min(max(sec * TFPS, 0), len(Q) - 1)
    i = int(np.floor(f)); j = min(i + 1, len(Q) - 1); u = f - i
    return (Q[i] + (Q[j] - Q[i]) * u).reshape(4, 2)

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

_cache = {}
def _grids(w, h):
    if (w, h) not in _cache:
        ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
        _cache[(w, h)] = (xs / w, ys / h)   # 0..1
    return _cache[(w, h)]

_noise = {}
def _dither(w, h, amp):
    key = (w, h, amp)
    if key not in _noise:
        rng = np.random.default_rng(7)
        n = (rng.random((h, w), dtype=np.float32) + rng.random((h, w), dtype=np.float32) - 1.0) * amp
        _noise[key] = n[..., None]
    return _noise[key]

def grade(img_bgr, sec, sat=0.86, floor=0.55, floor_len=0.22, vig=0.14, dither=0.9):
    """img_bgr uint8 (h, w, 3) at scene time `sec`. Returns uint8."""
    h, w = img_bgr.shape[:2]
    x, y = _grids(w, h)
    im = img_bgr.astype(np.float32) / 255.0
    # 1. take a little of the violet out of the room
    luma = (im[..., 0] * 0.0722 + im[..., 1] * 0.7152 + im[..., 2] * 0.2126)[..., None]
    im = luma + (im - luma) * sat
    # 2. the floor falls into the dark below the phone's foot (never over the phone)
    if floor > 0:
        q = quad_at(sec)
        top = (q[0, 1] + q[1, 1]) / 2; bot = (q[2, 1] + q[3, 1]) / 2
        foot = (bot + 0.026 * (bot - top)) / 900.0
        fade = smooth(foot - 0.005, foot + floor_len, y)[..., None]
        im = im * (1.0 - floor * fade)
    # 3. a soft vignette
    if vig > 0:
        r = np.sqrt(((x - 0.5) * 1.15) ** 2 + (y - 0.5) ** 2)
        im = im * (1.0 - vig * smooth(0.42, 0.95, r))[..., None]
    # 4. dither so the dark gradients do not band
    im = im * 255.0 + _dither(w, h, dither)
    return np.clip(np.rint(im), 0, 255).astype(np.uint8)

_RR = {}
def _rr_mask(scale):
    """The page's screen shape (390x844, 52px corners) as an anti-aliased mask."""
    if scale not in _RR:
        W, H, R = 390, 844, 52
        s = scale
        m = np.zeros((H * s, W * s), np.uint8)
        r = R * s
        cv2.rectangle(m, (r, 0), (W * s - 1 - r, H * s - 1), 255, -1)
        cv2.rectangle(m, (0, r), (W * s - 1, H * s - 1 - r), 255, -1)
        for cx, cy in ((r, r), (W * s - 1 - r, r), (r, H * s - 1 - r), (W * s - 1 - r, H * s - 1 - r)):
            cv2.circle(m, (cx, cy), r, 255, -1, lineType=cv2.LINE_AA)
        _RR[scale] = cv2.GaussianBlur(m, (0, 0), s * 0.5)
    return _RR[scale]

def blackout(img_bgr, sec, grow=2.2, colour=(5, 3, 3)):
    """Paint the phone's display area near-black: the page draws the live EMS screen there.
    Same shape and track as the page's screen (rounded 390x844 pushed through the quad), grown
    `grow` px (1440x900 reference) so a 1-2 px alignment error shows dark glass, never the
    scene's own screen picture, and it never cuts into the frame's rounded inner corners."""
    h, w = img_bgr.shape[:2]
    q = quad_at(sec).copy()
    c = q.mean(axis=0)
    d = q - c
    n = np.linalg.norm(d, axis=1, keepdims=True)
    q = q + d / np.maximum(n, 1e-6) * (grow * 1.41421356)
    q[:, 0] *= w / 1440.0
    q[:, 1] *= h / 900.0
    s = 3
    m = _rr_mask(s)
    src = np.array([[0, 0], [390 * s, 0], [390 * s, 844 * s], [0, 844 * s]], np.float32) - 0.5
    M = cv2.getPerspectiveTransform(src, (q - 0.5).astype(np.float32))
    a = cv2.warpPerspective(m, M, (w, h), flags=cv2.INTER_LINEAR, borderValue=0)
    x0 = max(int(np.floor(q[:, 0].min())) - 3, 0); x1 = min(int(np.ceil(q[:, 0].max())) + 4, w)
    y0 = max(int(np.floor(q[:, 1].min())) - 3, 0); y1 = min(int(np.ceil(q[:, 1].max())) + 4, h)
    out = img_bgr.copy()
    al = (a[y0:y1, x0:x1].astype(np.float32) / 255.0)[..., None]
    roi = img_bgr[y0:y1, x0:x1].astype(np.float32)
    res = roi * (1 - al) + np.array(colour, np.float32) * al
    out[y0:y1, x0:x1] = np.clip(np.rint(res), 0, 255).astype(np.uint8) if img_bgr.dtype == np.uint8 else res
    return out


def deband(img, sigma_c=6.0, lo=1.5, hi=4.0):
    """Dissolve the source encode's 1-3 level block steps in flat dark gradients.
    A wide edge-aware smooth (bilateral at 1/8 size, ~50 px reach) replaces the picture wherever
    it is flat; anything with real contrast (phone, rock grain, light edges) keeps its pixels.
    Float in, float out: the single 8-bit rounding (with dither) happens at the end of grade()."""
    h, w = img.shape[:2]
    f = img.astype(np.float32)
    s8 = cv2.resize(f, (w // 8, h // 8), interpolation=cv2.INTER_AREA)
    for _ in range(3):
        s8 = cv2.bilateralFilter(s8, 15, sigma_c, 6)
    sm = cv2.resize(s8, (w, h), interpolation=cv2.INTER_CUBIC)
    d = np.abs(f - sm).max(axis=2)
    d = cv2.GaussianBlur(d, (0, 0), 2.0)
    m = smooth(lo, hi, d)[..., None]
    return f * m + sm * (1.0 - m)
