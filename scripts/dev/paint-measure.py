"""How two pictures of flat triangles compare, by numbers (docs/looks/faceted/REPORT.md, "Numbers against the paintings").

  python3 scripts/dev/paint-measure.py sheet.jpg [x0,y0,x1,y1 [x0,y0,x1,y1]]    both halves of a sheet: a box of each (shares of a half; the same for both, or all)
  python3 scripts/dev/paint-measure.py --one picture.png [box]     one picture

grain: the spread of lightness inside 5x5 pixels after a 9x9 blur is taken away, median over the box.
step:  how far in lightness (of 255) places lie from each other that are a triangle's width apart, inside a hand's breadth
       of each other's large light and shade: median, after a 5x5 median has taken the grain out.
Pictures are brought to a figure's sheet height of 900 pixels first, where a triangle of 6 cm is some 28 pixels wide.
"""
import sys
import numpy as np
from PIL import Image, ImageFilter

HIGH, WIDE = 900, 28


def light(im):
    a = np.asarray(im.convert("RGB"), dtype=np.float32)
    return a @ np.array([0.299, 0.587, 0.114], dtype=np.float32)


def blur(a, n):
    """The mean over n by n pixels, by sums."""
    k = n // 2
    s = np.cumsum(np.cumsum(np.pad(a, ((k + 1, k), (k + 1, k)), mode="edge"), 0), 1, dtype=np.float64)
    return ((s[n:, n:] - s[:-n, n:] - s[n:, :-n] + s[:-n, :-n]) / (n * n)).astype(np.float32)


def measure(im, box):
    im = im.resize((round(im.width * HIGH / im.height), HIGH), Image.LANCZOS) if im.height != HIGH else im
    x0, y0, x1, y1 = [round(v * s) for v, s in zip(box, (im.width, im.height) * 2)]
    cut = lambda a: a[y0:y1, x0:x1]
    a = light(im)
    high = a - blur(a, 9)
    grain = np.sqrt(np.maximum(0, blur(high * high, 5) - blur(high, 5) ** 2))
    flat = light(im.convert("RGB").filter(ImageFilter.MedianFilter(5)))
    form = blur(flat, 2 * WIDE + 1)
    own = flat - form
    steps = [np.abs(cut(np.roll(own, (dy, dx), (0, 1)) - own)) for dy, dx in ((0, WIDE), (WIDE, 0), (20, 20), (20, -20))]
    return dict(light=float(np.median(cut(a))), grain=float(np.median(cut(grain))), step=float(np.median(np.stack(steps))))


if __name__ == "__main__":
    args = sys.argv[1:]
    one = args[0] == "--one"
    args = args[one:]
    im, boxes = Image.open(args[0]).convert("RGB"), [[float(v) for v in a.split(",")] for a in args[1:]] or [[0, 0, 1, 1]]
    halves = [("picture", im)] if one else [("painting", im.crop((0, 0, (im.width - 8) // 2, im.height))), ("library", im.crop(((im.width + 8) // 2, 0, im.width, im.height)))]
    for (name, half), box in zip(halves, boxes * 2 if len(boxes) == 1 else boxes):
        print(name, " ".join(f"{k} {v:.1f}" for k, v in measure(half, box).items()))
