import { Vector3 } from 'three';
import { BoneName } from '../core/bones';
import { Tube } from '../core/tube';
import { CarryId, ITEM } from '../carry';
import { DEG, lerp, smoothstep } from '../core/math';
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
 *
 * `over` (0..1) is for a mouth a hand cannot go into flat, a small pouch on a belly or a pocket on the breast: the
 * hand lies over it instead, along `down` as its arm brings it and turned palm to the ground, a finger's breadth
 * above the mouth; its fingers hook in (the solver curls them where the way out is not the hand's
 * own length) and what it takes comes up and away from the body.
 */
export function keepIn(c: Ctx, id: CarryId, bone: BoneName, mouth: { p: Vector3; n: Vector3 }, o: { deep?: number; tilt?: number; down?: Vector3; hand?: Side; open?: boolean; over?: number } = {}): void {
  const hs = c.rig.dims.handLen / 0.172;
  const over = o.over ?? 0;
  const f = (o.down ?? DOWN).clone().normalize();
  const n = mouth.n.clone().addScaledVector(f, -mouth.n.dot(f)).normalize();
  const tilt = (o.tilt ?? 26) * DEG;
  // the way the fingers point, and the way the palm faces
  const along = f.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(n, -Math.sin(tilt));
  const palm = n.clone().multiplyScalar(-Math.cos(tilt)).addScaledVector(f, -Math.sin(tilt));
  if (o.open) palm.negate();
  if (over) {
    const under = DOWN.clone().addScaledVector(along, -DOWN.dot(along));
    palm.applyAxisAngle(along, (Math.sign(new Vector3().crossVectors(palm, under).dot(along)) || 1) * OVER.roll * over * DEG);
  }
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
  at.y += OVER.up * over;
  const out = along.clone().negate().lerp(new Vector3(0, 1, 0).addScaledVector(mouth.n, OVER.away), over).setLength(way);
  c.keep(id, { bone, at, y, z, pull: [out.dot(new Vector3().crossVectors(y, z)), out.dot(y), out.dot(z)], inside: true });
}

/** A hand over a mouth (`keepIn`'s `over`): how far its palm turns to the ground, how far its own line is above the mouth, and how far the way out leans away from the body. */
const OVER = { roll: 50, up: 0.018, away: 0.6 };

type Where = Parameters<typeof keepIn>[4] & {
  /** How far the way in leans to the middle of the body and to the front, as a share of the way down. */
  lean?: [number, number];
  /** The hand is the one of the other side: a breast pocket, the inside of a coat. */
  across?: boolean;
  /** Whose side the place is, where it is on the middle of the body and its x says nothing: a pouch worn in front. */
  side?: Side;
};

/**
 * The same for whichever side of the body the mouth is on: `ids` names the place for each. Nothing is placed where
 * the part does not keep that place, or has placed it already (the first pouch on a side is the one a hand goes to).
 */
export function keepAt(c: Ctx, ids: Partial<Record<Side, CarryId>>, bone: BoneName, mouth: { p: Vector3; n: Vector3 }, o: Where = {}): void {
  const side: Side = o.side ?? (mouth.p.x > 0 ? 'L' : 'R');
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

/**
 * A breast pocket: `t` is its top and `theta` its middle. The other hand comes over it as its arm brings it, up
 * across the chest, and hooks its fingers into the mouth; what it takes comes up and forward.
 */
export function breastPocket(c: Ctx, t: number, theta: number, off: number): void {
  const p = new Vector3(), n = new Vector3();
  c.t.torso.surf(t, theta, p, n);
  // the mouth is on the cloth, so the knuckles need their room off it
  keepAt(c, BREAST, 'Chest', { p: p.addScaledVector(n, off + 0.022), n }, { across: true, over: 1, deep: -0.03, tilt: 8, down: new Vector3(Math.sign(p.x), 0.6, 0) });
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
 * stands out. A hand goes down the middle of one that takes it (`deep` above 0). A small one takes the fingers only,
 * and at the side of the hip they go in from above as into a pocket; on the front of the body, where the forearm
 * comes across a belly, the hand lies over the mouth and hooks them in (`keepIn`'s `over`).
 */
export function beltPouch(c: Ctx, at: { p: Vector3; n: Vector3 }, h: number, d: number, o: Where = {}): void {
  const up = new Vector3(0, 1, 0).addScaledVector(at.n, -at.n.y).normalize();
  const p = at.p.clone().addScaledVector(up, h / 2).addScaledVector(at.n, d * 0.55);
  const deep = o.deep ?? -0.02;
  const arm = deep > 0 ? { over: 0, down: undefined } : acrossTo(c, p, at.n, o.side);
  keepAt(c, POUCH, 'Hips', { p, n: at.n }, { tilt: 6, down: arm.down, ...o, over: arm.over, deep: lerp(deep, -0.03, arm.over) });
}

/**
 * How the arm of its side brings a hand to a mouth at `p` on the belt: the way its fingers point (`down`), from
 * where the elbow is with the hand at the waist and along the body, and `over`, how far it lies across the
 * mouth and not down in it: 1 on the front of the body, 0 from the side of the hip back, where the arm hangs over it.
 */
export function acrossTo(c: Ctx, p: Vector3, n: Vector3, side?: Side): { down: Vector3; over: number } {
  const d = c.rig.dims;
  const elbow = new Vector3((side ? (side === 'L' ? 1 : -1) : Math.sign(p.x)) * (d.shX + 0.15), d.shoulderY - 0.2, -0.03);
  const a = p.clone().sub(elbow);
  a.y *= 0.5;
  a.normalize().addScaledVector(n, -a.dot(n)).normalize();
  const over = smoothstep(0.2, 0.55, n.z);
  return { down: DOWN.clone().lerp(a, over).normalize(), over };
}
