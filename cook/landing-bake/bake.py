"""Bake the 60 fps hero video: 30 fps source -> motion-compensated midpoints -> deband -> grade -> x264.
usage: python bake.py <src.mp4> <out> [--start N --limit N --crf 17 --dither 1.0 --raw ...]"""
import sys, subprocess, time, argparse
import cv2, numpy as np
from vid import frames, FF
import interp, grade

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("out")
ap.add_argument("--start", type=int, default=0)       # first 30 fps source frame
ap.add_argument("--limit", type=int, default=0)       # number of source frames (0 = through 8.5 s)
ap.add_argument("--w", type=int, default=1600); ap.add_argument("--h", type=int, default=1000)
ap.add_argument("--crf", type=float, default=17)
ap.add_argument("--sharp", type=float, default=0.25)
ap.add_argument("--floor", type=float, default=0.5)
ap.add_argument("--vig", type=float, default=0.12)
ap.add_argument("--sat", type=float, default=0.88)
ap.add_argument("--dither", type=float, default=1.0)
ap.add_argument("--no-deband", action="store_true")
ap.add_argument("--raw", action="store_true")         # lossless ffv1 intermediate (encoder tests)
ap.add_argument("--x264", default="aq-mode=3:aq-strength=1.0:deblock=-1,-1:ref=4:bframes=2")
ap.add_argument("--tune", default="")
a = ap.parse_args()

SW, SH = 1152, 720
END = 256                                              # source frames 0..255 = 0..8.5 s
last = END if not a.limit else min(END, a.start + a.limit)
conv = "scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p"
enc = [FF, "-y", "-hide_banner", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24",
       "-s", f"{a.w}x{a.h}", "-framerate", "60", "-i", "-", "-vf", conv]
if a.raw:
    enc += ["-c:v", "ffv1", "-level", "3", "-g", "1"]
else:
    enc += ["-c:v", "libx264", "-preset", "slower", "-crf", str(a.crf), "-profile:v", "high", "-level", "4.2"]
    if a.tune: enc += ["-tune", a.tune]
    enc += ["-x264-params", a.x264, "-g", "120", "-movflags", "+faststart"]
enc += ["-r", "60", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv", "-an", a.out]
p = subprocess.Popen(enc, stdin=subprocess.PIPE)

def finish(img, sec):
    up = cv2.resize(img.astype(np.float32), (a.w, a.h), interpolation=cv2.INTER_LANCZOS4)
    if not a.no_deband:
        up = grade.deband(up)
    if a.sharp > 0:
        blur = cv2.GaussianBlur(up, (0, 0), 1.1)
        up = cv2.addWeighted(up, 1 + a.sharp, blur, -a.sharp, 0)
    up = grade.blackout(up, sec)
    return grade.grade(up, sec, sat=a.sat, floor=a.floor, vig=a.vig, dither=a.dither)

t0 = time.time(); prev = None; written = 0
for k, f in enumerate(frames(a.src, SW, SH)):
    if k >= last: break
    if k < a.start:
        continue
    if prev is not None:
        mid = interp.midpoint(prev, f, cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
        p.stdin.write(finish(mid, (k - 0.5) / 30.0).tobytes()); written += 1
    p.stdin.write(finish(f, k / 30.0).tobytes()); written += 1
    prev = f
    if k % 40 == 0: print("frame", k, "written", written, "%.0fs" % (time.time() - t0), flush=True)
p.stdin.close(); p.wait()
print("done", written, "frames in %.0fs" % (time.time() - t0))
