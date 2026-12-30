"""Grade for the summer shore. python summer_c.py <night|day> <w> <h> <in prefix> <out prefix> [fast]"""
from finish import *
mode, W, H, P, O = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5]; fast = "fast" in sys.argv; night = mode == "night"; tall = H > W
F = Frame(W, H, 54 if not tall else 33, .60 if not tall else .55); bg, fg = load(P + "_bg", W, H), load(P + "_fg", W, H); n = Noise2(83); az, el, dz = F.az, F.el, F.dz; e = np.maximum(el, 0)
SUN = (21.4, 4.0) if not tall else (10.5, 6.0); a = F.ang(*SUN); near = np.exp(-np.abs(az - SUN[0]) / (11 if night else 20))[..., None]
if night: near = np.exp(-np.hypot((az - SUN[0]) / 1.7, np.maximum(el - 1, 0)) / 9)[..., None]
cir = clouds(F, n, (.26, 1.5), (.9, 5.2), lo=-.02, hi=.62)
# three decks of cloud: far and small at the skyline, a tall tower on the left, a loose one above
c1, l1 = cumulus(F, n, 3.1, 3.6, 7.0, 1.75, .02, .45, .75); c2, l2 = cumulus(F, n, 11.4, 5.6, 17.0, .80, -.075 - .10 * np.exp(-((az + 15) / 9) ** 2), .42, .80); c3, l3 = cumulus(F, n, 23.9, 17.0, 14.0, .62, .06, .40, .70)
if night:
    sky0 = ramp(e, [(0, C(.86, .350, .115)), (1.4, C(.52, .215, .105)), (3.4, C(.205, .120, .105)), (6.5, C(.062, .078, .098)), (12, C(.0165, .043, .075)), (24, C(.0062, .021, .052)), (45, C(.003, .010, .031))]); sky0 *= mix(.50, 1.10, near); sky0 += np.exp(-a / 4.5)[..., None] * C(.80, .300, .080)
    sky = mix(sky0, mix(C(.018, .040, .066), C(.62, .220, .105), np.exp(-e / 5)[..., None] * (.18 + .82 * near)), (cir * .55)[..., None])
    for c, l, k in ((c3, l3, .55), (c2, l2, .80), (c1, l1, .85)): und = np.clip(1 - l, 0, 1); col = mix(C(.017, .034, .058), C(.40, .135, .085), (np.exp(-e / 7) * (.25 + .75 * und))[..., None] * (.35 + .65 * near)) + (l ** 2 * .012)[..., None] * C(.6, .9, 1.2); sky = mix(sky, col, (c * k)[..., None])
    sky += starfield(F, 33, 380, 10, 24, .42)[..., None] * (1 - np.maximum(c2, c3)[..., None]) ** 2 * C(.62, .70, .80) * .46; fogc = C(.050, .072, .092) + near * C(.200, .085, .036) + np.exp(-a / 8)[..., None] * C(.34, .130, .040); far_k, low_k = 7500, .62; pathc = C(1.55, .60, .17)
else:
    sky0 = ramp(e, [(0, C(1.05, .86, .60)), (2.5, C(1.03, .89, .68)), (6, C(.93, .91, .79)), (11, C(.66, .87, .90)), (18, C(.38, .73, .89)), (28, C(.20, .56, .84)), (44, C(.11, .40, .74))]); sky0 = mix(sky0, sky0 * C(1.06, .97, .84), near); sky0 += np.exp(-a / 3.0)[..., None] * C(1.5, .98, .46) + np.exp(-a / 12)[..., None] * C(.42, .25, .09)
    sky = mix(sky0, C(1.08, 1.0, .90), (cir * .42)[..., None])
    for c, l, k in ((c3, l3, .80), (c2, l2, .95), (c1, l1, .92)): warm = np.exp(-e / 12)[..., None]; col = mix(mix(C(.60, .69, .82), C(.90, .74, .66), warm), mix(C(1.12, 1.05, .94), C(1.16, .97, .70), warm), l[..., None]) + np.exp(-a / 14)[..., None] * (l ** 2)[..., None] * C(.30, .18, .05); sky = mix(sky, col, (c * k)[..., None])
    sky = mix(sky, C(3.2, 2.6, 1.7), (ss(1.25, .85, a))[..., None]); fogc = C(.86, .86, .78) + near * C(.20, .08, -.10) + np.exp(-a / 9)[..., None] * C(.30, .16, .02); far_k, low_k = 5200, .60; pathc = C(2.6, 1.75, .85)
z = np.minimum(bg["z"], 15000); hgt = F.height(z, 1.7); solid = bg["rgba"][..., 3:]; nn = n.fbm(az * .10 + z / 1500, hgt / 70 + z / 1200, 5); far = 1 - np.exp(-(z / far_k) ** .80)
low = np.exp(-np.maximum(hgt - 5, 0) / (34 * (1 + 1.1 * nn) + z * .010)) * ss(420, 1500, z) * low_k * (.80 + .7 * nn); water = ss(.4, .9, bg["shine"]) * (hgt < .4); lake = np.exp(-np.maximum(hgt, 0) / 4) * ss(260, 1500, z) * .62
f = np.clip(1 - (1 - far) * (1 - np.clip(low, 0, .90)) * (1 - np.clip(lake, 0, .85)), 0, 1)[..., None]; col = softclip(bg["rgba"][..., :3], .50 if night else 1.6)
# clouds in the water, broken up by the ripples; then the sun's path
q = 1 / np.maximum(-dz, .004); rip = n.fbm(F.dx * q * .9, q * 2.4, 4); row = np.clip((2 * F.hz - F.v) * H + rip * 26 * F.px * ss(0, .12, -dz), 0, H - 1).astype(np.float32); xs = (np.arange(W, dtype=np.float32)[None] + rip * 9 * F.px).astype(np.float32); d = blur((sky - sky0).astype(np.float32), 3 * F.px + .6); d = cv2.remap(d, xs, row, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); fres = .08 + .92 * np.exp(np.minimum(dz, 0) * 9.5); open_ = ss(.30, .62, lum(col) / (.02 + (.30 if night else .95) * fres)); col = col + np.clip(d, -.4, .5) * (water * fres * open_ * .75)[..., None]
fogc = mix(C(.016, .027, .041) + near * C(.150, .060, .024), fogc, np.exp(-np.maximum(hgt, 0) / 230)[..., None]) if night else fogc
if not night: col = col + (water * ss(-4, -20, az) * ss(.30, .04, lum(col)))[..., None] * C(.022, .066, .078); col = mix(col, col * C(.74, 1.06, 1.10) + C(.0, .018, .026), (water * np.clip(1 - near[..., 0] * 1.35, 0, 1))[..., None]); col = mix(col, col * C(1.05, .96, .84), (water * np.clip(near[..., 0] * 1.5 - .35, 0, 1))[..., None])
wd = 1.6 + 30 * np.maximum(-dz, 0) ** .8; spark = ss(.02, .46, n.fbm(F.dx * q * 2.6 + 3, q * 7.5, 3) + .16) ; fine = ss(.12, .50, n.fbm(F.dx * q * 6.5, q * 17, 2)); path = np.exp(-((az - SUN[0]) / wd) ** 2) * water * (.18 + .62 * spark + .75 * fine * spark) * np.clip(.35 + 5 * np.maximum(-dz, 0) ** .5, 0, 1); boatmask = 1 - ss(.0, .5, bg["shine"] * 0); col = col + path[..., None] * pathc * (.62 if night else .95)
back = col * (1 - f) + fogc * f * solid + sky * (1 - solid); back = glow(back, .70 if night else 1.0, .60 if night else .46, (6, 26, 100), F.px, (1.06, .94, .78))
fr = fg["rgba"].copy(); fz = np.minimum(fg["z"], 90); A = np.clip(fr[..., 3:], 0, 1); fr[..., :3] += (np.exp(-a / 16)[..., None] * (C(.030, .011, .003) if night else C(.16, .09, .02))) * A
EXP = 1.45 if night else 1.07; white = 4.5 if night else 2.6
def grade(x):
    y = enc(tone(x * EXP, white)); l = lum(y)[..., None]
    if night: y = mix(y * C(.92, 1.0, 1.07), y * C(1.03, .985, .95), ss(.08, .5, l)); y = np.clip(l + (y - l) * 1.10, 0, 1)
    else: y = mix(y * C(.98, 1.0, 1.0), y * C(1.012, 1., .975), ss(.35, .95, l)); y = np.clip(l + (y - l) * 1.14, 0, 1)
    return y
B = grade(back); G = grade(np.where(A > 1e-3, fr[..., :3] / np.maximum(A, 1e-3), 0)); RB = room(F, soft=.15, x1=1.3) * halo(F, SUN[0], 2.0, .5, 7.6) if night and not tall else None; R_ = (room(F, soft=.15, x1=.835) if night else np.where(F.v > .60, room(F, soft=.125), room(F)))[..., None]; pale = C(.945, .950, .915)
B, G = calm(B, R_ if RB is None else RB[..., None], night, pale), calm(G, R_ * .7, night, pale)
finish(O, F, B, G, A, bg, fg, f[..., 0], night, fast, shine=np.clip(path * 1.4, 0, 1) + .25 * water)
