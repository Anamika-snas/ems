"""Remove the stone pedestal from a Unicorn frame: find it, fill it with the wall behind.
Works on a BGR image at its own size; positions come from the 1440x900 screen track.
The wall is smooth, so the fill is a push-pull (multi-scale) interpolation of the wall around the pedestal,
with the phone masked out so none of it bleeds in."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cv2
import grade

# iPhone body vs its screen, in mm: screen 71.5 x 155, body margin 3.2 / 4.2, body corner radius ~11.5
SCR_W, SCR_H, MX, MY, RAD = 71.5, 155.0, 3.2, 4.2, 11.5


def _luma(f):
    return f[..., 0] * 0.114 + f[..., 1] * 0.587 + f[..., 2] * 0.299


def phone_mask(w, h, sec, grow_mm=0.0, ss=3):
    """Phone body silhouette (front plane) as float 0..1, from the screen quad."""
    q = grade.quad_at(sec).copy()
    q[:, 0] *= w / 1440.0
    q[:, 1] *= h / 900.0
    src = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], np.float32)
    H = cv2.getPerspectiveTransform(src, q.astype(np.float32))
    # rounded rect outline in mm, centred on the screen
    bw, bh = SCR_W + 2 * (MX + grow_mm), SCR_H + 2 * (MY + grow_mm)
    r = RAD + grow_mm
    pts = []
    for cx, cy, a0 in ((bw / 2 - r, -bh / 2 + r, -90), (bw / 2 - r, bh / 2 - r, 0), (-bw / 2 + r, bh / 2 - r, 90), (-bw / 2 + r, -bh / 2 + r, 180)):
        for a in np.linspace(a0, a0 + 90, 14):
            pts.append((cx + r * np.cos(np.radians(a)), cy + r * np.sin(np.radians(a))))
    pts = np.array(pts, np.float32)
    uv = np.stack([pts[:, 0] / SCR_W + 0.5, pts[:, 1] / SCR_H + 0.5], 1).reshape(-1, 1, 2).astype(np.float32)
    xy = cv2.perspectiveTransform(uv, H).reshape(-1, 2)
    m = np.zeros((h * ss, w * ss), np.uint8)
    cv2.fillPoly(m, [np.rint(xy * ss).astype(np.int32)], 255)
    return cv2.resize(m, (w, h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0


def pullpush(val, known, levels=9):
    """Smooth fill of val where known == 0 from the known pixels (weights in 0..1)."""
    h, w = known.shape
    nums = [val * known[..., None]]
    wts = [known.astype(np.float32)]
    for _ in range(levels):
        nums.append(cv2.pyrDown(nums[-1]))
        wts.append(cv2.pyrDown(wts[-1]))
    est = [nums[i] / np.maximum(wts[i], 1e-6)[..., None] for i in range(len(nums))]
    out = est[-1]
    for i in range(len(nums) - 2, -1, -1):
        up = cv2.resize(out, (nums[i].shape[1], nums[i].shape[0]), interpolation=cv2.INTER_LINEAR)
        a = np.clip(wts[i] * 4.0, 0, 1)[..., None]      # a pixel with real support keeps its own estimate
        out = est[i] * a + up * (1 - a)
    return out


def find_slab(f, sec, dbg=None):
    """Boolean mask of the pedestal (everything of it that shows), and the phone mask."""
    h, w = f.shape[:2]
    L = _luma(f)
    P = phone_mask(w, h, sec, grow_mm=1.2)                       # protected: phone body plus a hair
    Pb = P > 0.02
    # stage A: dark faces. Wall brightness is the local envelope of the wall (phone masked, rim clipped).
    s = 4
    Ls = cv2.resize(np.minimum(L, 48.0) * (1 - cv2.dilate(Pb.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * 16 + 1, 2 * 16 + 1)))), (w // s, h // s), interpolation=cv2.INTER_AREA)
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * 40 + 1, 2 * 40 + 1))
    env = cv2.dilate(Ls, k)
    env = cv2.resize(env, (w, h), interpolation=cv2.INTER_LINEAR)
    dark = (L < 0.52 * env) & (L < 9.0) & (env > 12) & (~Pb)      # true faces are near black; a dark wall must not count
    # restrict to the lower part of the frame, beside/below the phone's foot
    q = grade.quad_at(sec) * np.array([w / 1440.0, h / 900.0])
    foot = q[:, 1].max()
    ph = q[:, 1].max() - q[:, 1].min()
    yy = np.arange(h)[:, None]
    dark &= (yy > foot - 0.30 * ph)
    dark = cv2.morphologyEx(dark.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(dark, connectivity=8)
    keep = np.zeros_like(dark)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= 400:
            keep[lab == i] = 1
    SA = keep
    if SA.sum() == 0:
        return np.zeros((h, w), bool), P
    # stage B: the lighter top face and soft edges. Model the wall with everything near the pedestal unknown.
    # the top face sits above the dark faces and within their width: search a tight box, not a disc
    ys_, xs_ = np.nonzero(SA)
    mx = int(0.10 * w)                                            # lit side faces sit just outside the near-black ones
    x0, x1 = max(xs_.min() - mx, 0), min(xs_.max() + mx, w)
    y1 = h
    y0 = max(int(ys_.min() - max(0.5 * (ys_.max() + 1 - ys_.min()), 0.07 * h)), 0)
    roi = np.zeros_like(SA)
    roi[y0:y1, x0:x1] = 1
    roi[(yy < foot - 0.30 * ph).repeat(w, 1)] = 0
    Pk = cv2.dilate(Pb.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * 16 + 1, 2 * 16 + 1))) > 0   # side faces and rim glow are not wall
    # the phone's bottom edge per column (it is slanted while the phone yaws), spread 14 px sideways
    has = Pb.any(0)
    last = np.where(has, h - 1 - np.argmax(Pb[::-1], axis=0), -1).astype(np.float32)
    lastx = cv2.dilate(last.reshape(1, -1), np.ones((1, 29), np.uint8)).reshape(1, -1)
    # the lit side strip of the phone: a ring beside it, above its own bottom edge
    side = (cv2.dilate(Pb.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * 14 + 1, 2 * 14 + 1))) > 0) & (yy < lastx - 4) & (lastx >= 0)
    unknown = (roi > 0) | Pk
    known = (~unknown).astype(np.float32)
    Wm = pullpush(f, cv2.GaussianBlur(known, (0, 0), 1.0))
    Wl = _luma(Wm)
    D = L / np.maximum(Wl, 1.0)
    dL = np.abs(L - Wl)
    # the top face is darker than a bright wall and lighter than a dark one: either way it differs from the wall model
    SB = (((D < 0.80) | (D > 1.35)) & (dL > 4.0) & (roi > 0) & (~Pb) & (~side)).astype(np.uint8)
    S = (SB | SA).astype(np.uint8)
    S = cv2.morphologyEx(S, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(S, connectivity=8)
    seed = cv2.dilate(SA, np.ones((5, 5), np.uint8)) > 0
    out = np.zeros_like(S)
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= 150 and seed[lab == i].any():
            out[lab == i] = 1
    # grow: slab-like pixels still touching the hole (lit side faces past the search box, the far edge of the top face).
    # The wall is re-modelled each pass without the hole or a 15 px band around it, so no pedestal pixel feeds the model.
    ell = lambda n: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (n, n))
    zone_y = (yy > foot - 0.30 * ph)
    for _ in range(2):
        unk = (cv2.dilate(out, ell(31)) > 0) | Pk
        Wl2 = _luma(pullpush(f, cv2.GaussianBlur((~unk).astype(np.float32), (0, 0), 1.0)))
        D2 = L / np.maximum(Wl2, 1.0)
        cand = (((D2 < 0.85) | (D2 > 1.3)) & (np.abs(L - Wl2) > 3.0) & (cv2.dilate(out, ell(61)) > 0) & (~Pk) & zone_y).astype(np.uint8)
        U = cv2.morphologyEx(cand | out, cv2.MORPH_CLOSE, ell(7))
        n, lab, stats, _ = cv2.connectedComponentsWithStats(U, connectivity=8)
        hit = np.unique(lab[out > 0]); hit = hit[hit > 0]
        out = np.isin(lab, hit).astype(np.uint8)
    out = cv2.dilate(out, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13)))
    # the far edge of the top face is wall-bright but stone-textured: take a band above the hole too. The fill is
    # wall-accurate, so a generous hole costs nothing; keep off the phone's lit sides above its foot.
    up = max(int(round(0.036 * h)), 8)
    ext = cv2.dilate(out, np.ones((up + 1, 1), np.uint8), anchor=(0, 0))
    near_phone = cv2.dilate(Pb.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * 10 + 1, 2 * 10 + 1))) > 0
    ext_ok = (~near_phone) | (yy > lastx - 4)
    ext_ok &= (yy > foot - 0.30 * ph)
    out = np.where(ext_ok, ext, out).astype(np.uint8)
    out[Pb] = 0
    out[side] = 0
    if dbg is not None:
        dbg.update(dict(SA=SA, SB=SB, roi=roi, D=D))
    return out > 0, P


def remove(f_u8, sec, dbg=None):
    f = f_u8.astype(np.float32)
    h, w = f.shape[:2]
    S, P = find_slab(f, sec, dbg)
    if not S.any():
        return f_u8
    Pb = P > 0.02
    Pk = cv2.dilate(Pb.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * 16 + 1, 2 * 16 + 1))) > 0
    known = (~(S | Pk)).astype(np.float32)
    fill = pullpush(f, cv2.GaussianBlur(known, (0, 0), 0.8))
    fill = cv2.GaussianBlur(fill, (0, 0), 5.0)
    # continuity at the seam: spread the fill's error along the boundary ring into the hole
    ring = (cv2.dilate(S.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0) & (~S) & (known > 0.5)
    err = (f - fill) * ring[..., None]
    corr = pullpush(err, ring.astype(np.float32))
    fill = fill + corr
    m = cv2.GaussianBlur(S.astype(np.float32), (0, 0), 1.3)
    m = np.clip(m * 1.0, 0, 1) * (1.0 - np.clip(P, 0, 1))
    out = f * (1 - m[..., None]) + fill * m[..., None]
    if dbg is not None:
        dbg.update(dict(S=S, fill=fill, m=m))
    return np.clip(np.rint(out), 0, 255).astype(np.uint8)


def remove_hires(img_u8, sec, work_w=1152):
    """Same removal for a large still: find and fill at work_w, composite at full size."""
    h, w = img_u8.shape[:2]
    sh = int(round(h * work_w / w))
    small = cv2.resize(img_u8, (work_w, sh), interpolation=cv2.INTER_AREA)
    dbg = {}
    remove(small, sec, dbg)
    if "m" not in dbg:
        return img_u8
    fill = cv2.resize(dbg["fill"], (w, h), interpolation=cv2.INTER_CUBIC)
    m = cv2.resize(dbg["m"], (w, h), interpolation=cv2.INTER_CUBIC)
    P = phone_mask(w, h, sec, grow_mm=1.2)
    m = np.clip(m, 0, 1) * (1.0 - np.clip(P * 1.0, 0, 1))
    out = img_u8.astype(np.float32) * (1 - m[..., None]) + fill * m[..., None]
    return np.clip(np.rint(out), 0, 255).astype(np.uint8)


if __name__ == "__main__":
    # python slab.py <frame.png> <seconds> <out.png>   (any size; large stills are handled at 1152 wide)
    img = cv2.imread(sys.argv[1])
    sec = float(sys.argv[2])
    out = remove_hires(img, sec) if img.shape[1] > 1300 else remove(img, sec)
    cv2.imwrite(sys.argv[3], out)
