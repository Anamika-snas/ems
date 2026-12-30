"""Grade for the autumn shore. python autumn_c.py <night|day> <w> <h> <in prefix> <out prefix> [fast]"""
from finish import *
mode, W, H, P, O = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5]; fast = "fast" in sys.argv; night = mode == "night"; tall = H > W
F = Frame(W, H, 54 if not tall else 33, .60 if not tall else .55); bg, fg = load(P + "_bg", W, H), load(P + "_fg", W, H); n = Noise2(31); az, el, dz = F.az, F.el, F.dz; e = np.maximum(el, 0)
SUN = (-20.4, 7.3) if not tall else (-9, 11)
a = F.ang(*SUN); spot = on_screen(F, *SUN); cov = clouds(F, n, (.30, .95), (.9, 3.4), lo=-.16, hi=.50)
near = np.exp(-np.abs(az - SUN[0]) / 20)[..., None]
if night:
    # last ember of the day behind the hills, the rest already wine and ink
    sky = ramp(e, [(0, C(.300, .100, .046)), (2.2, C(.185, .060, .044)), (6, C(.066, .032, .054)), (13, C(.025, .0185, .050)), (24, C(.0125, .012, .040)), (45, C(.007, .008, .028))])
    sky *= mix(.42, 1.25, near); sky += (np.exp(-a / 4.2)[..., None] * C(1.7, .56, .115) + np.exp(-a / 8.5)[..., None] * C(.42, .118, .044)) * (.30 if tall else 1)
    lit = mix(C(.034, .020, .034), C(.52, .165, .070), np.exp(-e / 7)[..., None] * near); sky = mix(sky, lit, (cov * .58)[..., None]); sky += starfield(F, 12, 260, 9, 24, .40)[..., None] * (1 - cov[..., None]) ** 2 * C(.55, .50, .52) * .34
    fogc = C(.036, .025, .050) + near * C(.050, .017, .008) + np.exp(-a / 9)[..., None] * C(.62, .190, .055); far_k, low_k, lake_k = 1900, .78, .55
else:
    sky = ramp(e, [(0, C(1.00, .83, .62)), (3, C(1.00, .87, .70)), (9, C(.96, .88, .77)), (18, C(.86, .85, .82)), (34, C(.70, .76, .80))])
    sky = mix(sky, C(1.04, .95, .84), (cov * .55)[..., None]); sky += np.exp(-a / 2.6)[..., None] * C(1.6, 1.2, .72) + np.exp(-a / 11)[..., None] * C(.42, .28, .13)
    fogc = C(.93, .80, .635) + near * C(.10, .06, .01); far_k, low_k, lake_k = 1050, .80, .62
z = np.minimum(bg["z"], 14000); hgt = F.height(z, 1.7); solid = bg["rgba"][..., 3:]; nn = n.fbm(az * .13 + z / 700, hgt / 40 + z / 520, 5); far = 1 - np.exp(-(z / far_k) ** 1.0)
bank = np.exp(-np.maximum(hgt - 2, 0) / (17 * (1 + 1.1 * nn))) * ss(70, 330, z) * low_k * (.85 + .6 * nn); lake = np.exp(-np.maximum(hgt, 0) / 3.0) * ss(38, 190, z) * lake_k * (.8 + .7 * n.fbm(az * .22, el * 1.4, 4))
f = np.clip(1 - (1 - far) * (1 - np.clip(bank, 0, .93)) * (1 - np.clip(lake, 0, .9)), 0, 1)[..., None]; col = np.minimum(bg["rgba"][..., :3], 6)
if night: col = softclip(col, .60)
else: col = np.where((hgt < .05)[..., None] & (bg["shine"][..., None] > .5), np.minimum(col, 1.15), col)
back = col * (1 - f) + fogc * f * solid + sky * (1 - solid)
fr = fg["rgba"].copy(); fz = np.minimum(fg["z"], 90); A = np.clip(fr[..., 3:], 0, 1); hf = F.height(fz, 1.7); foot = (ss(0, 1.5, hf) * .5 + .5 + ss(12, 10.5, fz) * .5 * ss(1.5, 0, hf))[..., None] if not night else 1.; fr[..., :3] = fr[..., :3] * foot * (1 if night else C(1.03, .98, .90)); ff = (1 - np.exp(-np.maximum(fz - 9, 0) / (150 if night else 210)))[..., None] * A; fr[..., :3] = fr[..., :3] * (1 - ff / np.maximum(A, 1e-3)) + fogc * ff * (.45 if night else 1)
# light shafts: the bright sky seen between trunks and leaves, smeared away from the sun
open_ = (1 - A[..., 0]) * (1 - solid[..., 0] * (1 - np.clip(f[..., 0], 0, 1) * .55)); src = (open_ * np.exp(-a / (15 if night else 19)))[..., None] * (C(.50, .16, .055) if night else C(1.0, .80, .50)); sh = rays(src.astype(np.float32), F, spot)
back = back + sh * (.42 if night else .50); fr[..., :3] += sh * A * (.13 if night else .30)
back = glow(back, .50 if night else .95, .55 if night else .34, (6, 26, 90), F.px, (1.05, .92, .80))
EXP = 1.62 if night else 1.07; white = 5. if night else 2.7
def grade(x):
    y = enc(tone(x * EXP, white)); l = lum(y)[..., None]
    if night: y = mix(y * C(1.02, .93, 1.05), y * C(1.04, .99, .93), ss(.08, .5, l)); y = np.clip(l + (y - l) * 1.05, 0, 1)
    else: y = mix(y * C(1.02, .965, .985), y * C(1.012, 1., .965), ss(.35, .95, l)); y = np.clip(l + (y - l) * 1.10, 0, 1)
    return y
B = grade(back); G = grade(np.where(A > 1e-3, fr[..., :3] / np.maximum(A, 1e-3), 0)); R_ = (room(F, soft=.11) if night else room(F))[..., None]
T = .53 if tall and not night else None; B, G = calm(B, R_, night, C(.975, .915, .825), T), calm(G, R_ * .8, night, C(.985, .905, .795), T)
finish(O, F, B, G, A, bg, fg, f[..., 0], night, fast)
