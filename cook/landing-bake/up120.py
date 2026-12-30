"""Re-bake the finished 60 fps hero video as 1080p, at 120 fps (default) or 60 fps (--fps 60).
Reads the shipped phone-intro.mp4 (1440x900, 60 fps, already cleaned, painted and graded), makes one
motion-compensated midpoint between every pair of frames (DIS flow) and scales to 1728x1080 (1080 lines,
same 16:10 shape, so phone-track.json and the page overlay line up unchanged).
usage: FFMPEG=<ffmpeg.exe> python up120.py <in.mp4> <out.mp4> [--crf 17] [--fps 60|120]"""
import sys, subprocess, time, argparse
import cv2, numpy as np
from vid import frames, FF
import interp

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("out")
ap.add_argument("--w", type=int, default=1728); ap.add_argument("--h", type=int, default=1080)
ap.add_argument("--crf", type=float, default=17)
ap.add_argument("--sharp", type=float, default=0.18)
ap.add_argument("--limit", type=int, default=0)
ap.add_argument("--fps", type=int, default=120, choices=(60, 120))  # 60: same frames, no midpoints
a = ap.parse_args()

DEC = "scale=in_range=tv:out_range=pc:in_color_matrix=bt709"
conv = "scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p"
enc = [FF, "-y", "-hide_banner", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24",
       "-s", f"{a.w}x{a.h}", "-framerate", str(a.fps), "-i", "-", "-vf", conv,
       "-c:v", "libx264", "-preset", "slower", "-crf", str(a.crf), "-profile:v", "high", "-level", "5.1" if a.fps == 120 else "4.2",
       "-x264-params", "aq-mode=3:aq-strength=1.0:deblock=-1,-1:ref=4:bframes=2", "-g", str(2 * a.fps),
       "-movflags", "+faststart", "-r", str(a.fps), "-color_primaries", "bt709", "-color_trc", "bt709",
       "-colorspace", "bt709", "-color_range", "tv", "-an", a.out]
p = subprocess.Popen(enc, stdin=subprocess.PIPE)

# bgr24 -> yuv420 (tv range) -> bgr24 loses one level on average in the ffmpeg scaler, so the stored
# picture came out ~0.85 darker than the shipped one. Adding one level back measured +/-0.1 on every
# brightness band (see the README), so the new video matches the old one.
BIAS = 1.0

def finish(img):
    up = cv2.resize(img.astype(np.float32), (a.w, a.h), interpolation=cv2.INTER_LANCZOS4)
    if a.sharp > 0:
        blur = cv2.GaussianBlur(up, (0, 0), 1.0)
        up = cv2.addWeighted(up, 1 + a.sharp, blur, -a.sharp, 0)
    return np.clip(up + BIAS + 0.5, 0, 255).astype(np.uint8)

t0 = time.time(); prev = None; n = 0
for k, f in enumerate(frames(a.src, 1440, 900, vf=DEC)):
    if a.limit and k >= a.limit: break
    if prev is not None and a.fps == 120:
        p.stdin.write(finish(interp.midpoint(prev, f)).tobytes()); n += 1
    p.stdin.write(finish(f).tobytes()); n += 1
    prev = f
    if k % 60 == 0: print("src", k, "out", n, "%.0fs" % (time.time() - t0), flush=True)
p.stdin.close(); p.wait()
print("done", n, "frames in %.0fs" % (time.time() - t0))
