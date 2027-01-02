"""look.py <shape> <width> <cols> <scene>... : the graded paintings on one sheet, out/v.jpg"""
import sys, os; sys.path.insert(0, "../v2"); shape, width, cols, *names = sys.argv[1:]; sys.argv = ["tools/finish.py", "final", "lake/m", "web"]
__file__ = "tools/finish.py"; exec(open("tools/finish.py", encoding="utf8").read().split("os.makedirs(OUT")[0])
from lib import sheet
sheet([Image.fromarray((grade(fit(load(f"final/{n}-{shape}.png"), WIDE if shape == "wide" else TALL), n, shape) * 255).astype(np.uint8)) for n in names], int(cols), int(width), "out/v.jpg", names)
