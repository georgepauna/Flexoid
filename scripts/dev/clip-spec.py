#!/usr/bin/env python3
"""Write a contact-sheet spec for scripts/shot.cjs: one clip through time, a row for each of six bodies
(a child, an elder, a slight and a heavy build, a bust, a hero in a cape).

  python3 scripts/dev/clip-spec.py out.json <Clip> <t[,t...]> [options]

  --parts '{"hip":"scabbard"}'   what is worn besides a tee, jeans and boots
  --yaw 35                       camera angle in degrees                (default: 30)
  --take R:hipL                  a kept thing put in a hand first, as a put-away needs
  --kept pocketR:phone           a test prop (demo/props.ts) put on a carry point first, for the clip to take
  --has R:phone                  a test prop put in a hand first, for the clip to put away
  --over Walk:0.4                lay the clip over this gait at this time, as a gesture
  --left                         left-handed
  --dist 1.9  --y 0.56           camera distance and height, both in character heights
  --w 300  --h 380               cell size

Example: the hip sword out and back, then the draw over a run:
  python3 scripts/dev/clip-spec.py /tmp/draw.json DrawSword 0.2,0.36,0.4,0.6,0.9,1.4 --parts '{"hip":"scabbard"}' --yaw 35
  python3 scripts/dev/clip-spec.py /tmp/away.json SheatheSword 0.5,0.9,1.2,1.46,1.6,1.9 --parts '{"hip":"scabbard"}' --yaw 35 --take R:hipL
  python3 scripts/dev/clip-spec.py /tmp/over.json DrawSword 0.36,0.4,0.6,0.9 --parts '{"hip":"scabbard"}' --over Run:0.2 --take R:hipL
  node scripts/shot.cjs /tmp/draw.json /tmp/draw.png
"""
import json
import sys

a = sys.argv[1:]
if len(a) < 3:
    sys.exit(__doc__)
out, clip, times = a[0], a[1], [float(t) for t in a[2].split(',')]


def opt(k, d):
    return a[a.index(k) + 1] if k in a else d


BODIES = [
    ('child', {'age': 'child'}, {}),
    ('elder', {'age': 'elder'}, {}),
    ('slight', {'build': 'slight'}, {}),
    ('heavy', {'build': 'heavy'}, {}),
    ('bust', {'frame': 'feminine', 'build': 'heavy'}, {}),
    ('hero', {'build': 'heroic'}, {'cape': 'classic'}),
]
parts = {'hair': 'short', 'top': 'tee', 'bottom': 'jeans', 'boots': 'combat', **json.loads(opt('--parts', '{}'))}
view = {'yaw': float(opt('--yaw', '30')), 'pitch': 8, 'dist': float(opt('--dist', '1.9')), 'y': float(opt('--y', '0.56'))}
extra = {}
if '--take' in a:
    hand, point = opt('--take', '').split(':')
    extra['take'] = {hand: point}
if '--kept' in a:
    point, prop = opt('--kept', '').split(':')
    extra['kept'] = {point: prop}
if '--has' in a:
    hand, prop = opt('--has', '').split(':')
    extra['has'] = {hand: prop}
over = opt('--over', '').split(':') if '--over' in a else None
cells = []
for label, who, more in BODIES:
    config = {**who, 'parts': {**parts, **more}, **({'leftHanded': True} if '--left' in a else {})}
    for t in times:
        cell = {'config': config, 'anim': clip, 'time': t, 'label': f'{label} {t:.2f}', **view, **extra}
        if over:
            cell.update({'anim': over[0], 'time': float(over[1]), 'over': clip, 'overTime': t})
        cells.append(cell)
json.dump({'cols': len(times), 'w': int(opt('--w', '300')), 'h': int(opt('--h', '380')), 'cells': cells}, open(out, 'w'))
print(f'{len(cells)} cells -> {out}')
