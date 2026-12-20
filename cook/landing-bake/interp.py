"""Motion-compensated midpoint frames (30 -> 60 fps) with DIS optical flow."""
import cv2
import numpy as np

_dis = {}


def _flow_engine(preset):
    if preset not in _dis:
        _dis[preset] = cv2.DISOpticalFlow_create(preset)
    return _dis[preset]


def _grid(h, w):
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    return xs, ys


def midpoint(a, b, preset=cv2.DISOPTICAL_FLOW_PRESET_MEDIUM, t=0.5):
    """Frame at fraction t between a and b (BGR uint8)."""
    h, w = a.shape[:2]
    ga = cv2.cvtColor(a, cv2.COLOR_BGR2GRAY)
    gb = cv2.cvtColor(b, cv2.COLOR_BGR2GRAY)
    eng = _flow_engine(preset)
    f_ab = eng.calc(ga, gb, None)  # pixel p in A -> p + f_ab(p) in B
    f_ba = eng.calc(gb, ga, None)  # pixel p in B -> p + f_ba(p) in A
    xs, ys = _grid(h, w)

    def warp(img, fx, fy, k):
        return cv2.remap(
            img,
            xs + k * fx,
            ys + k * fy,
            cv2.INTER_LINEAR,
            borderMode=cv2.BORDER_REPLICATE,
        )

    # Backward flow from the mid frame: p_A = m - t f_ab, p_B = m + (1-t) f_ab
    # and the mirrored estimate from f_ba.
    est = []
    est.append(warp(a, f_ab[..., 0], f_ab[..., 1], -t))
    est.append(warp(b, f_ab[..., 0], f_ab[..., 1], (1 - t)))
    est.append(warp(a, f_ba[..., 0], f_ba[..., 1], (1 - t)))
    est.append(warp(b, f_ba[..., 0], f_ba[..., 1], -t))
    # Weight the estimates: the ones sampling the nearer source dominate.
    wa = 1.0 - t
    wb = t
    out = (
        est[0].astype(np.float32) * wa
        + est[1].astype(np.float32) * wb
        + est[2].astype(np.float32) * wa
        + est[3].astype(np.float32) * wb
    ) / (2 * (wa + wb))
    return np.clip(out, 0, 255).astype(np.uint8)


def psnr(x, y, mask=None):
    d = (x.astype(np.float32) - y.astype(np.float32)) ** 2
    if mask is not None:
        d = d[mask]
    m = d.mean()
    return 99.0 if m < 1e-9 else 10 * np.log10(255.0**2 / m)


def ssim(x, y):
    x = cv2.cvtColor(x, cv2.COLOR_BGR2GRAY).astype(np.float32)
    y = cv2.cvtColor(y, cv2.COLOR_BGR2GRAY).astype(np.float32)
    c1, c2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
    k = (11, 11)
    mx = cv2.GaussianBlur(x, k, 1.5)
    my = cv2.GaussianBlur(y, k, 1.5)
    sxx = cv2.GaussianBlur(x * x, k, 1.5) - mx * mx
    syy = cv2.GaussianBlur(y * y, k, 1.5) - my * my
    sxy = cv2.GaussianBlur(x * y, k, 1.5) - mx * my
    s = ((2 * mx * my + c1) * (2 * sxy + c2)) / ((mx * mx + my * my + c1) * (sxx + syy + c2))
    return float(s.mean())
