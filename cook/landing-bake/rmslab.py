"""Run the pedestal removal over every source frame (0..8.5 s) into a lossless intermediate.
usage: python rmslab.py <export.mp4> clean.mkv [frames=256]"""
import os, sys, time, subprocess, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cv2
from vid import frames, FF
import slab

src, out = sys.argv[1], sys.argv[2]
END = int(sys.argv[3]) if len(sys.argv) > 3 else 256
enc = [FF, "-y", "-hide_banner", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", "1152x720",
       "-framerate", "30", "-i", "-", "-c:v", "ffv1", "-level", "3", "-g", "1", out]
p = subprocess.Popen(enc, stdin=subprocess.PIPE)
stats = []
t0 = time.time()
for k, f in enumerate(frames(src, 1152, 720)):
    if k >= END:
        break
    dbg = {}
    o = slab.remove(f, k / 30.0, dbg)
    p.stdin.write(o.tobytes())
    stats.append(int(dbg["S"].sum()) if "S" in dbg else 0)
    if k % 32 == 0:
        print("frame", k, "slab px", stats[-1], "%.0fs" % (time.time() - t0), flush=True)
p.stdin.close(); p.wait()
json.dump(stats, open(out + ".json", "w"))
print("done", len(stats), "frames %.0fs" % (time.time() - t0))
