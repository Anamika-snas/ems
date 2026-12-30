"""Grade for the winter shore. python winter_c.py <night|day> <w> <h> <in prefix> <out prefix> [fast]"""
from finish import *
mode, W, H, P, O = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4], sys.argv[5]; fast = "fast" in sys.argv; night = mode == "night"; tall = H > W
F = Frame(W, H, 54 if not tall else 33, .60 if not tall else .55); bg, fg = load(P + "_bg", W, H), load(P + "_fg", W, H); n = Noise2(5); az, el, dz = F.az, F.el, F.dz; MOON = (20.9, 13.0) if not tall else (9.6, 17.5); e = np.maximum(el, 0)
a = F.ang(*MOON)
# high thin cloud, laid out on a plane so it runs to the horizon in perspective
q = 1 / (np.maximum(dz, 0) + .055); cx, cy = F.dx * q, q; wp = n.fbm(cx * .5, cy * .5, 3); cl = n.fbm(cx * .42 + wp * 1.1 + 4, cy * 1.05 + wp * .8, 6, .54); cl2 = n.fbm(cx * 1.3 - 8, cy * 3.1 + wp, 5, .55); cov = ss(-.10, .52, cl + .30 * cl2 + .06) * ss(0, 3.5, el)
if night:
    sky = ramp(e, [(0, C(.050, .088, .170)), (3, C(.034, .064, .135)), (8, C(.017, .035, .084)), (19, C(.0065, .0145, .042)), (40, C(.003, .007, .024))])
    sky += np.exp(-a / 4.2)[..., None] * C(.075, .105, .165) + np.exp(-a / 14)[..., None] * C(.010, .018, .038)
    cloudlit = C(.030, .048, .086) * .5 + (np.exp(-a / 4.2) * .42 + np.exp(-a / 13) * .055)[..., None] * C(.80, .90, 1.05); sky = mix(sky, cloudlit, (cov * .62)[..., None])
    r = np.random.default_rng(9); m = 420; st = np.zeros((H, W), np.float32); xs, ys = r.random(m) * W, r.random(m) * H * .56; mag = r.pareto(1.7, m) * .10 + .05
    for x, y, g in zip(xs, ys, np.minimum(mag, 1.6)):
        s = (.75 + .35 * min(g, 1)) * max(F.px, .5); R = int(4 * s + 2); x0, y0 = int(x), int(y)
        if R < x0 < W - R and R < y0 < H - R: yy, xx = np.mgrid[y0 - R:y0 + R + 1, x0 - R:x0 + R + 1]; st[y0 - R:y0 + R + 1, x0 - R:x0 + R + 1] += g * np.exp(-((xx - x) ** 2 + (yy - y) ** 2) / (2 * s * s))
    st *= (1 - cov) ** 2 * ss(1.5, 9, el) * ss(4, 14, a); sky += st[..., None] * C(.62, .70, .85) * .55
    MR = 1.02; disc = ss(MR + .035, MR - .035, a); mx, my = (az - MOON[0]) / MR, (el - MOON[1]) / MR; mare = ss(-.12, .42, n.fbm(mx * 1.5 + 2.2, my * 1.5 + 7.4, 5)); limb = np.sqrt(np.clip(1 - (a / MR) ** 2, 0, 1)) ** .35; moon = C(1.0, .975, .92) * (2.5 * limb * (1 - .34 * mare))[..., None]; sky = mix(sky, moon, (disc * (1 - .22 * cov))[..., None])
    fogc = C(.052, .084, .150) + np.exp(-np.abs(az - MOON[0]) / 11)[..., None] * C(.050, .070, .105); key = 1.0
else:
    sky = ramp(e, [(0, C(.98, .86, .78)), (2.5, C(.92, .87, .86)), (7, C(.74, .82, .92)), (14, C(.56, .71, .90)), (30, C(.40, .58, .84))])
    sl = np.clip((az + 34) / 68, 0, 1); sky *= (1 + .10 * sl)[..., None] * C(1.02, 1, .985); sky = mix(sky, C(1.02, .94, .88), (cov * .60)[..., None] * (1 - .35 * ss(4, 16, el))[..., None])
    MR = 1.02; disc = ss(MR + .04, MR - .04, a); mx, my = (az - MOON[0]) / MR, (el - MOON[1]) / MR; mare = ss(-.12, .42, n.fbm(mx * 1.5 + 2.2, my * 1.5 + 7.4, 5)); sky = mix(sky, C(1.0, .99, .97), (disc * (.62 - .42 * mare) * (1 - .4 * cov))[..., None])
    fogc = ramp(np.clip(e, 0, 9), [(0, C(.90, .87, .87)), (9, C(.80, .86, .94))]); key = 1.
# mist: distance haze plus low banks lying between the ridges
z = np.minimum(bg["z"], 14000); hgt = F.height(z); solid = bg["rgba"][..., 3:]; far = 1 - np.exp(-(z / (15500 if night else 11500)) ** 1.15); nn = n.fbm(az * .11 + z / 2600, hgt / 170 + z / 1900, 5); low = np.exp(-np.maximum(hgt - 6, 0) / (95 * (1 + 1.1 * nn))) * ss(500, 3300, z) * (.80 + .5 * nn); lake = np.exp(-np.maximum(hgt, 0) / 9) * ss(260, 1000, z) * .62
f = np.clip(1 - (1 - far) * (1 - np.clip(low, 0, .93)) * (1 - lake), 0, 1)[..., None]; col = bg["rgba"][..., :3] * key
if night:
    path = bg["shine"][..., None] * 0; col = softclip(col, .60); wd = 1.1 + 15 * np.maximum(-dz, 0) ** .75; q = 1 / np.maximum(-dz, .004); br = ss(-.10, .45, n.fbm(F.dx * q * 1.6, q * 5.5, 4)); col = col + (np.exp(-((az - MOON[0]) / wd) ** 2) * (hgt < 1) * (.30 + .85 * br) * (.45 + .55 * bg['shine']) * .50)[..., None] * C(.58, .78, 1.05)
back = col * (1 - f) + fogc * f * solid + sky * (1 - solid)
back = glow(back, .55, .95 if night else .25, (5, 20, 80), F.px, (.86, .94, 1.06) if night else (1.05, 1, .96))
fr = fg["rgba"].copy(); fz = np.minimum(fg["z"], 80); ff = (1 - np.exp(-np.maximum(fz - 12, 0) / 150))[..., None] * fr[..., 3:]; fr[..., :3] = fr[..., :3] * key * (1 - ff / np.maximum(fr[..., 3:], 1e-3) * 1.) + fogc * ff
if night: fr[..., :3] *= C(.94, .98, 1.06) * .92
EXP = 1.85 if night else 1.04; white = 5. if night else 2.6
def grade(x):
    y = enc(tone(x * EXP, white)); l = lum(y)[..., None]
    if night: y = mix(y, y * C(.90, .97, 1.13), 1 - ss(.1, .65, l)); y = np.clip(l + (y - l) * 1.22, 0, 1)
    else: y = mix(y * C(.955, .985, 1.045), y * C(1.02, 1., .975), ss(.45, .95, l)); y = np.clip(l + (y - l) * 1.04, 0, 1)
    return y
al = np.clip(fr[..., 3:], 0, 1); B = grade(back); G = grade(np.where(al > 1e-3, fr[..., :3] / np.maximum(al, 1e-3), 0)); R_ = (room(F, soft=.15, x1=.85) if night else room(F))[..., None]; pale = C(.895, .925, .965)
T = .57 if tall and not night else None; RB = R_ * ss(1., 5.5, a)[..., None] if tall and night else R_; B, G = calm(B, RB, night, pale, T), calm(G, R_ * .7, night, pale, T)
if night:
    # dimmed moonlight must not turn olive: on snow, ice and cloud it goes to silver blue, the moon keeps its own warmth
    silver = lambda y: mix(y, lum(y)[..., None] * C(.74, .985, 1.56), (ss(-.34, -.10, y[..., 0] - y[..., 2]) * ss(.62, .40, lum(y)) * .85 * ss(1.1, 3. if tall else 2.2, a))[..., None]); B, G = silver(B), silver(G)
    # the boat stays violet under the moon instead of going pure blue
    hull = (ss(.42, .28, G[..., 1] / np.maximum(G[..., 2], 1e-3)) * ss(.04, .09, G[..., 2] - G[..., 1]) * (F.v > .5))[..., None]; G = mix(G, np.stack([G[..., 2] * .56, G[..., 2] * .44, G[..., 2] * 1.14], -1), hull)
finish(O, F, B, G, al, bg, fg, f[..., 0], night, fast)
