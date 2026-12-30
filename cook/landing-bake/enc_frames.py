"""Encode a PNG frame folder to the landing mp4 (x264, bt709 tv). usage: python enc_frames.py <dir> <out.mp4> <fps> [crf]
Adds the same +1 level as up120.py (the bgr->yuv round trip loses one)."""
import sys, glob, subprocess, cv2, numpy as np
from vid import FF
d, out, fps = sys.argv[1], sys.argv[2], int(sys.argv[3]); crf = sys.argv[4] if len(sys.argv) > 4 else "16"
files = sorted(glob.glob(d + "/*.png")); h, w = cv2.imread(files[0]).shape[:2]
conv = "scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p"
p = subprocess.Popen([FF, "-y", "-hide_banner", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{w}x{h}",
  "-framerate", str(fps), "-i", "-", "-vf", conv, "-c:v", "libx264", "-preset", "slower", "-crf", crf, "-profile:v", "high",
  "-level", "5.1" if fps > 60 else "4.2", "-x264-params", "aq-mode=3:aq-strength=1.0:deblock=-1,-1:ref=4:bframes=2",
  "-g", str(2 * fps), "-movflags", "+faststart", "-r", str(fps), "-color_primaries", "bt709", "-color_trc", "bt709",
  "-colorspace", "bt709", "-color_range", "tv", "-an", out], stdin=subprocess.PIPE)
for f in files:
    p.stdin.write(np.clip(cv2.imread(f).astype(np.int16) + 1, 0, 255).astype(np.uint8).tobytes())
p.stdin.close(); p.wait(); print("done", len(files))
