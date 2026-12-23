#!/usr/bin/env python3
"""Print the README's parts table (slot by theme file) and the part count, read from src/parts/*.ts.

  python3 scripts/dev/parts-table.py        (run from the repository root)
"""
import glob
import os
import re

SLOTS = ['hair', 'beard', 'hat', 'glasses', 'ears', 'mask', 'top', 'bottom', 'boots', 'gloves', 'cape', 'neck', 'shoulders', 'back', 'belt', 'hip', 'harness', 'arms', 'legs', 'wear', 'falseleg', 'falsehand', 'aid', 'marks']
cols = {'core': {}, 'prehistoric': {}, 'ancient': {}, 'historic': {}, 'modern': {}, 'scifi': {}, 'everyday': {}}
for f in sorted(glob.glob('src/parts/*.ts')):
    name = os.path.basename(f)[:-3]
    col = name if name in cols else 'everyday' if name in ('casual', 'service', 'sport', 'wayfarer', 'callings', 'fixtures') else 'modern' if name in ('century', 'pageant', 'heyday') else 'prehistoric' if name == 'hunters' else 'ancient' if name in ('ironage', 'nile', 'firstcities', 'antiquity') else 'historic' if name in ('medieval', 'nations', 'norse', 'caravan', 'americas', 'steppe', 'southasia', 'africa', 'southseas', 'estates', 'homelands', 'salon') else 'scifi' if name in ('future', 'beyond') else 'historic' if name == 'otherfolk' else 'core'
    for m in re.finditer(r"registerPart\(\{\n  id: '([^']+)',\n  slot: '([^']+)',", open(f, encoding='utf-8').read()):
        cols[col].setdefault(m.group(2), []).append(m.group(1))
    # (hairstyles are registered through a helper)
    for m in re.finditer(r"^hairPart\(\s*'(\w+)'", open(f, encoding='utf-8').read(), re.M):
        cols['core'].setdefault('hair', []).append(m.group(1))
    # (and what is a part of another file in striped or printed cloth)
    for m in re.finditer(r"^in(?:Stripes|Camo)\('(\w+)', '\w+', '[^']*', '(\w+)'", open(f, encoding='utf-8').read(), re.M):
        cols[col].setdefault(m.group(1), []).append(m.group(2))
print('  | Slot | Core | Stone age | Ancient world | Historic & fantasy | Present day | Sci-fi | Everyday |')
print('  |---|---|---|---|---|---|---|---|')
total = 0
for sl in SLOTS:
    row = [', '.join(cols[c].get(sl, [])) or '–' for c in cols]
    total += sum(len(cols[c].get(sl, [])) for c in cols)
    print(f"  | `{sl}` | " + ' | '.join(row) + ' |')
print(f"{total} parts")
