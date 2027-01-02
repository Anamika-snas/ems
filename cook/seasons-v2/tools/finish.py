"""finish.py <paintings> <masks> <out> [scene ...] : from paintings to what the site loads.

For every scene <season>-<light|dark>: lake-<scene>-wide and -tall as AVIF and WebP, and lake-<scene>-map.webp, a small map of the wide
picture that tells the engine (components/student/season/sky-gl.ts) what may move:
    red    mist, and in the foreground the boat          green  water, and from one half up the light on it; above the far shore: stars
    blue   leaves and grass, by how far they give           alpha  what petals and snow pass behind
And pictures.css, with a preview of a few dozen pixels for each."""
import sys, os, io, re, glob, base64, json, numpy as np, cv2
from PIL import Image
P, M, OUT = sys.argv[1:4]; PICK = sys.argv[4:]
WIDE, TALL, MAP, HORIZON = (1920, 1080), (900, 1800), (512, 288), .56
QUALITY = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "quality.json")))
SCENES = [f"{s}-{m}" for s in ("spring", "summer", "autumn", "winter") for m in ("light", "dark")]
blur = lambda a, s: cv2.GaussianBlur(a.astype(np.float32), (0, 0), s)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
lum = lambda c: c @ np.array([.2126, .7152, .0722], np.float32)
load = lambda p: np.asarray(Image.open(p).convert("RGB"), np.float32) / 255


def fit(a, size):
    """Cut to shape from the middle, then to size."""
    (w, h), (H, W) = size, a.shape[:2]
    if abs(W * h / (H * w) - 1) < .015: return cv2.resize(a, size, interpolation=cv2.INTER_AREA)     # painted a hair taller than it is
    if W * h > H * w: k = round(H * w / h); a = a[:, (W - k) // 2:(W - k) // 2 + k]
    else: k = round(W * h / w); a = a[(H - k) // 2:(H - k) // 2 + k]
    return cv2.resize(a, size, interpolation=cv2.INTER_AREA if a.shape[1] >= w else cv2.INTER_CUBIC)


def grade(a, name, shape):
    """The last touch on a painting: light and colour only."""
    season, mode = name.split("-"); H, W = a.shape[:2]; x, y = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H); wide = shape == "wide"
    shore = HORIZON if wide else .42; mix_ = lambda b, w: a * (1 - w[..., None]) + b * w[..., None]
    hi, lo = a.max(-1), a.min(-1); sat = (hi - lo) / np.maximum(hi, .02); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    # the boat's violet stays a quiet signature
    a = mix_(lum(a)[..., None] * .92 + .02 + 0 * a, blur(((b > g * 1.35) & (r > g * 1.12) & (sat > .45) & (y > shore + .12)).astype(np.float32), 2) * .30)
    if name == "spring-light":                       # the sky around the sun: cream, not mint
        cream = np.stack([a[..., 0], np.minimum(a[..., 1], a[..., 0] * .985 + .004 + .5 * np.clip(a[..., 2] - a[..., 0], 0, 1)), a[..., 2]], -1); a = mix_(cream, ss(.84, .93, blur(lum(a), 3)))
    if name == "winter-light" and wide:              # twigs in the snow that looked like a signature
        m = np.zeros((H, W), np.uint8); m[1036:1080, 174:232] = 255; u = (np.clip(a, 0, 1) * 255).astype(np.uint8); a = cv2.inpaint(u, m, 9, cv2.INPAINT_TELEA).astype(np.float32) / 255
    if mode == "dark" and wide:                      # no stars on the mountain
        far = cv2.resize(np.asarray(Image.open(f"{M}/{season}-far.png").getchannel("A"), np.float32) / 255, (W, H)); inside = cv2.erode(far, np.ones((23, 23)))
        calm = cv2.medianBlur((np.clip(a, 0, 1) * 255).astype(np.uint8), 9).astype(np.float32) / 255
        if season != "winter": a = mix_(calm, blur(cv2.dilate((lum(a) - lum(calm) > .035).astype(np.float32), np.ones((3, 3))), .8) * (inside > .5))
        green = np.clip((a[..., 1] - np.maximum(a[..., 0], a[..., 2])) * 30, 0, 1) * (x > .58) * (x < .74) * (y > .76) * (y < .88); a = mix_(lum(a)[..., None] * np.array([1.1, .97, .96], np.float32), blur(green, 3))      # the lantern's gleam is not green
        if season != "winter":                       # one even fall of light from the zenith down to the glow; the stars stay
            land = sum(np.asarray(Image.open(f"{M}/{season}-{k}.png").getchannel("A"), np.float32) / 255 for k in ("water", "leaves", "grass", "tree", "far", "near"))
            sky = cv2.erode(1 - np.clip(cv2.resize(land, (W, H)), 0, 1), np.ones((9, 9))) * (y < shore); even = blur(a * sky[..., None], 34) / np.maximum(blur(sky, 34), 1e-3)[..., None]
            star = blur(cv2.dilate((lum(a) - lum(calm) > .035).astype(np.float32), np.ones((5, 5))), 1); a = mix_(even + np.clip(a - blur(a, 2), -.02, .02), blur(sky, 4) * (sky > 0) * (1 - np.clip(star, 0, 1)))
        if season == "summer":                       # and no light of their own on the hills after sunset
            l = lum(a); deep = np.clip(l + (l - blur(l, 9)) * .8, 0, 1)[..., None] * np.array([.47, .52, .74], np.float32)
            a = mix_(deep, blur(cv2.erode(far, np.ones((45, 45))), 7) * np.clip((blur(l, 4) - .165) * 22, 0, 1) * ss(.24, .31, y) * ss(shore - .02, shore - .08, y) * .9)
    if name == "winter-dark":                        # moonlight: dark ice, one soft path of light on it
        warm = blur(np.clip((a[..., 0] - a[..., 2]) * 6, 0, 1), 8); low = ss(shore - .02, shore + .10, y) * (1 - warm); a = a * (1 - .34 * low)[..., None]
        px = .712 if wide else .5; path = np.exp(-((x - px) / (.030 + .12 * (y - shore))) ** 2) * ss(shore - .01, shore + .06, y) * ss(shore + .34, shore + .05, y) * (lum(a) * 3) * (1 - warm)
        if wide: a = a + np.clip(path, 0, 1)[..., None] * np.array([.16, .22, .28], np.float32)
    return np.clip(a, 0, 1)


def save(a, name, quality):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); p = f"{OUT}/{name}"
    im.save(p + ".avif", quality=quality[0], speed=3, subsampling="4:2:0"); im.save(p + ".webp", quality=quality[1], method=6)
    return [os.path.getsize(p + e) // 1024 for e in (".avif", ".webp")]


def soft(a):
    """The picture shrunk to a few dozen pixels, written into the stylesheet: it shows until the real one is there."""
    h, w = a.shape[:2]; k = 36 if w > h else 18; f = io.BytesIO()
    t = cv2.resize(blur(a, max(h, w) / 90), (k, round(k * h / w)), interpolation=cv2.INTER_AREA)
    Image.fromarray((np.clip(t, 0, 1) * 255 + .5).astype(np.uint8)).save(f, "WEBP", quality=62, method=6)
    return "data:image/webp;base64," + base64.b64encode(f.getvalue()).decode()


def map_of(name, pic):
    season, mode = name.split("-"); night, winter = mode == "dark", season == "winter"
    m = {k: cv2.resize(np.asarray(Image.open(f"{M}/{season}-{k}.png").getchannel("A"), np.float32) / 255, WIDE, interpolation=cv2.INTER_LINEAR) for k in ("water", "leaves", "grass", "tree", "far", "near", "boat")}; m["near"] = m["near"] + m["boat"]
    W, H = WIDE; x, y = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H); l = lum(pic); sky = 1 - np.clip(sum(m.values()), 0, 1)
    # water: still where it meets the land, so that no shore and no post ever moves
    dry = cv2.dilate(np.clip(1 - m["water"], 0, 1), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21))); wet = np.clip(1 - blur(dry, 6) * 1.6, 0, 1) * ss(HORIZON + .004, HORIZON + .03, y)
    bright = blur(l, 3); light = np.maximum(ss(.34, .7, bright), .8 * np.exp(-((x - .712) / .05) ** 2) * (y < .80) * (name == "winter-dark")) if night else ss(.72, .95, bright)
    stars = blur(cv2.dilate((np.clip(l - blur(l, 7), 0, 1) * (blur(sky, 9) > .985) > .09).astype(np.float32), np.ones((5, 5))), 2) * (blur(l, 40) < .35) * night
    green = np.where(y > HORIZON, wet * (.5 + .5 * light), np.clip(stars * 2, 0, 1))
    # leaves hang free; grass stands still at the foot and gives at the tips
    hang = blur(m["leaves"], 5) * (.45 + .55 * ss(.0, .12, x))
    tips = cv2.distanceTransform((m["grass"] > .35).astype(np.uint8), cv2.DIST_L2, 5)
    give = np.clip(hang + blur(m["grass"] * np.exp(-tips / 46), 5) * .8 + blur(m["tree"] * winter, 4) * ss(.05, .16, x), 0, 1)
    open_ = np.clip(1 - blur(m["near"] + m["tree"] + m["leaves"], 4), 0, 1)
    mist = (np.exp(-((y - .548) / .030) ** 2) + .30 * np.exp(-((y - .63) / .07) ** 2)) * (m["far"] + m["water"] + .25 * sky) * open_ + .10 * sky * ss(.15, .5, y)
    boat = blur(cv2.dilate(m["boat"], np.ones((9, 9))), 5) * (1 - blur(cv2.dilate(np.clip(m["near"] - m["boat"], 0, 1), np.ones((3, 3))), 3))
    mist = blur(mist, 6) * ss(.69, .66, y) + boat * (not winter) * (y > .69)
    front = np.clip(m["leaves"] + m["grass"] + m["tree"] + m["near"] * (x > .75), 0, 1)
    a = cv2.resize(np.stack([np.clip(mist, 0, 1), green, give, blur(front, 2)], -1).astype(np.float32), MAP, interpolation=cv2.INTER_AREA)
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), "RGBA").save(f"{OUT}/lake-{name}-map.webp", lossless=True, exact=True, quality=100, method=6)
    return os.path.getsize(f"{OUT}/lake-{name}-map.webp") // 1024


def rules(season, previews):
    out = [f':is(.st-season, .st-ghost)[data-season="{season}"] {{']
    for time, mode in (("day", "light"), ("night", "dark")):
        for shape in ("wide", "tall"):
            n, v = f"lake-{season}-{mode}-{shape}", f"--{time}-{shape}"
            out += [f'  {v}-soft: url("{previews[n]}");', f"  {v}:", "    image-set(", f'      url("/season/{n}.avif") type("image/avif"),', f'      url("/season/{n}.webp") type("image/webp")', "    ),", f"    var({v}-soft);",
                    f'  {v}-old: url("/season/{n}.webp"), var({v}-soft);']
    return "\n".join(out + ["}"])


os.makedirs(OUT, exist_ok=True); keep = f"{OUT}/previews.json"; previews = json.load(open(keep)) if os.path.exists(keep) else {}
for name in PICK or SCENES:
    for shape, size in (("wide", WIDE), ("tall", TALL)):
        p = f"{P}/{name}-{shape}.png"
        if not os.path.exists(p): continue
        n = f"lake-{name}-{shape}"; a = grade(fit(load(p), size), name, shape).astype(np.float32); kb = save(a, n, QUALITY.get(f"{name}-{shape}", QUALITY[shape])); previews[n] = soft(a)
        print(n, "avif %d KB, webp %d KB" % tuple(kb), *([f"map {map_of(name, a)} KB"] if shape == "wide" else []), flush=True)
json.dump(previews, open(keep, "w"), indent=1)
if all(f"lake-{n}-{s}" in previews for n in SCENES for s in ("wide", "tall")):
    open(f"{OUT}/pictures.css", "w", encoding="utf8", newline="\n").write('/* The paintings of every season, by day (light theme) and by night (dark), for\n   wide and for upright screens; season-sky.css picks one and only that one is\n   loaded. "-soft" is the picture shrunk to a few dozen pixels, which shows\n   until the real one is there; "-old" is for browsers without AVIF.\n   Written by cook/seasons-v2/finish.py. */\n' + "\n".join(rules(s, previews) for s in ("spring", "summer", "autumn", "winter")) + "\n")
