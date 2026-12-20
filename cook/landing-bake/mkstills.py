"""Graded WebP stills. usage: python mkstills.py <src.png> <sec> <out.webp> [quality] [--rm]
--rm paints the stone pedestal out first (use it when the video went through rmslab.py)."""
import os, sys, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image
import grade, slab

args = [a for a in sys.argv[1:] if a != "--rm"]
src, sec, out = args[0], float(args[1]), args[2]
q = int(args[3]) if len(args) > 3 else 90
im = cv2.imread(src)
h, w = im.shape[:2]
if "--rm" in sys.argv:
    im = slab.remove_hires(im, sec)
im = grade.blackout(im, sec)
im = grade.grade(im, sec, sat=0.88, floor=0.5, vig=0.12)
Image.fromarray(cv2.cvtColor(im, cv2.COLOR_BGR2RGB)).save(out, "WEBP", quality=q, method=6)
import os
print(out, w, h, os.path.getsize(out) // 1024, "KB")
