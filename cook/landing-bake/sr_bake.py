"""Real-ESRGAN pass: 1440x900 / 60 fps hero video -> clean 1728x1080 PNG frames (real edge detail, no softness).
usage: FFMPEG=<ffmpeg.exe> python sr_bake.py <in.mp4> <esrgan_dir> <work_dir> [--gpu 1] [--batch 64]
Writes <work_dir>/out/f%04d.png. Resumable (skips frames already in out/). Needs realesrgan-ncnn-vulkan
(+ models/) in <esrgan_dir>. About 8 s per frame on a laptop GPU."""
import os, sys, glob, shutil, subprocess, argparse, time
import cv2, numpy as np
from vid import FF
import grade

ap = argparse.ArgumentParser()
ap.add_argument("src"); ap.add_argument("esr"); ap.add_argument("work")
ap.add_argument("--gpu", default="1"); ap.add_argument("--batch", type=int, default=64)
ap.add_argument("--w", type=int, default=1728); ap.add_argument("--h", type=int, default=1080)
ap.add_argument("--model", default="realesrgan-x4plus")
a = ap.parse_args()

inp, big, out = (os.path.join(a.work, d) for d in ("in", "big", "out"))
for d in (inp, big, out): os.makedirs(d, exist_ok=True)
if not glob.glob(inp + "/*.png"):
    subprocess.check_call([FF, "-y", "-hide_banner", "-loglevel", "error", "-i", a.src, "-vf",
        "scale=in_range=tv:out_range=pc:in_color_matrix=bt709,format=rgb24", "-fps_mode", "passthrough", inp + "/f%04d.png"])
names = sorted(os.path.basename(p) for p in glob.glob(inp + "/*.png"))
todo = [n for n in names if not os.path.exists(os.path.join(out, n))]
print(len(names), "frames,", len(todo), "to do", flush=True)
noise = grade._dither(a.w, a.h, 1.0)
t0 = time.time()
for i in range(0, len(todo), a.batch):
    chunk = todo[i:i + a.batch]
    stage = os.path.join(a.work, "stage"); shutil.rmtree(stage, ignore_errors=True); os.makedirs(stage)
    for n in chunk: shutil.copy(os.path.join(inp, n), stage)
    shutil.rmtree(big, ignore_errors=True); os.makedirs(big)
    subprocess.check_call([os.path.join(a.esr, "realesrgan-ncnn-vulkan.exe"), "-i", stage, "-o", big, "-n", a.model,
                           "-s", "4", "-g", a.gpu, "-f", "png"], cwd=a.esr, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for n in chunk:
        im = cv2.imread(os.path.join(big, n))
        im = cv2.resize(im, (a.w, a.h), interpolation=cv2.INTER_AREA).astype(np.float32)
        im = np.clip(np.rint(im + noise), 0, 255).astype(np.uint8)   # same dither as grade.py: dark gradients must not band
        cv2.imwrite(os.path.join(out, n), im)
    print("done", i + len(chunk), "of", len(todo), "%.0fs" % (time.time() - t0), flush=True)
