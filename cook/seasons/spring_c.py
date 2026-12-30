"""Grade for the spring shore. python spring_c.py <night|day> <w> <h> <in prefix> <out prefix> [fast]"""
from finish import *
mode, W, H, P, O = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5]; fast = "fast" in sys.argv; night = mode == "night"; tall = H > W
F = Frame(W, H, 54 if not tall else 33, .60 if not tall else .55); bg, fg = load(P + "_bg", W, H), load(P + "_fg", W, H); n = Noise2(57); az, el, dz = F.az, F.el, F.dz; e = np.maximum(el, 0)
SUN = (-20.7, 5.5) if not tall else (-9, 8); a = F.ang(*SUN); near = np.exp(-np.abs(az - SUN[0]) / 22)[..., None]; cov = clouds(F, n, (.34, 1.2), (1.1, 4.2), lo=-.12, hi=.55)
if night:
    # blue hour: rose at the water, violet above it, a young moon following the sun down
    sky = ramp(e, [(0, C(.330, .160, .200)), (2.5, C(.215, .125, .215)), (7, C(.105, .078, .190)), (14, C(.044, .042, .130)), (26, C(.0185, .021, .078)), (45, C(.009, .011, .046))]); sky *= mix(.62, 1.12, near); sky += np.exp(-a / 7)[..., None] * C(.34, .130, .105)
    lit = mix(C(.040, .036, .100), C(.36, .165, .235), (np.exp(-e / 9)[..., None] * (.35 + .65 * near))); sky = mix(sky, lit, (cov * .60)[..., None]); sky += starfield(F, 21, 300, 9, 22, .42)[..., None] * (1 - cov[..., None]) ** 2 * C(.60, .60, .80) * .42
    fogc = C(.112, .088, .190) + near * C(.090, .040, .040) + np.exp(-a / 10)[..., None] * C(.15, .062, .050); far_k, low_k, lake_k, tint = 5200, .70, .55, C(.98, .96, 1.06)
else:
    sky = ramp(e, [(0, C(1.00, .86, .79)), (3, C(1.00, .89, .85)), (9, C(.92, .87, .92)), (18, C(.80, .83, .95)), (34, C(.64, .73, .93))]); sky = mix(sky, C(1.05, .97, .95), (cov * .60)[..., None]); sky += np.exp(-a / 1.9)[..., None] * C(1.5, 1.15, .82) + np.exp(-a / 9)[..., None] * C(.34, .22, .14)
    disc = ss(1.35, .95, a); sky = mix(sky, C(2.6, 2.3, 1.9), (disc * .85)[..., None]); fogc = C(.955, .880, .905) + near * C(.08, .045, -.02) + np.exp(-a / 8)[..., None] * C(.16, .09, .02); far_k, low_k, lake_k, tint = 3600, .78, .60, C(1, 1, 1)
z = np.minimum(bg["z"], 15000); hgt = F.height(z, 1.7); solid = bg["rgba"][..., 3:]; nn = n.fbm(az * .12 + z / 1100, hgt / 55 + z / 900, 5); far = (1 - np.exp(-(z / far_k) ** .85)) * (1 - (.10 if night else .24) * ss(250, 1900, hgt))
low = np.exp(-np.maximum(hgt - 4, 0) / (30 * (1 + 1.1 * nn) + z * .012)) * ss(105, 420, z) * low_k * (.80 + .7 * nn); lake = np.exp(-np.maximum(hgt, 0) / 2.6) * ss(46, 230, z) * lake_k * (.8 + .8 * n.fbm(az * .20, el * 1.3 + 4, 4))
f = np.clip(1 - (1 - far) * (1 - np.clip(low, 0, .92)) * (1 - np.clip(lake, 0, .88)), 0, 1)[..., None]; col = np.minimum(bg["rgba"][..., :3], 5) * tint
if night: col = np.where((hgt < .05)[..., None], softclip(col, .55), col); fogc = mix(C(.034, .031, .088) + near * C(.050, .022, .030), fogc, np.exp(-np.maximum(hgt, 0) / 240)[..., None])
if night and not tall:
    LX, LY = .8505, .706; rx = (F.u - LX) / (.010 + .055 * np.maximum(F.v - LY - .06, 0)); ry = np.maximum(F.v - LY - .065, 0); q = 1 / np.maximum(-dz, .004); streak = ss(.05, .5, n.fbm(F.dx * q * 5, q * 26, 3) + .22); col = col + (np.exp(-rx ** 2) * np.exp(-ry / .085) * (F.v > LY + .06) * (.25 + .9 * streak) * ss(.4, .9, bg["shine"]))[..., None] * C(1.0, .42, .13) * .55
back = col * (1 - f) + fogc * f * solid + sky * (1 - solid)
fr = fg["rgba"].copy(); fz = np.minimum(fg["z"], 90); A = np.clip(fr[..., 3:], 0, 1); ff = (1 - np.exp(-np.maximum(fz - 8, 0) / 130))[..., None] * A; fr[..., :3] = fr[..., :3] * tint * (1 - ff / np.maximum(A, 1e-3)) + fogc * ff
back = glow(back, .60 if night else .95, .60 if night else .42, (6, 26, 90), F.px, (1.03, .96, .98)); hot = fr[..., :3].copy(); fr[..., :3] = glow(fr[..., :3], 1.0 if night else 1.1, .95 if night else .18, (6, 26, 80), F.px)
spill = np.maximum(fr[..., :3] - hot, 0) * (1 - A); back = back + spill; fr[..., :3] = np.where(A > 1e-3, fr[..., :3] * 1.0 - spill, 0)
EXP = 1.50 if night else 1.13; white = 4.5 if night else 2.7
def grade(x):
    y = enc(tone(x * EXP, white)); l = lum(y)[..., None]
    if night: y = mix(y * C(.93, .96, 1.10), y * C(1.02, .985, 1.00), ss(.10, .55, l)); y = np.clip(l + (y - l) * 1.08, 0, 1)
    else: y = mix(y * C(1.0, .985, 1.015), y * C(1.012, 1., .985), ss(.35, .95, l)); y = np.clip(l + (y - l) * 1.10, 0, 1)
    return y
B = grade(back); G = grade(np.where(A > 1e-3, fr[..., :3] / np.maximum(A, 1e-3), 0)); R_ = (room(F, soft=.11) if night else room(F))[..., None]; RB = (room(F, x0=-.5, soft=.11) * halo(F, SUN[0], 3.0, .5, 9.5))[..., None] if night and not tall else R_; pale = C(.965, .915, .935)
B, G = calm(B, RB, night, pale), calm(G, R_ * .7, night, pale)
finish(O, F, B, G, A, bg, fg, f[..., 0], night, fast)
