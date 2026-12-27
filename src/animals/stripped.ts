import { Vector3 } from 'three';
import type { Sink } from '../core/builder';
import { HAIR, type Kit } from './kit';
import { cells, cloud, edge, noise, RGB, rgb, Spot, strokes } from './paint';
import type { SpeciesDef, Traits } from './types';

/**
 * An animal whose hide has been taken, or whose feathers have (`AnimalConfig.stripped`): the same animal on the same
 * bones, for a game in which somebody has worked on it. Four legs, bats and snakes are skinned: flesh from behind the
 * head to the wrists and the hocks, and the head, the feet and the tail as they were. Birds are plucked: bare skin, and
 * the feathers of the head left. Nothing is taken from what swims, crawls or has arms, nor from a snail.
 */
export const strippedAs = (d: SpeciesDef): 'skinned' | 'plucked' | null => (d.plan === 'bird' ? 'plucked' : (d.plan === 'quadruped' || d.plan === 'bat' || d.plan === 'serpent') && d.id !== 'snail' ? 'skinned' : null);

/** What it is made as then: the species' own word (`SpeciesDef.under`) over what was chosen. */
export function underneath(d: SpeciesDef, t: Traits): Traits {
  return { ...t, body: { ...t.body, ...d.under?.body }, options: { ...t.options, ...d.under?.options } };
}

/** The colours, and what they are where a configuration says none: `flesh`, `fat` and `sinew` of one that was skinned, `plucked` of a bird. */
export const STRIPPED: Record<string, string> = { flesh: '#a4443a', fat: '#ead2b4', sinew: '#d9b3a8', plucked: '#edbf9f' };

/** The forms of a body (`Spot.part`) the hide comes off; a leg down to the wrist or the hock. */
const LIMBS = new Set('foreleg hindleg arm leg thigh shin'.split(' ')), BODY = new Set('trunk neck hump blade shoulder haunch breast dewlap mane udder teat pad'.split(' '));
/** Feathers that lie on the body of a griffin and go with its hide; of a plucked bird only the arm itself stays, under whatever name. */
const PLUMES = new Set('body hackle fluff saddle collar ruff ruffle bustle breast'.split(' ')), WING = new Set(['wing', 'arm']);

/** How far the hide is off at a place on a form, 0 to 1. */
function off(k: Kit, how: 'skinned' | 'plucked', part: string, x: number, y: number, z: number): number {
  if (BODY.has(part)) return 1;
  if (how === 'plucked') return part === 'thigh' || part === 'flipper' ? 1 : 0;
  if (!LIMBS.has(part)) return 0;
  // (over the wrist or the hock, whichever leg it is: the one that is nearer in z)
  const fore = k.skel.legs.find((l) => l.kind === 'fore'), hind = k.skel.legs.find((l) => l.kind === 'hind');
  if (!fore || !hind) return 1;
  const end = (l: typeof fore, n: number) => k.j(l.bones[l.bones.length - n]), leg = Math.abs(z - end(fore, 1)[2]) < Math.abs(z - end(hind, 1)[2]) ? fore : hind, low = end(leg, 1), up = end(leg, 2);
  return edge(y + (noise(x, y, z, 0.05, 41) - 0.5) * 0.05, low[1] + 0.22 * (up[1] - low[1]), 0.012);
}

/** Takes away what grew on it, once the species has drawn it: hair and feathers where the hide is off. */
export function strip(k: Kit, how: 'skinned' | 'plucked'): void {
  const goes = (s: Sink, t: Kit['tags'][number]): boolean => {
    const on = t.on;
    if (on === 'lid' || on.startsWith('ear')) return false;
    const at = t.at ?? new Vector3().fromArray(s.pos, t.from * 3), part = k.flesh.weigh(at.x, at.y, at.z).form?.part ?? '';
    if (on[0] === '~' || on[0] === '=') {
      const kind = on[0] === '=' ? 'body' : on.slice(1, on.indexOf('~', 1));
      if (WING.has(kind)) return false;
      if (how === 'plucked') return part !== 'head' || !(PLUMES.has(kind) || kind === 'head' || kind === 'crest');
      return PLUMES.has(kind) && off(k, how, part, at.x, at.y, at.z) > 0.5;
    }
    return HAIR.has(on) && off(k, how, part, at.x, at.y, at.z) > 0.5;
  };
  for (const name of new Set(k.tags.map((t) => t.sink))) {
    const s = k.mesh.sinks.get(name);
    if (!s) continue;
    const gone = new Uint8Array(s.count);
    for (const t of k.tags) if (t.sink === name && goes(s, t)) gone.fill(1, t.from, t.to);
    // (a grid goes as a whole: with its first corner)
    for (let g = 0; g < s.grids.length; g += 3) gone.fill(gone[s.grids[g]], s.grids[g], s.grids[g] + s.grids[g + 1] * s.grids[g + 2]);
    if (gone.includes(1)) k.tags = [...k.tags.filter((t) => t.sink !== name), ...without(s, gone, k.tags.filter((t) => t.sink === name))];
  }
}

/** A sink without some of its corners, and its tags where they are now. */
function without(s: Sink, gone: Uint8Array, tags: Kit['tags']): Kit['tags'] {
  const n = s.count, to = new Int32Array(n + 1);
  let left = 0;
  for (let i = 0; i < n; i++) (to[i] = left), (left += 1 - gone[i]);
  to[n] = left;
  const keep = (a: number[], w: number) => a.filter((_, i) => !gone[Math.floor(i / w)]);
  s.idx = s.idx.flatMap((_, i) => (i % 3 || gone[s.idx[i]] || gone[s.idx[i + 1]] || gone[s.idx[i + 2]] ? [] : [to[s.idx[i]], to[s.idx[i + 1]], to[s.idx[i + 2]]]));
  // the grids that stay, and what is said of them by their number
  const grid: number[] = [], number: number[] = [];
  for (let g = 0; g < s.grids.length; g += 3) if (gone[s.grids[g]]) number.push(-1); else number.push(grid.length / 3), grid.push(to[s.grids[g]], s.grids[g + 1], s.grids[g + 2]);
  const of = (a: number[], w: number) => { const out: number[] = []; for (let i = 0; i < a.length; i += w) if (number[a[i]] >= 0) out.push(number[a[i]], ...a.slice(i + 1, i + w)); return out; };
  s.grids = grid, s.frame = of(s.frame, 3), s.pockets = of(s.pockets, 4);
  s.pos = keep(s.pos, 3), s.nor = keep(s.nor, 3), s.uv = keep(s.uv, 2), s.si = keep(s.si, 4), s.sw = keep(s.sw, 4);
  return tags.filter((t) => to[t.to] > to[t.from]).map((t) => ({ ...t, from: to[t.from], to: to[t.to] }));
}

/** How far the hide or the feathers are off where the paint is asked, 0 to 1. */
export const bareAt = (p: Spot, k: Kit, how: 'skinned' | 'plucked'): number => (p.on === '' ? off(k, how, p.part, p.x, p.y, p.z) : how === 'plucked' && p.on[0] === '~' && WING.has(p.on.slice(1, p.on.indexOf('~', 1))) ? 1 : 0);

/** The paint of what lies bare, `w` of it over the coat. */
export function barePaint(p: Spot, how: 'skinned' | 'plucked', w: number, c: Record<string, RGB>): void {
  const of = (n: string) => c[n] ?? rgb(STRIPPED[n]);
  if (how === 'plucked') {
    // bare skin with the pits the quills left, in rows, and flushed where it is thin
    const d = cells(p.x, p.y, p.z, 0.02, 5, 0.35).d, skin: RGB = [...of('plucked')];
    p.mix(skin, w).tone(1 - 0.1 * w * cloud(p.x, p.y, p.z, 0.12, 3)).mix([0.72, 0.36, 0.3], w * 0.22 * p.under(-10, 60));
    p.tone(1 - 0.28 * w * (1 - edge(d, 0.24, 0.12)));
    return;
  }
  // flesh in long muscles, with their sheaths between them; fat over the back and under the belly; the edge of the hide is pale
  const long = Math.max(0, strokes(p, 0.16, 0.02, 0.6, 21) || 0), sheath = 1 - edge(Math.abs(noise(p.x, p.y, p.z, 0.13, 33) - 0.5), 0.016, 0.02), thick = edge(cloud(p.x, p.y, p.z, 0.16, 17) + 0.2 * Math.abs(Math.sin((p.round * Math.PI) / 180)), 0.66, 0.05);
  p.mix(of('flesh'), w).tone(1 - w * (0.24 * long)).mix(of('sinew'), w * 0.4 * sheath).mix(of('fat'), w * 0.85 * thick).mix(of('fat'), 4 * w * (1 - w) * 0.8);
}
