import { Vector3 } from 'three';
import { BONE_INDEX, BONE_NAMES } from '../core/bones';
import type { MeshBuilder } from '../core/builder';
import { smoothstep } from '../core/math';
import { makeRing, Tube } from '../core/tube';
import type { Ctx } from './types';

/** A hem hangs and swings on bones of its own; what is tucked in goes with the limb. */
const HELD = new Map([[BONE_INDEX.LeftHem, BONE_INDEX.LeftLowerLeg], [BONE_INDEX.RightHem, BONE_INDEX.RightLowerLeg], [BONE_INDEX.LeftSkirt, BONE_INDEX.LeftUpperLeg], [BONE_INDEX.RightSkirt, BONE_INDEX.RightUpperLeg]]);
const RIGHT = BONE_NAMES.map((n) => (n.startsWith('Right') ? -1 : n.startsWith('Left') ? 1 : 0));

const _p = new Vector3(), _q = new Vector3(), _n = new Vector3(), _r = makeRing();

/**
 * Press what is drawn round a tube down to within `cap` of the body, as far as `share` says at each length along it: what
 * lay further out than another stays so, and what is over `most` out is something else and is left alone. The left limb's
 * tube stands for both.
 */
function press(b: MeshBuilder, tube: Tube, cap: number, most: number, share: (s: number) => number): void {
  const o = tube.ring(0, makeRing()).c.clone(), both = Math.abs(o.x) > 0.02;
  for (const k of b.sinks.values()) for (let i = 0; i < k.pos.length; i += 3) {
    _p.fromArray(k.pos, i);
    // (which leg it is on goes by what moves it: a wide leg reaches over the middle)
    let on = 0;
    if (both) for (let j = (i / 3) * 4, e = j + 4; j < e; j++) on += RIGHT[k.si[j]] * k.sw[j];
    const sgn = both && (on || _p.x) < 0 ? -1 : 1;
    _p.x *= sgn;
    const s = tube.s0 + _q.copy(_p).sub(o).dot(tube.axis), w = s > tube.s0 && s < tube.s1 ? share(s) : 0;
    if (w <= 0) continue;
    const off = outOf(tube, _p, s);
    if (off <= 0.35 * cap || off > most) continue;
    // (a curve that never gets to `cap`: a crease drawn on the cloth stays drawn on it)
    const to = Math.min(off, (cap * off) / (off + 0.35 * cap));
    _p.addScaledVector(_n, (to - off) * w);
    k.pos[i] = _p.x * sgn;
    k.pos[i + 1] = _p.y;
    k.pos[i + 2] = _p.z;
    if (w > 0.5) for (let j = (i / 3) * 4, e = j + 4; j < e; j++) k.si[j] = HELD.get(k.si[j]) ?? k.si[j];
  }
}

/** How far off a tube's surface a point beside it is; leaves the way out in `_n`. */
function outOf(tube: Tube, p: Vector3, s: number): number {
  const t = tube.tOf(s), c = tube.ring(t, _r).c;
  _q.copy(p).sub(c);
  tube.surf(t, Math.atan2(_q.dot(tube.v), _q.dot(tube.u)), _q, _n);
  return _n.dot(p) - _n.dot(_q);
}

/** The span of a body tube that what is worn in a slot hides. */
function coverOf(c: Ctx, slot: 'boots' | 'top', tube: 'legL' | 'torso') {
  const made = c.variant;
  c.variant = null;
  const span = c.wears(slot)?.covers?.(c).find((v) => v.tube === tube);
  c.variant = made;
  return span;
}

/** Trouser legs go into a boot that comes up over them: they lie close in it. Legs cut wide hang over a low one, as they are. */
export function tuckLegs(c: Ctx, b: MeshBuilder): void {
  // (a crease or a seam under what is wound or strapped round the leg lies flat)
  const L = c.t.legL, knee = L.sOf(L.m('knee', 0.02));
  if (c.has('legs', 'wound')) press(b, L, 0.0105, 0.03, (s) => smoothstep(knee, knee + 0.02, s));
  else if (c.has('legs', 'over')) press(b, L, 0.0105, 0.03, () => 1);
  const boots = c.wears('boots');
  if (!boots?.covers) return;
  const shaft = coverOf(c, 'boots', 'legL');
  if (!shaft) return;
  const leg = c.t.legL, top = leg.sOf(shaft.from), o = leg.ring(0, makeRing()).c.clone(), out: number[] = [];
  for (const k of b.sinks.values()) for (let i = 0; i < k.pos.length; i += 3) {
    _p.fromArray(k.pos, i);
    if (_p.x < 0.01) continue;
    const s = leg.s0 + _q.copy(_p).sub(o).dot(leg.axis);
    if (s > top - 0.02 && s < leg.s1) out.push(outOf(leg, _p, s));
  }
  // (nobody pulls a trouser leg down over a boot to the knee, however wide it is)
  const high = top < leg.sOf(leg.m('knee', 0.16));
  if (!out.length || (!high && out.sort((x, y) => x - y)[Math.floor(out.length * 0.8)] > 0.026)) return;
  press(b, leg, 0.0075, 0.2, (s) => smoothstep(top - 0.018, top + 0.006, s));
}

/** What stands proud at the waist of trousers or a skirt, a button, a loop, lies flat under a top worn out over it. */
export function tuckWaist(c: Ctx, b: MeshBuilder): void {
  // (a top with a skirt says only what of it is close to the body)
  const t = c.t.torso, over = c.has('top', 'skirted') ? { from: 0 } : coverOf(c, 'top', 'torso');
  // (a bib and its braces go on over the top, unless that has a skirt or is plate: `bib`)
  if (!over || (c.has('bottom', 'bib') && !c.has('top', 'skirted') && !c.has('top', 'armor'))) return;
  const y = t.sOf(over.from) + (over.from ? 0.012 : -0.02);
  // (the shirt under a jacket or a waistcoat lies closer than one worn alone)
  press(b, t, c.has('top', 'open') ? 0.0062 : 0.009, 0.045, (s) => smoothstep(y, y + 0.012, s));
}

/** A collar goes under what is wound round the neck over it, or comes down over it from a hood. */
export function tuckCollar(c: Ctx, b: MeshBuilder): void {
  if (!c.wound) return;
  const t = c.t.torso, y = t.sOf(t.m('neckBase', -0.05));
  press(b, t, 0.009, 0.05, (s) => smoothstep(y, y + 0.02, s));
}
