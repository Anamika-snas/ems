"""Frame IO helpers around the local ffmpeg binary."""
import subprocess, numpy as np, os
SP = os.path.dirname(os.path.abspath(__file__))
FF = os.environ.get("FFMPEG") or os.path.join(SP, "pylib", "imageio_ffmpeg", "binaries", "ffmpeg-win-x86_64-v9.0.2.exe")

def frames(path, w, h, vf=None, limit=None):
    cmd = [FF, "-hide_banner", "-loglevel", "error", "-i", path]
    if vf:
        cmd += ["-vf", vf]
    cmd += ["-f", "rawvideo", "-pix_fmt", "bgr24", "-"]
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    n = w * h * 3
    i = 0
    try:
        while True:
            buf = p.stdout.read(n)
            if len(buf) < n:
                break
            yield np.frombuffer(buf, np.uint8).reshape(h, w, 3).copy()
            i += 1
            if limit and i >= limit:
                break
    finally:
        p.kill()
        p.wait()
