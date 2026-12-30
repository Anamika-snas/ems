"""Final plates -> web files. python encode.py <in dir> <out dir> [season letters] [tall]   ("tall": the phone pictures only)
For each season and mode: far + near (2048x1152), tall (900x1800, flat), map (512x288: mist, water or stars, give), as AVIF and WebP."""
import sys, os, io, base64, numpy as np, cv2
from PIL import Image
sys.argv, args = ['x'], sys.argv[1:]
from comp import *
IN, OUT = args[:2]; pick = args[2] if len(args) > 2 else 'suaw'; ONLY = args[3] if len(args) > 3 else ''; NAME = dict(s='spring', u='summer', a='autumn', w='winter'); os.makedirs(OUT, exist_ok=True)
QB, QN, QT = 64, 53, 60
def size(p): return os.path.getsize(p) // 1024
def write(a, name, qa, qw):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA' if a.shape[2] == 4 else 'RGB'); p = f'{OUT}/{name}'
    im.save(p + '.avif', quality=qa, speed=4, subsampling='4:2:0'); im.save(p + '.webp', quality=qw, method=6, alpha_quality=88); return size(p + '.avif'), size(p + '.webp')
def dither(a, seed): return a + (np.random.default_rng(seed).random(a.shape[:2] + (1,), np.float32) - .5) * (1.6 / 255)
def bleed(c, al, px):
    """Carry the leaf colours out past their edges, so the lossy file has no dark rim."""
    for s in (2.5, 8, 30): w = blur(al.astype(np.float32), s * px) + 1e-5; f = blur((c * al[..., None]).astype(np.float32), s * px) / w[..., None]; m = ss(.0, .25, al)[..., None] if s == 2.5 else ss(0, .02, seen)[..., None]; c = c * m + f * (1 - m); seen = w if s == 2.5 else np.maximum(seen, w)
    return c
def wash(img):
    """A picture of a few dozen pixels, written into the page itself: it shows, soft, until the painting has arrived."""
    h, w = img.shape[:2]; k = 36 if w > h else 18; t = cv2.resize(blur(img.astype(np.float32), max(h, w) / 90), (k, round(k * h / w)), interpolation=cv2.INTER_AREA); f = io.BytesIO()
    Image.fromarray((np.clip(t, 0, 1) * 255 + .5).astype(np.uint8), 'RGB').save(f, 'WEBP', quality=62, method=6); return 'data:image/webp;base64,' + base64.b64encode(f.getvalue()).decode()
def give(L, sway, al, W, H):
    """How far the near picture may move: anchored where it grows, free at the tips."""
    u, v = np.meshgrid((np.arange(W) + .5) / W, (np.arange(H) + .5) / H); s = np.clip(sway, 0, 1)
    if L == 's': g = np.where(v < .72, np.clip(v / .40, 0, 1) ** 1.15, .62)
    elif L == 'a': g = np.clip(np.minimum(u, 1 - u) / .30, .12, 1) ** 1.1
    elif L == 'u': g = np.clip((1.04 - v) / .38, 0, 1) ** .9
    else: s = np.where((s > .42) & (s < .68), 1., 0.); g = np.clip((.88 - v) / .10, 0, 1)
    s = (s * g * al).astype(np.float32); k = 9 * W / 2560; return np.clip(blur(s, k) / (blur(al.astype(np.float32), k) + .02), 0, 1)
washes = {}
for L in pick:
    for m, mode in (('day', 'light'), ('night', 'dark')):
        nm = f'{NAME[L]}-{mode}'; p = f'{IN}/{L}_{m}'
        if ONLY != 'tall' and os.path.exists(p + '_c.npz'):
            d = np.load(p + '_c.npz'); W, H = 2048, 1152; f32 = lambda k: d[k].astype(np.float32); bg, fg = f32('bg'), f32('fg'); al = np.clip(fg[..., 3], 0, 1); hh, ww = al.shape; pxs = ww / 2560
            far = cv2.resize(bg, (W, H), interpolation=cv2.INTER_AREA); near = cv2.resize(np.concatenate([bleed(fg[..., :3], al, pxs), al[..., None]], -1), (W, H), interpolation=cv2.INTER_AREA); near[..., 3] = ss(.02, .98, near[..., 3]) * .5 + near[..., 3] * .5
            a = write(dither(far, 1), nm + '-far', QB, 82); b = write(near, nm + '-near', QN, 80)
            z = d['z']; sky = z > 5e4; l = lum(bg); pt = np.clip(l - blur(l.astype(np.float32), 9 * pxs), 0, 1) * sky; stars = np.clip(blur(cv2.dilate((pt > .10).astype(np.float32), np.ones((5, 5))) * (blur(l.astype(np.float32), 40 * pxs) < .30), 3 * pxs) * 2.2, 0, 1); wat = np.clip(f32('shine'), 0, 1.4)
            if L == 'u': wat = np.where(wat > .2, .5 + .5 * np.clip((wat - .25) / .9, 0, 1), 0)
            elif L == 'w': u = (np.arange(ww) + .5) / ww; wat = wat * (.5 + .5 * np.exp(-((u[None] - .87) / .07) ** 2) * (m == 'night'))
            else: wat = wat * .5 + (.5 * wat * np.exp(-(((np.arange(ww) + .5) / ww)[None] - .852) ** 2 / .0006) if L == 's' and m == 'night' else 0)
            v = ((np.arange(hh) + .5) / hh)[:, None]; G = np.where(v < .59, stars, wat); mist = np.clip(f32('f') * (1 - .55 * sky), 0, 1) if True else 0; mist = np.where(sky, .30 * ss(.10, .60, v) * np.ones_like(l), mist)
            mp = np.stack([blur(mist.astype(np.float32), 8 * pxs), G.astype(np.float32), give(L, f32('sway'), al, ww, hh)], -1); mp = cv2.resize(mp, (512, 288), interpolation=cv2.INTER_AREA); Image.fromarray((np.clip(mp, 0, 1) * 255 + .5).astype(np.uint8), 'RGB').save(f'{OUT}/{nm}-map.webp', lossless=True, quality=100, method=6)
            full = far * (1 - near[..., 3:]) + near[..., :3] * near[..., 3:]; washes.setdefault(nm, {})['wide'] = wash(full); cv2.imwrite(f'{IN}/{nm}-wide.jpg', (np.clip(full, 0, 1)[..., ::-1] * 255).astype(np.uint8), [1, 90]); print(nm, 'far avif/webp %d/%d KB, near %d/%d KB, map %d KB' % (*a, *b, size(f'{OUT}/{nm}-map.webp')), 'cover %.2f' % float((al > .02).mean()), flush=True)
        if os.path.exists(p + '_p_c.npz'):
            d = np.load(p + '_p_c.npz'); fg = d['fg'].astype(np.float32); al = np.clip(fg[..., 3:], 0, 1); t = cv2.resize(d['bg'].astype(np.float32) * (1 - al) + fg[..., :3] * al, (900, 1800), interpolation=cv2.INTER_AREA); c = write(dither(t, 2), nm + '-tall', QT, 80); washes.setdefault(nm, {})['tall'] = wash(t); print(nm, 'tall %d/%d KB' % c, flush=True)
import json; old = json.load(open(f'{IN}/washes.json')) if os.path.exists(f'{IN}/washes.json') else {}
for k, v in washes.items(): old.setdefault(k, {}).update(v)
json.dump(old, open(f'{IN}/washes.json', 'w'), indent=1)
def rules(season):
    """One season's custom properties, laid out the way the project's formatter wants them."""
    out = [f':is(.st-season, .st-ghost)[data-season="{season}"] {{']
    def many(name, parts):
        line = f'  {name}: ' + ', '.join(parts) + ';'
        if len(line) <= 80 and not any('image-set' in q for q in parts): return [line]
        rows, row = [], ''
        for q in parts:
            if 'image-set' in q: rows += [row] * bool(row) + [q]; row = ''; continue
            if row and len(f'    {row}, {q},') > 80: rows.append(row); row = q
            else: row = f'{row}, {q}' if row else q
        return [f'  {name}:'] + ['    ' + r + (';' if k == len(rows + [row] * bool(row)) - 1 else ',') for k, r in enumerate(rows + [row] * bool(row))]
    for time, mode in (('day', 'light'), ('night', 'dark')):
        n = f'{season}-{mode}'; w = old.get(n, {}); modern = lambda l: f'image-set(\n      url("/season/{n}-{l}.avif") type("image/avif"),\n      url("/season/{n}-{l}.webp") type("image/webp")\n    )'
        for shape, layers in (('wide', ('near', 'far')), ('tall', ('tall',))):
            v = f'--{time}-{shape}'; soft = w.get(shape, 'data:,')
            out += [f'  {v}-soft: url("{soft}");'] + many(v, [*map(modern, layers), f'var({v}-soft)']) + many(v + '-old', [f'url("/season/{n}-{l}.webp")' for l in layers] + [f'var({v}-soft)'])
    return '\n'.join(out + ['}'])
open(f'{OUT}/pictures.css', 'w', encoding='utf8', newline='\n').write('/* The paintings of every season, by day (light theme) and by night (dark), for\n   wide and for upright screens; season-sky.css picks one and only that one is\n   loaded. "-soft" is the picture shrunk to a few dozen pixels, which shows\n   until the real one is there; "-old" is for browsers without AVIF.\n   Written by cook/seasons/encode.py. */\n' + '\n'.join(rules(NAME[l]) for l in 'suaw') + '\n')
for k in ('petals', 'leaves'):
    a = np.load(f'r/{k}_rgba.npy'); h, w = a.shape[:2]; c = bleed(a[..., :3], a[..., 3], 1.); im = cv2.resize(np.concatenate([c, a[..., 3:]], -1), (512, 128), interpolation=cv2.INTER_AREA); Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{OUT}/{k}.webp', quality=86, method=6, alpha_quality=95)
