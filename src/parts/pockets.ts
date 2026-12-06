import { Vector3 } from 'three';
import { BoneName } from '../core/bones';
import { Tube } from '../core/tube';
import { CarryId, ITEM } from '../carry';
import { DEG } from '../core/math';
import { GRIP_AT, GRIP_LEAN } from '../hold';
import { Ctx, Side } from './types';

/**
 * Pockets, pouches and bags as places to keep a thing. They are carry points like a scabbard's (carry.ts), with
 * nothing of their own in them: `keeps` names each with `ITEM`, and `keepIn` places it while the part is built.
 */

/** What a part with these pockets `keeps`. */
export const FRONT_POCKETS = { pocketL: ITEM, pocketR: ITEM } as const;
export const SEAT_POCKETS = { seatL: ITEM, seatR: ITEM } as const;
export const BREAST_POCKET = { breastL: ITEM } as const;
export const BREAST_POCKETS = { breastL: ITEM, breastR: ITEM } as const;
export const INSIDE_POCKETS = { insideL: ITEM, insideR: ITEM } as const;

const DOWN = new Vector3(0, -1, 0);
/** A flat hand from the middle of its palm to its fingertips, life size. */
const FINGERS = 0.09;

/**
 * A pocket as a place to keep a thing. `mouth` is the middle of its opening, `n` the way out of the surface there; a
 * hand goes in along `down`, fingers first, leaning into the body by `tilt` degrees so that it passes under the
 * cloth at the mouth and its wrist stays outside. The point is where the hand has the thing, the middle of its palm
 * `deep` past the mouth, turned for the hand of `hand` to lie there palm to the body; the way out is back along the
 * hand's own length until the fingertips are clear of the mouth. By default the hand is the one on the side the
 * place is named for (`pocketR`: the right); a breast pocket is for the other one. `open`: the palm faces away from
 * the body instead, for a pocket on the inside of a coat.
 */
export function keepIn(c: Ctx, id: CarryId, bone: BoneName, mouth: { p: Vector3; n: Vector3 }, o: { deep?: number; tilt?: number; down?: Vector3; hand?: Side; open?: boolean } = {}): void {
  const hs = c.rig.dims.handLen / 0.172;
  const f = (o.down ?? DOWN).clone().normalize();
  const n = mouth.n.clone().addScaledVector(f, -mouth.n.dot(f)).normalize();
  const tilt = (o.tilt ?? 26) * DEG;
  // the way the fingers point, and the way the palm faces
  const along = f.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(n, -Math.sin(tilt));
  const palm = n.clone().multiplyScalar(-Math.cos(tilt)).addScaledVector(f, -Math.sin(tilt));
  if (o.open) palm.negate();
  const hand = o.hand ?? (id.endsWith('L') ? 'L' : 'R');
  const thumb = hand === 'R' ? new Vector3().crossVectors(along, palm) : new Vector3().crossVectors(palm, along);
  // the grip's own axes lean across the palm (hold.ts)
  const lean = GRIP_LEAN * DEG;
  const y = thumb.clone().multiplyScalar(Math.cos(lean)).addScaledVector(along, Math.sin(lean));
  const z = along.clone().multiplyScalar(Math.cos(lean)).addScaledVector(thumb, -Math.sin(lean));
  const deep = (o.deep ?? 0.05) * hs;
  const way = deep + FINGERS * hs;
  // the grip point is off the hand's own line, on the palm side
  const at = mouth.p.clone().addScaledVector(along, deep).addScaledVector(palm, -GRIP_AT[1] * hs);
  c.keep(id, { bone, at, y, z, pull: [0, -way * Math.sin(lean), -way * Math.cos(lean)], inside: true });
}

type Where = Parameters<typeof keepIn>[4] & {
  /** How far the way in leans to the middle of the body and to the front, as a share of the way down. */
  lean?: [number, number];
  /** The hand is the one of the other side: a breast pocket, the inside of a coat. */
  across?: boolean;
};

/**
 * The same for whichever side of the body the mouth is on: `ids` names the place for each. Nothing is placed where
 * the part does not keep that place, or has placed it already (the first pouch on a side is the one a hand goes to).
 */
export function keepAt(c: Ctx, ids: Partial<Record<Side, CarryId>>, bone: BoneName, mouth: { p: Vector3; n: Vector3 }, o: Where = {}): void {
  const side: Side = mouth.p.x > 0 ? 'L' : 'R';
  const id = ids[side];
  if (!id || !c.part?.keeps?.[id] || c.kept.some((k) => k.id === id)) return;
  const down = o.down ?? new Vector3((o.lean?.[0] ?? 0) * (side === 'L' ? -1 : 1), -1, o.lean?.[1] ?? 0);
  keepIn(c, id, bone, mouth, { ...o, down, hand: o.hand ?? (o.across ? (side === 'L' ? 'R' : 'L') : side) });
}

/** At a place on a tube (`t` along it, `theta` round it), `off` above its surface. */
export function keepOn(c: Ctx, ids: Partial<Record<Side, CarryId>>, bone: BoneName, tube: Tube, t: number, theta: number, off: number, o: Where = {}): void {
  const p = new Vector3();
  const n = new Vector3();
  tube.surf(t, theta, p, n);
  keepAt(c, ids, bone, { p: p.addScaledVector(n, off), n }, o);
}

const BREAST = { L: 'breastL', R: 'breastR' } as const;
const INSIDE = { L: 'insideL', R: 'insideR' } as const;
const POUCH = { L: 'pouchL', R: 'pouchR' } as const;

/** A breast pocket: `t` is its top and `theta` its middle. The other hand's fingers go in on a slant from the middle of the chest, as far as the arm lets them lie, and the palm stays out. */
export function breastPocket(c: Ctx, t: number, theta: number, off: number): void {
  keepOn(c, BREAST, 'Chest', c.t.torso, t, theta, off, { across: true, deep: 0, tilt: 30, lean: [-1.4, 0] });
}

/** The pocket inside a coat front: the other hand goes in flat under the front edge at `theta`, across the chest at `t`. */
export function insidePocket(c: Ctx, t: number, theta: number, off: number): void {
  const p = new Vector3();
  const n = new Vector3();
  c.t.torso.surf(t, theta, p, n);
  // round the chest away from the middle, and a little down
  const round = new Vector3(n.z, 0, -n.x).multiplyScalar(p.x > 0 ? 1 : -1);
  keepAt(c, INSIDE, 'Chest', { p: p.addScaledVector(n, off), n }, { across: true, deep: 0.075, tilt: 10, down: round.add(new Vector3(0, -0.3, 0)) });
}

/**
 * A pouch or a bag on the belt, open at the top: `at` is where it sits on the body, `h` its height and `d` how far it
 * stands out. A hand goes down the middle of it; into a small one only as far as the fingers (`deep` 0 or less).
 */
export function beltPouch(c: Ctx, at: { p: Vector3; n: Vector3 }, h: number, d: number, o: Where = {}): void {
  const up = new Vector3(0, 1, 0).addScaledVector(at.n, -at.n.y).normalize();
  keepAt(c, POUCH, 'Hips', { p: at.p.clone().addScaledVector(up, h / 2).addScaledVector(at.n, d * 0.55), n: at.n }, { deep: -0.02, tilt: 6, ...o });
}
