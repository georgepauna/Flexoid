import { Vector3 } from 'three';
import type { Cast, Performer } from './perform';
import { keepOut } from './perform';

/**
 * Where a camera stands to film flexoids that act: worked out from where their heads and shoulders are at that
 * moment, so that a shot holds whoever is in it, tall or small, standing or seated, leaning or upright.
 *
 *     const shot = closeUp(ann);                       // each frame: ann's face, from a little to one side
 *     camera.position.copy(shot.from); camera.lookAt(shot.at); camera.fov = shot.fov; camera.updateProjectionMatrix();
 *     overShoulder(ben, ann);                          // past ben's shoulder at ann, whatever their heights
 *     twoShot(ann, ben);                               // both, from the side
 *     clearView(cast, shot);                           // and out of anybody's body and anything solid
 *
 * These are places to start from, not a director: which shot, when to cut and how the camera moves between is the
 * game's. Each takes an `out` to fill, for whoever calls it every frame.
 */
export interface Framing {
  from: Vector3;
  at: Vector3;
  /** Degrees, top to bottom. */
  fov: number;
  /** The shoulder an over-the-shoulder shot is over: filled again frame after frame, the shot stays on its side. */
  side?: 'L' | 'R';
}
/** How much of someone a shot holds: the face, head and shoulders, down to the waist, or all of them. */
export type ShotSize = 'face' | 'bust' | 'waist' | 'full';

const DEG = Math.PI / 180;
/** What a shot of each size holds, in body heights: how tall the picture is where the subject stands, and how far under the eyes its middle is. */
const SIZES: Record<ShotSize, [number, number]> = { face: [0.21, 0.015], bust: [0.36, 0.05], waist: [0.6, 0.15], full: [1.25, 0.42] };
const framing = (): Framing => ({ from: new Vector3(), at: new Vector3(), fov: 30 });
const _a = new Vector3(), _b = new Vector3(), _d = new Vector3();
const tall = (p: Performer) => p.flexoid.rig.params.height;

/**
 * One alone. `side`: degrees round from straight in front of the face, + to the subject's own left (default 25).
 * `up`: degrees the camera looks down from (default 0: at the height of the eyes). `fov` default 24: the distance
 * follows from it and the size. The front is the head's own, so one who has turned to look at somebody is still
 * seen from the front of the face.
 */
export function closeUp(who: Performer, opts: { size?: ShotSize; side?: number; up?: number; fov?: number } = {}, out = framing()): Framing {
  const [height, under] = SIZES[opts.size ?? 'bust'], H = tall(who), fov = opts.fov ?? 24;
  const eyes = who.eyes(_a), far = (height * H) / (2 * Math.tan((fov * DEG) / 2)), up = (opts.up ?? 0) * DEG;
  const nose = who.flexoid.getBone('Head').getWorldDirection(_d), yaw = Math.atan2(nose.x, nose.z) + (opts.side ?? 25) * DEG;
  out.at.copy(eyes).setY(eyes.y - under * H);
  out.from.set(out.at.x + Math.sin(yaw) * Math.cos(up) * far, out.at.y + Math.sin(up) * far, out.at.z + Math.cos(yaw) * Math.cos(up) * far);
  out.fov = fov;
  return out;
}

/**
 * Past one's shoulder at another. Seen from above, the camera stands on the line from the other's face through that
 * shoulder, behind it, and a little over the shoulder's top: so the face is never hidden by the shoulder it is seen
 * over, and the camera looks down on one who sits and up at one who stands, without going down behind a back to do it.
 * `side`: which shoulder (default: the one that has the head in front least between it and the face; a framing that
 * is filled again keeps the side it had, so the shot does not change sides as the two move). `back`: metres behind
 * the shoulder (default 0.55 of a 1.75 m body). `size` is how much of the other the picture holds (default `bust`),
 * with room beside it for the shoulder.
 */
export function overShoulder(of: Performer, on: Performer, opts: { side?: 'L' | 'R'; size?: ShotSize; back?: number } = {}, out = framing()): Framing {
  const K = tall(of) / 1.75, [height, under] = SIZES[opts.size ?? 'bust'];
  const face = on.eyes(_a), bone = (side: 'L' | 'R') => of.flexoid.getBone(side === 'L' ? 'LeftUpperArm' : 'RightUpperArm').getWorldPosition(new Vector3());
  const L = bone('L'), R = bone('R'), head = of.eyes(_b);
  // the shoulder that has the head least between it and the face
  const off = (s: Vector3) => Math.abs((s.x - face.x) * (head.z - face.z) - (s.z - face.z) * (head.x - face.x));
  // (the side it was on is left only for one that is clearly the better)
  const side = opts.side ?? (out.side ? (off(out.side === 'L' ? R : L) > 1.6 * off(out.side === 'L' ? L : R) + 0.05 * K ? (out.side === 'L' ? 'R' : 'L') : out.side) : off(L) > off(R) ? 'L' : 'R');
  const near = side === 'L' ? L : R, other = side === 'L' ? R : L, back = (opts.back ?? 0.55) * K;
  // over the shoulder: above it, and a little out from the neck
  const top = near.clone().addScaledVector(_d.subVectors(near, other).setY(0).normalize(), 0.07 * K).setY(near.y + 0.13 * K);
  const line = _d.subVectors(top, face), reach = line.length(), slope = line.y / (Math.hypot(line.x, line.z) || 1);
  out.from.copy(top).addScaledVector(line.setY(0).normalize(), back);
  // (a little of the way the line itself goes up or down, and no more)
  out.from.y += Math.max(-0.05 * K, Math.min(0.14 * K, slope * back * 0.4));
  out.at.copy(face).setY(face.y - under * tall(on));
  // the other's share of the picture, and half as much again for the shoulder in front
  out.fov = Math.max(14, Math.min(46, (2 * Math.atan((1.5 * height * tall(on)) / (2 * (reach + back)))) / DEG));
  out.side = side;
  return out;
}

/**
 * Two together, from the side of the line between them. `side` 1 or -1 picks which side (1: the first is on the
 * left of the picture). The camera stands far enough back for both heads with room about them, whatever the
 * difference in their heights; `aspect` is the picture's width over its height (default 16 / 9).
 */
export function twoShot(a: Performer, b: Performer, opts: { side?: 1 | -1; fov?: number; aspect?: number; room?: number } = {}, out = framing()): Framing {
  const A = a.eyes(_a), B = b.eyes(_b), fov = opts.fov ?? 30, room = (opts.room ?? 0.45) * ((tall(a) + tall(b)) / 3.5);
  const wide = Math.hypot(B.x - A.x, B.z - A.z) + 2 * room, high = Math.abs(B.y - A.y) + 2 * room;
  const half = Math.tan((fov * DEG) / 2), far = Math.max(wide / (2 * half * (opts.aspect ?? 16 / 9)), high / (2 * half));
  const d = _d.subVectors(B, A).setY(0).normalize(), s = opts.side ?? 1;
  out.at.addVectors(A, B).multiplyScalar(0.5);
  out.at.y -= 0.25 * room;
  // (with the first on the left of the picture, the camera is to the right of the way from the first to the second)
  out.from.set(out.at.x - d.z * s * far, out.at.y, out.at.z + d.x * s * far);
  out.fov = fov;
  return out;
}

/**
 * A camera kept out of bodies and of what is solid: moved out of every performer's room it stands in (with `room`
 * metres to spare, default 0.2) and out of every solid that is as high as it stands. What it looks at is left alone.
 */
export function clearView(cast: Cast, shot: Framing, room = 0.2): Framing {
  const p = shot.from;
  for (const who of cast.all) {
    const dx = p.x - who.at.x, dz = p.z - who.at.z, d = Math.hypot(dx, dz), least = who.room.radius + room;
    if (d >= least || p.y > who.at.y + tall(who) + room || p.y < who.at.y) continue;
    // (straight out, or where it stands right in the middle, back the way it looks)
    if (d > 1e-3) (p.x += (dx / d) * (least - d)), (p.z += (dz / d) * (least - d));
    else _d.subVectors(p, shot.at).setY(0).normalize(), p.addScaledVector(_d, least);
  }
  const y = p.y;
  keepOut(p.setY(y - 0.01), cast.solids, room, 0.02).setY(y);
  return shot;
}
