#!/usr/bin/env python3
"""Write a contact-sheet spec for scripts/shot.cjs: one slot, several parts, several wear levels and angles.

  python3 scripts/dev/sheet-spec.py out.json <slot> <id[,id...]> [options]

  --conds pristine,ragged,torn   wear levels, one cell each           (default: pristine,ragged,torn)
  --yaw 25,200                   camera angles in degrees, one cell each (default: 25)
  --base '{"hair":"short",...}'  what else is worn                     (default: tee, jeans, combat boots)
  --bodyj '{"bust":0.5}'         body sliders
  --dist 2.0  --y 0.5            camera distance and height, both in character heights
  --anim Idle                    clip name
  --cols N  --w 400  --h 640     sheet layout

Example: every sci-fi top, ragged and torn, front and back:
  python3 scripts/dev/sheet-spec.py /tmp/tops.json top spacesuit,bodysuit,exo --conds ragged,torn --yaw 25,200
  node scripts/shot.cjs /tmp/tops.json /tmp/tops.png
"""
import json
import sys

a = sys.argv[1:]
if len(a) < 3:
    sys.exit(__doc__)
out, slot, ids = a[0], a[1], a[2].split(',')


def opt(k, d):
    return a[a.index(k) + 1] if k in a else d


conds = opt('--conds', 'pristine,ragged,torn').split(',')
yaws = [float(x) for x in opt('--yaw', '25').split(',')]
dist = float(opt('--dist', '2.0'))
y = float(opt('--y', '0.5'))
anim = opt('--anim', 'Idle')
base = json.loads(opt('--base', '{"hair":"short","top":"tee","bottom":"jeans","boots":"combat"}'))
body = json.loads(opt('--bodyj', '{}'))
cells = []
for i in ids:
    for cnd in conds:
        for yw in yaws:
            parts = dict(base)
            parts[slot] = i
            cells.append({"config": {"parts": parts, "body": body, "condition": cnd}, "anim": anim, "time": 0.5, "yaw": yw, "pitch": 0, "dist": dist, "y": y, "label": f"{slot}/{i} {cnd}"})
cols = int(opt('--cols', str(len(conds) * len(yaws) * 2)))
json.dump({"cols": cols, "w": int(opt('--w', '400')), "h": int(opt('--h', '640')), "cells": cells}, open(out, 'w'))
print(f"{len(cells)} cells -> {out}")
