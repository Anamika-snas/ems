"""Per-frame camera pose that reproduces the old screen track (phone-track.json), so the camera move stays the same.
Planar PnP (IPPE) on the 4 screen corners for a fixed focal length; prints reprojection error for several focal lengths."""
import json, numpy as np, cv2, sys
T = json.load(open("../../components/landing/phone-track.json"))
Q = np.array(T["q"], np.float64); TF = T["fps"]
W, H = 73.6, 159.2                                  # screen in mm (390:844)
obj = np.array([[-W/2, H/2, 0], [W/2, H/2, 0], [W/2, -H/2, 0], [-W/2, -H/2, 0]], np.float64)
def quad_at(t):
    f = min(max(t * TF, 0), len(Q) - 1); i = int(f); j = min(i + 1, len(Q) - 1); u = f - i
    return (Q[i] + (Q[j] - Q[i]) * u).reshape(4, 2)
def solve(fpx, t):
    t0 = t
    K = np.array([[fpx, 0, 720], [0, fpx, 450], [0, 0, 1]], np.float64)
    ok, rv, tv, err = cv2.solvePnPGeneric(obj, quad_at(t), K, None, flags=cv2.SOLVEPNP_IPPE)
    t = t0
    errs = [float(np.ravel(e)[0]) if np.isfinite(np.ravel(e)[0]) else 1e9 for e in err]
    best = int(np.argmin(errs))
    last = getattr(solve, "last", None)
    if last is not None:                                    # IPPE has two mirror solutions: stay on the one nearest the previous frame
        cand = [i for i in range(len(errs)) if errs[i] < errs[best] + 4]
        best = min(cand, key=lambda i: np.linalg.norm(tv[i].ravel() - last[1].ravel()))
    if errs[best] >= 1e9:                                   # fronto-parallel: IPPE degenerates, refine from a guess
        g = last
        ok, r, t = cv2.solvePnP(obj, quad_at(t0), K, None, g[0].copy(), g[1].copy(), True, cv2.SOLVEPNP_ITERATIVE)
        return r, t, 0.0, K
    solve.last = (rv[best].copy(), tv[best].copy())
    return rv[best], tv[best], errs[best], K
if __name__ == "__main__" and len(sys.argv) == 1:
    for fov in (14, 20, 28, 40, 55):
        f = 720 / np.tan(np.radians(fov / 2))
        errs = [solve(f, k / 60)[2] for k in range(0, 511, 17)]
        print("hFOV", fov, "f", round(f), "reproj px max", round(max(errs), 2), "mean", round(float(np.mean(errs)), 2))

def export(path="cam.json", fov=14.0, nfr=511, fps=60):
    """Track the pose frame to frame (LM seeded by the previous frame) so the mirror ambiguity of a long lens never flips."""
    from scipy.ndimage import gaussian_filter1d
    f = 720 / np.tan(np.radians(fov / 2)); K = np.array([[f, 0, 720], [0, f, 450], [0, 0, 1]], np.float64)
    r0, t0, e0, _ = solve(f, 0.0)
    rv, tv, errs = [r0.ravel()], [t0.ravel()], [e0]
    for k in range(1, nfr):
        ok, r, t = cv2.solvePnP(obj, quad_at(k / fps), K, None, rv[-1].copy(), tv[-1].copy(), True, cv2.SOLVEPNP_ITERATIVE)
        rv.append(r.ravel()); tv.append(t.ravel())
        p, _ = cv2.projectPoints(obj, r, t, K, None); errs.append(float(np.abs(p.reshape(4, 2) - quad_at(k / fps)).max()))
    rv = np.array(rv); tv = np.array(tv)
    print("track max reproj px", round(max(errs), 2))
    rvs = gaussian_filter1d(rv, 2.5, axis=0, mode="nearest"); tvs = gaussian_filter1d(tv, 2.5, axis=0, mode="nearest")
    Cs = []
    for k in range(nfr):
        R, _ = cv2.Rodrigues(rvs[k]); C = np.eye(4); C[:3, :3] = R.T; C[:3, 3] = -R.T @ tvs[k]; Cs.append(C)
    # A long lens cannot tell +yaw from -yaw, so the solved orbit bounces off the front pose. The reference frames show the
    # camera on the phone's right early on and on its left (buttons visible) after about 4 s, so: sign + until 205,
    # smooth through 0, sign - from 250. |yaw| stays what the track says.
    yaw = np.array([np.arctan2(C[0, 3], C[2, 3]) for C in Cs])
    ks = np.arange(nfr); u = np.clip((ks - 205) / 45.0, 0, 1); sgn = 1 - 2 * (u * u * (3 - 2 * u))
    yaw_new = gaussian_filter1d(sgn * np.abs(yaw), 4, mode="nearest")
    mats = []
    for k in range(nfr):
        a = yaw_new[k] - yaw[k]; c, sn = np.cos(a), np.sin(a)
        Ry = np.array([[c, 0, sn, 0], [0, 1, 0, 0], [-sn, 0, c, 0], [0, 0, 0, 1]])
        mats.append((Ry @ Cs[k] @ np.diag([1, -1, -1, 1])).tolist())   # OpenCV camera -> Blender camera, units mm
    lens = f / 1440 * 36.0
    json.dump({"fps": fps, "lens_mm": lens, "sensor_mm": 36.0, "mats": mats}, open(path, "w"))
    print("lens mm", round(lens, 1), "dist start/end mm", round(float(np.linalg.norm(tvs[0]))), round(float(np.linalg.norm(tvs[-1]))))
if __name__ == "__main__" and len(sys.argv) > 1 and sys.argv[1] == "export":
    export()
