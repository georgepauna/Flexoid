import { Object3D, Quaternion, Vector3 } from 'three';
import type { P3 } from '../handling';
import { Box, FLAT, Hit, Terrain } from './contact';
import type { Solid } from './ragdoll';

/**
 * A box on something in the scene, wherever that stands now: a chair that is drawn in, the leaf of a door as it
 * swings. `at` is the middle of its bottom (default the thing's origin) and `size` its width, height and depth, in
 * the thing's own space. It turns with the thing about the vertical, as every `Solid` does.
 */
export interface Mounted {
  on: Object3D;
  at?: P3;
  size: P3;
}

/** Nearer than this is touching and no more: a thing lying on a table, a case standing on a shelf. */
export const SKIN = 0.005;

/**
 * The world as boxes, for a game with no physics of its own to ask: what nobody walks through (`solids`), and the
 * answers to `sweep` and `overlap` for a thing in a hand. `entries` is read as it is at each call, so the scene adds
 * to it as the set changes; a `Mounted` entry is where its thing is now, and is not in the way of whoever carries
 * that thing, or is that thing. An entry stays the same object for as long as it stands (what is solid is the same
 * objects on every call). The ground is `ground`'s (default level at 0).
 *
 *     const cast = new Cast({ terrain: solidWorld([table, { on: chair, size: [0.46, 0.45, 0.45] }]) });
 */
export function solidWorld(entries: (Solid | Mounted)[], ground: Terrain = FLAT): Terrain {
  const made = new WeakMap<Mounted, { at: Vector3; size: Vector3; yaw: number }>(), list: Solid[] = [];
  /** (into one list, used at once and filled again by the next call) */
  const fill = (skip: readonly Object3D[] = []): Solid[] => {
    list.length = 0;
    for (const e of entries) {
      if (!('on' in e)) {
        list.push(e);
        continue;
      }
      // (a box on what is in somebody's hands, or on somebody, is not in that one's way)
      if (skip.some((s) => inside(e.on, s))) continue;
      let s = made.get(e);
      if (!s) made.set(e, (s = { at: new Vector3(), size: new Vector3(), yaw: 0 }));
      e.on.updateWorldMatrix(true, false);
      e.on.matrixWorld.decompose(_p, _q, _s);
      s.at.set(...(e.at ?? [0, 0, 0])).applyMatrix4(e.on.matrixWorld);
      // (a thing that is mirrored is as big as ever)
      s.size.set(...e.size).multiply(_s.set(Math.abs(_s.x), Math.abs(_s.y), Math.abs(_s.z)));
      _v.set(1, 0, 0).applyQuaternion(_q);
      s.yaw = Math.atan2(-_v.z, _v.x);
      list.push(s);
    }
    return list;
  };
  /** The deepest the box is in any of them, into `out`: 0 where it is clear. */
  const deepest = (box: Box, skip: readonly Object3D[], out: Hit): number => {
    const all = fill(skip);
    out.depth = 0;
    for (const s of all) if (boxIn(box, s, _h) && _h.depth > out.depth) (out.depth = _h.depth), out.normal.copy(_h.normal), (out.by = s);
    return out.depth;
  };
  return {
    ground: (x, z, from) => ground.ground(x, z, from),
    motion: ground.motion && ((x, y, z, out) => ground.motion!(x, y, z, out)),
    near: ground.near && ((at, reach) => ground.near!(at, reach)),
    solids: (skip) => fill(skip).slice(),
    overlap: (box, skip, out) => (deepest(box, skip, out) > 0 ? ((out.t = 0), out) : null),
    sweep(box, to, skip, out) {
      const from = _f.copy(box.at), n = Math.max(1, Math.ceil(from.distanceTo(to) / 0.02));
      let lo = 0, hit = -1;
      for (let i = 1; i <= n && hit < 0; i++) {
        box.at.lerpVectors(from, to, i / n);
        if (deepest(box, skip, out) > SKIN) hit = i / n;
        else lo = i / n;
      }
      if (hit >= 0)
        for (let k = 0; k < 6; k++) {
          const mid = (lo + hit) / 2;
          box.at.lerpVectors(from, to, mid);
          if (deepest(box, skip, _g) > SKIN) hit = mid;
          else lo = mid;
        }
      if (hit >= 0) box.at.lerpVectors(from, to, hit), deepest(box, skip, out), (out.t = hit);
      box.at.copy(from);
      return hit >= 0 ? out : null;
    },
  };
}

/** Whether `o` is `of` or inside it. */
function inside(o: Object3D, of: Object3D): boolean {
  for (let p: Object3D | null = o; p; p = p.parent) if (p === of) return true;
  return false;
}

/**
 * Whether a turned box is in a solid, and if so how deep (`out.depth`) and the shortest way out (`out.normal`,
 * from the solid to the box): the axis of least overlap of the two, as the separating-axis test finds it. A post is
 * the square round it, as it is underfoot.
 */
export function boxIn(box: Box, solid: Solid, out: Hit): boolean {
  const tall = 'size' in solid ? solid.size.y : solid.height, yaw = 'size' in solid ? (solid.yaw ?? 0) : 0;
  _cb.copy(solid.at).setY(solid.at.y + tall / 2);
  if ('size' in solid) _hb.set(solid.size.x / 2, tall / 2, solid.size.z / 2);
  else _hb.set(solid.radius, tall / 2, solid.radius);
  _B[0].set(Math.cos(yaw), 0, -Math.sin(yaw)), _B[1].set(0, 1, 0), _B[2].set(Math.sin(yaw), 0, Math.cos(yaw));
  _ha.copy(box.size).multiplyScalar(0.5);
  for (let i = 0; i < 3; i++) _A[i].set(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0).applyQuaternion(box.turn);
  _d.copy(box.at).sub(_cb);
  let least = Infinity;
  const ha = [_ha.x, _ha.y, _ha.z], hb = [_hb.x, _hb.y, _hb.z];
  for (let k = 0; k < 15; k++) {
    if (k < 3) _l.copy(_A[k]);
    else if (k < 6) _l.copy(_B[k - 3]);
    else _l.crossVectors(_A[Math.floor((k - 6) / 3)], _B[(k - 6) % 3]);
    const len = _l.length();
    if (len < 1e-6) continue;
    _l.divideScalar(len);
    let ra = 0, rb = 0;
    for (let i = 0; i < 3; i++) (ra += ha[i] * Math.abs(_A[i].dot(_l))), (rb += hb[i] * Math.abs(_B[i].dot(_l)));
    const dist = _d.dot(_l), over = ra + rb - Math.abs(dist);
    if (over <= 0) return false;
    // (an edge against an edge only where it is clearly the least: a face is the steadier way out)
    const by = k < 6 ? over : over * 1.05;
    if (by < least) (least = by), (out.depth = over), out.normal.copy(_l).multiplyScalar(dist < 0 ? -1 : 1);
  }
  return true;
}

const _p = new Vector3(), _q = new Quaternion(), _s = new Vector3(), _v = new Vector3(), _f = new Vector3();
const _cb = new Vector3(), _hb = new Vector3(), _ha = new Vector3(), _d = new Vector3(), _l = new Vector3();
const _A = [new Vector3(), new Vector3(), new Vector3()], _B = [new Vector3(), new Vector3(), new Vector3()];
const _h: Hit = { t: 0, depth: 0, normal: new Vector3(), by: null }, _g: Hit = { t: 0, depth: 0, normal: new Vector3(), by: null };
