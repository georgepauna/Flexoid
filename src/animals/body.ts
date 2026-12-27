import { Quaternion, Vector3 } from 'three';
import { lerp, smoothstep } from '../core/math';
import type { Animal } from './Animal';

// What the rules of a game ask of a body, so that nobody measures a species by hand: how much room it takes, how fast it goes
// and how tight it turns, and what of it can be hit.

/** A part that can be hit: all that is nearer than `r` to the line between two points, which go with a bone (metres, in the animal as it was made). */
export interface AnimalShape {
  /** `head`, `neck`, `body`, `legs`, `tail` or `wing`. */
  name: string;
  bone: number;
  from: number[];
  to: number[];
  r: number;
}
export interface AnimalBody {
  /** From its nose to the end of its tail as it stands, and from side to side, horns and all: the gap it goes through. Metres. */
  length: number;
  width: number;
  /** How far over the joint of its first bone a bar hangs clear of it. */
  bar: number;
  /** Each way it has of going ahead: metres a second, and how wide a circle (its radius) it needs at that. */
  gaits: { clip: string; speed: number; circle: number }[];
  shapes: AnimalShape[];
}

/** How a leg holds the ground in a turn, in g: a small one goes round like a hare, one of some tonnes leans and is carried out. */
const grip = (height: number): number => lerp(0.9, 0.35, smoothstep(0.4, 3.5, height));

export function animalBody(animal: Animal, height: number): AnimalBody {
  const { length, width } = room(animal), rootY = animal.inside.skel.at[0].y * animal.scale;
  const gaits = animal.clipNames.map((n) => animal.info(n)).filter((i) => i.loop && i.speed > 0 && !i.heading)
    .map((i) => ({ clip: i.name, speed: i.speed, circle: Math.max(0.35 * length, (i.speed * i.speed) / (9.81 * grip(height))) }));
  return { length, width, bar: height * 1.12 - rootY, gaits, shapes: shapes(animal) };
}

/** What it takes up as it stands: each point of it goes with the bone that has the most of it. */
function room(animal: Animal): { length: number; width: number } {
  const { skel } = animal.inside, K = animal.scale, f = animal.clipNames.includes('Stand') ? animal.frame('Stand', 0) : null;
  const q = skel.names.map(() => new Quaternion()), at = skel.at.map((p) => p.clone());
  if (f) skel.names.forEach((_, i) => {
    const up = skel.parent[i];
    q[i].copy(f.q[i]);
    if (up < 0) at[i].copy(f.root);
    else q[i].premultiply(q[up]), at[i].copy(skel.at[i]).sub(skel.at[up]).applyQuaternion(q[up]).add(at[up]);
  });
  const lo = [Infinity, Infinity], hi = [-Infinity, -Infinity], v = new Vector3();
  for (const m of animal.meshes) {
    const pos = m.geometry.getAttribute('position').array, si = m.geometry.getAttribute('skinIndex').array, sw = m.geometry.getAttribute('skinWeight').array;
    for (let i = 0; i < pos.length / 3; i++) {
      const b = si[i * 4 + most(sw, i)], j = skel.at[b];
      v.set(pos[i * 3] / K - j.x, pos[i * 3 + 1] / K - j.y, pos[i * 3 + 2] / K - j.z).applyQuaternion(q[b]).add(at[b]);
      lo[0] = Math.min(lo[0], v.x), hi[0] = Math.max(hi[0], v.x), lo[1] = Math.min(lo[1], v.z), hi[1] = Math.max(hi[1], v.z);
    }
  }
  return { width: (hi[0] - lo[0]) * K, length: (hi[1] - lo[1]) * K };
}
/** Which of the four bones of a point has the most of it. */
function most(sw: ArrayLike<number>, i: number): number {
  let k = 0;
  for (let e = 1; e < 4; e++) if (sw[i * 4 + e] > sw[i * 4 + k]) k = e;
  return k;
}

/** The line a piece of a chain runs along, and what is carried by it. */
interface Run { name: string; bones: number[]; also: number[]; way: Vector3 }

function shapes(animal: Animal): AnimalShape[] {
  const { skel, skin } = animal.inside, K = animal.scale, { roles } = skel, runs: Run[] = [];
  const num = (n: string) => skel.index[n], there = (n: string | undefined): number[] => (n !== undefined && n in skel.index ? [skel.index[n]] : []);
  const way = (a: number, b: number): Vector3 => skel.at[b].clone().sub(skel.at[a]);
  /** A chain of joints in so many pieces, to the joint after its last (-1: there is none, and it goes on as it went). */
  const chain = (name: string, bones: number[], end: number, pieces: number): void => {
    const n = bones.length;
    for (let i = 0; i < Math.min(pieces, n); i++) {
      const a = Math.floor((i * n) / Math.min(pieces, n)), b = Math.floor(((i + 1) * n) / Math.min(pieces, n)), own = bones.slice(a, b), next = b < n ? bones[b] : end;
      const w = next >= 0 ? way(own[0], next) : own.length > 1 ? way(own[0], own[own.length - 1]) : a > 0 ? way(bones[a - 1], own[0]) : new Vector3(0, 0, 1);
      runs.push({ name, bones: own, also: [], way: w });
    }
  };
  const head = there(roles.head);
  if (head.length) runs.push({ name: 'head', bones: head, also: [...there(roles.jaw), ...['Left', 'Right'].flatMap((s) => [...there(roles.eye && s + roles.eye), ...there(roles.lid && s + roles.lid)])], way: new Vector3() });
  chain('neck', roles.neck.map(num), head[0] ?? -1, 4);
  // (from behind to the front; a trunk of a few bones is one barrel in two halves, and one of many a row of them)
  const trunk = [...roles.back.map(num).reverse(), ...(head[0] === 0 ? [] : [0]), ...roles.front.map(num)], few = trunk.length <= 6;
  chain('body', trunk, -1, few ? 2 : 8);
  if (few && trunk.length > 1) for (const r of runs) if (r.name === 'body') r.way = way(trunk[0], trunk[trunk.length - 1]);
  for (const l of skel.legs) {
    chain('legs', l.bones.map(num), num(l.toe), l.bones.length);
    runs[runs.length - 1].also.push(num(l.toe));
  }
  chain('tail', roles.tail.map(num), -1, roles.tail.length > 9 ? 8 : 4);
  for (const side of ['Left', 'Right']) chain('wing', roles.wing.map((w) => num(side + w)), -1, 3);

  const whose = new Int32Array(skel.names.length).fill(-1), claim = (): void => runs.forEach((r, i) => { for (const b of [...r.bones, ...r.also]) if (whose[b] < 0) whose[b] = i; });
  claim();
  // (and what the pose language has no name for: three bones long it is a part, as a trunk is or the arm of an octopus; and else, a
  // shoulder blade or a rib, it is of the part it is on, but for what stands about a head)
  const ears = roles.ears.flatMap((e) => ['Left' + e, 'Right' + e]);
  for (let i = 1; i < skel.names.length; i++) {
    const up = whose[skel.parent[i]];
    if (whose[i] >= 0 || up < 0 || ears.includes(skel.names[i])) continue;
    const more = [i];
    for (let b = i; (b = skel.parent.indexOf(b)) >= 0 && whose[b] < 0; ) more.push(b);
    if (more.length > 2) chain(/Wing/.test(skel.names[i]) ? 'wing' : runs[up].name === 'head' ? 'head' : 'legs', more, -1, 3), claim();
    else if (runs[up].name !== 'head') runs[up].also.push(i), (whose[i] = up);
  }
  const points: number[][] = runs.map(() => []);
  for (let i = 0; i < skin.pos.length / 3; i++) {
    const r = whose[skin.si[i * 4 + most(skin.sw, i)]];
    if (r >= 0) points[r].push(skin.pos[i * 3], skin.pos[i * 3 + 1], skin.pos[i * 3 + 2]);
  }
  const out: AnimalShape[] = [];
  runs.forEach((r, i) => {
    const s = around(points[i], r.way, skel.at[r.bones[0]]);
    if (s) out.push({ name: r.name, bone: r.bones[Math.floor(r.bones.length / 2)], from: s.from.multiplyScalar(K).toArray(), to: s.to.multiplyScalar(K).toArray(), r: s.r * K });
  });
  return out;
}

/** The capsule along `way` that has most of these points in it and little else; `way` nought: from the joint to the middle of them. */
function around(p: number[], way: Vector3, joint: Vector3): { from: Vector3; to: Vector3; r: number } | null {
  const n = p.length / 3, mid = new Vector3(), v = new Vector3();
  if (n < 6) return null;
  for (let i = 0; i < n; i++) mid.x += p[i * 3], mid.y += p[i * 3 + 1], mid.z += p[i * 3 + 2];
  mid.multiplyScalar(1 / n);
  const w = way.lengthSq() > 0 ? way.clone() : mid.clone().sub(joint);
  if (w.lengthSq() < 1e-12) w.set(0, 0, 1);
  w.multiplyScalar(1 / w.length());
  const along = new Float64Array(n), off = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]).sub(mid);
    const t = v.dot(w);
    along[i] = t, off[i] = Math.sqrt(Math.max(0, v.lengthSq() - t * t));
  }
  along.sort(), off.sort();
  const share = (a: Float64Array, k: number) => a[Math.floor(k * (n - 1))], r = share(off, 0.85), lo = share(along, 0.02), hi = share(along, 0.98);
  // (its ends are rounder than a body's: they stand out a little)
  const half = Math.max(0, (hi - lo) / 2 - r * 0.8), m = (hi + lo) / 2;
  return { from: mid.clone().addScaledVector(w, m - half), to: mid.clone().addScaledVector(w, m + half), r };
}

/** Where a lock-on aims: the middle of its trunk, going with the bone that has the fore part of it. */
export function aimOf(shapes: AnimalShape[], at: Vector3[], K: number): { bone: number; at: number[] } {
  const body = shapes.filter((s) => s.name === 'body'), all = body.length ? body : shapes, sum = [0, 0, 0], fore = all[Math.min(all.length - 1, Math.ceil(all.length / 2))];
  if (!fore) return { bone: 0, at: [0, 0, 0] };
  for (const s of all) for (let e = 0; e < 3; e++) sum[e] += (s.from[e] + s.to[e]) / (2 * all.length);
  const j = at[fore.bone];
  return { bone: fore.bone, at: [sum[0] - j.x * K, sum[1] - j.y * K, sum[2] - j.z * K] };
}
