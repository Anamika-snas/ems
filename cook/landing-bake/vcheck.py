"""Quick quality probe of a baked video. usage: python vcheck.py <video> [hero.webp]"""
import sys, os, subprocess, numpy as np, cv2
from PIL import Image
from vid import FF
path = sys.argv[1]
print("size KB", os.path.getsize(path) // 1024)
def grab(t):
    r = subprocess.run([FF, "-v", "error", "-ss", f"{t:.3f}", "-i", path, "-frames:v", "1", "-f", "image2pipe", "-vcodec", "png", "-"], capture_output=True)
    return cv2.imdecode(np.frombuffer(r.stdout, np.uint8), cv2.IMREAD_COLOR)
strips = []
for t in (1.0, 4.0, 6.5, 8.4):
    f = grab(t)
    h, w = f.shape[:2]
    p = f[int(h*.10):int(h*.30), int(w*.80):int(w*.96)].astype(np.float32)
    hp = p - cv2.GaussianBlur(p, (0, 0), 6)
    print(f"t={t}  {w}x{h}  bg mean {p.mean((0,1)).round(1)} hp-std {hp.std():.2f}")
    strips.append(np.clip(f[int(h*.05):int(h*.40), int(w*.55):int(w*.98)].astype(np.float32) * 8, 0, 255).astype(np.uint8))
cv2.imwrite(os.path.splitext(path)[0] + "_band.png", np.vstack(strips[:3]))
if len(sys.argv) > 2:
    last = grab(8.49)
    hero = cv2.cvtColor(np.array(Image.open(sys.argv[2]).convert("RGB")), cv2.COLOR_RGB2BGR)
    hero = cv2.resize(hero, (last.shape[1], last.shape[0]), interpolation=cv2.INTER_AREA)
    mse = ((last.astype(np.float32) - hero.astype(np.float32)) ** 2).mean()
    print("last frame vs hero still: PSNR %.2f dB" % (10 * np.log10(255 ** 2 / mse)))
    d = np.clip(np.abs(last.astype(np.int16) - hero.astype(np.int16)) * 8, 0, 255).astype(np.uint8)
    cv2.imwrite(os.path.splitext(path)[0] + "_diff.png", d)
