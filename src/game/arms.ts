import { BONE_INDEX, BONE_NAMES } from '../core/bones';
import type { GamePiece } from './bake';
import type { GameArrays, GameData } from './data';

/**
 * A build of the two arms alone (`GameOptions.only: 'arms'`): what the one who plays sees of their own figure. The
 * pieces are the figure's own, sleeves, gloves and what is on the wrists, cut across the upper arm and closed there,
 * on the figure's whole skeleton: clips, grips, `hold` and `clipsFrom` know no difference.
 */

/** How far down the upper arm the cut is, from the shoulder's joint to the elbow's. */
export const ARM_CUT = 0.15;

/** The bones that carry an arm, by side: 1 the left, 2 the right, 0 any other. */
const ARM = Uint8Array.from(BONE_NAMES, (n) => (/(UpperArm|LowerArm|Hand|Thumb|Index|Middle|Ring|Little|Deltoid|ArmTwist)/.test(n) ? (n.startsWith('Left') ? 1 : 2) : 0));

/** Where each arm is cut, as the figure is built (arms straight out): metres from its middle. */
const cuts = (joints: ArrayLike<number>): [number, number] => {
  const at = (side: 'Left' | 'Right') => {
    const a = joints[BONE_INDEX[`${side}UpperArm`] * 3], b = joints[BONE_INDEX[`${side}LowerArm`] * 3];
    return Math.abs(a + (b - a) * ARM_CUT);
  };
  return [at('Left'), at('Right')];
};

/** The pieces with only what is on an arm past its cut. What comes over the shoulder from the trunk (a cape, a strap) is not of the arm and goes; a thing that is out stays, in its own frame. */
export function armPieces(pieces: GamePiece[], joints: ArrayLike<number>): GamePiece[] {
  const cut = cuts(joints);
  return pieces.filter((p) => {
    if (p.thing && !p.home) return true;
    const g = p.geometry, ix = g.index!.array, pos = g.getAttribute('position').array, si = g.getAttribute('skinIndex').array, sw = g.getAttribute('skinWeight').array;
    const side = new Uint8Array(pos.length / 3);
    for (let v = 0; v < side.length; v++) {
      const w = [0, 0, 0];
      for (let k = 0; k < 4; k++) w[ARM[si[v * 4 + k]]] += sw[v * 4 + k];
      side[v] = w[1] > w[0] && w[1] > w[2] ? 1 : w[2] > w[0] ? 2 : 0;
    }
    const past = (v: number) => (side[v] === 1 ? pos[v * 3] > cut[0] : pos[v * 3] < -cut[1]);
    const keep: number[] = [];
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t], b = ix[t + 1], c = ix[t + 2];
      if (side[a] && side[a] === side[b] && side[a] === side[c] && (past(a) || past(b) || past(c))) keep.push(a, b, c);
    }
    if (keep.length !== ix.length) g.setIndex(keep);
    return keep.length > 0;
  });
}

type Point = { key: string; v: number };

/** The baked arms cut clean across and closed: a build of whole triangles ends in a ragged edge, and an open sleeve shows its inside. */
export function closeArms(d: GameData, joints: ArrayLike<number>): GameData {
  const cut = cuts(joints);
  const did = (a: GameArrays | null, close: boolean): GameArrays | null => a && trim(a, cut, close);
  const opaque = did(d.opaque, true)!, glass = did(d.glass, false), face = did(d.face, false);
  const count = (a: GameArrays | null) => (a ? a.index.length / 3 : 0);
  return { ...d, opaque, glass, face, stats: { ...d.stats, triangles: count(opaque) + count(glass) + count(face) } };
}

function trim(a: GameArrays, cut: [number, number], close: boolean): GameArrays {
  const nc = a.color.length / (a.position.length / 3);
  const pos = [...a.position], nor = [...a.normal], uv = a.uv ? [...a.uv] : null, ink = a.inkId ? [...a.inkId] : null, col = [...a.color], si = [...a.skinIndex], sw = [...a.skinWeight];
  const idx: number[] = [], made = new Map<string, number>();
  // (how far past its cut a point is: the two arms are either side of the middle)
  const past = (v: number) => (pos[v * 3] > 0 ? pos[v * 3] - cut[0] : -pos[v * 3] - cut[1]);
  const copy = (from: number): number => {
    const n = pos.length / 3;
    for (let k = 0; k < 3; k++) pos.push(pos[from * 3 + k]), nor.push(nor[from * 3 + k]);
    for (let k = 0; k < nc; k++) col.push(col[from * nc + k]);
    for (let k = 0; k < 4; k++) si.push(si[from * 4 + k]), sw.push(sw[from * 4 + k]);
    uv?.push(uv[from * 2], uv[from * 2 + 1]);
    ink?.push(ink[from]);
    return n;
  };
  // the point where an edge goes through the cut; its weights are those of the nearer end (they differ by a hair, and a mix of eight bones is no vertex)
  const across = (i: number, j: number): number => {
    const key = i < j ? `${i} ${j}` : `${j} ${i}`;
    let n = made.get(key);
    if (n !== undefined) return n;
    const s = past(i) / (past(i) - past(j));
    n = copy(s < 0.5 ? i : j);
    for (let k = 0; k < 3; k++) (pos[n * 3 + k] = pos[i * 3 + k] + s * (pos[j * 3 + k] - pos[i * 3 + k])), (nor[n * 3 + k] = nor[i * 3 + k] + s * (nor[j * 3 + k] - nor[i * 3 + k]));
    const l = Math.hypot(nor[n * 3], nor[n * 3 + 1], nor[n * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) nor[n * 3 + k] /= l;
    pos[n * 3] = pos[i * 3] > 0 ? cut[0] : -cut[1];
    for (let k = 0; k < nc; k++) col[n * nc + k] = Math.round(col[i * nc + k] + s * (col[j * nc + k] - col[i * nc + k]));
    if (uv) for (let k = 0; k < 2; k++) uv[n * 2 + k] = uv[i * 2 + k] + s * (uv[j * 2 + k] - uv[i * 2 + k]);
    made.set(key, n);
    return n;
  };
  const edges: [number, number][] = [];
  for (let t = 0; t < a.index.length; t += 3) {
    const v = [a.index[t], a.index[t + 1], a.index[t + 2]], out: number[] = [], rim: number[] = [];
    for (let k = 0; k < 3; k++) {
      const i = v[k], j = v[(k + 1) % 3], pi = past(i) >= 0, pj = past(j) >= 0;
      if (pi) out.push(i);
      if (pi !== pj) {
        const n = across(i, j);
        out.push(n), rim.push(n);
      }
    }
    for (let k = 2; k < out.length; k++) idx.push(out[0], out[k - 1], out[k]);
    if (rim.length === 2) edges.push([rim[0], rim[1]]);
  }
  if (close) cap(edges);

  // The edges of the cut, joined end to end into rings. Under a sleeve is a shirt and under that an arm: the widest ring is closed, and what lies inside it is out of sight
  function cap(list: [number, number][]): void {
    const at = (v: number) => `${pos[v * 3] > 0 ? 1 : 0} ${Math.round(pos[v * 3 + 1] * 2e4)} ${Math.round(pos[v * 3 + 2] * 2e4)}`;
    const next = new Map<string, Point[]>();
    const link = (p: number, q: number) => (next.get(at(p)) ?? next.set(at(p), []).get(at(p))!).push({ key: at(q), v: q });
    for (const [p, q] of list) if (at(p) !== at(q)) link(p, q), link(q, p);
    const rings: { v: number[]; y: number; z: number; area: number; right: boolean }[] = [], done = new Set<string>();
    for (const first of next.keys()) {
      if (done.has(first)) continue;
      const ring: number[] = [];
      let here = first, before = '';
      for (;;) {
        done.add(here);
        const to: Point | undefined = next.get(here)!.find((p) => p.key !== before && !done.has(p.key)) ?? next.get(here)!.find((p) => p.key === first && before && before !== first);
        if (!to) break;
        ring.push(to.v);
        if (to.key === first) break;
        (before = here), (here = to.key);
      }
      if (ring.length < 3) continue;
      let area = 0, y = 0, z = 0;
      ring.forEach((p, k) => {
        const q = ring[(k + 1) % ring.length];
        area += pos[p * 3 + 1] * pos[q * 3 + 2] - pos[q * 3 + 1] * pos[p * 3 + 2];
        (y += pos[p * 3 + 1] / ring.length), (z += pos[p * 3 + 2] / ring.length);
      });
      rings.push({ v: ring, y, z, area: area / 2, right: pos[ring[0] * 3] < 0 });
    }
    rings.sort((p, q) => Math.abs(q.area) - Math.abs(p.area));
    const inside = (r: (typeof rings)[number], y: number, z: number) => {
      let is = false;
      for (let k = 0, l = r.v.length - 1; k < r.v.length; l = k++) {
        const ay = pos[r.v[k] * 3 + 1], az = pos[r.v[k] * 3 + 2], by = pos[r.v[l] * 3 + 1], bz = pos[r.v[l] * 3 + 2];
        if (az > z !== bz > z && y < ((by - ay) * (z - az)) / (bz - az) + ay) is = !is;
      }
      return is;
    };
    const closed: typeof rings = [];
    for (const r of rings) {
      if (closed.some((c) => c.right === r.right && inside(c, r.y, r.z))) continue;
      closed.push(r);
      const own = r.v.map(copy), mid = copy(own[0]), out = r.right ? 1 : -1;
      (pos[mid * 3 + 1] = r.y), (pos[mid * 3 + 2] = r.z);
      for (let k = 0; k < nc; k++) col[mid * nc + k] = Math.round(r.v.reduce((s, v) => s + col[v * nc + k], 0) / r.v.length);
      for (const v of [...own, mid]) {
        nor.splice(v * 3, 3, out, 0, 0);
        // (one spot of the picture: the cloth does not run on across the cut)
        if (uv) (uv[v * 2] = uv[own[0] * 2]), (uv[v * 2 + 1] = uv[own[0] * 2 + 1]);
      }
      // seen from the trunk, whichever way the ring was gone round
      own.forEach((v, k) => {
        const w = own[(k + 1) % own.length];
        if (r.area > 0 === out > 0) idx.push(mid, v, w);
        else idx.push(mid, w, v);
      });
    }
  }

  // what is left over of the vertices goes
  const to = new Int32Array(pos.length / 3).fill(-1), from: number[] = [];
  for (const v of idx) if (to[v] < 0) (to[v] = from.length), from.push(v);
  const take = <T extends Float32Array | Uint8Array | Uint16Array>(src: number[], size: number, make: (n: number) => T): T => {
    const o = make(from.length * size);
    from.forEach((v, n) => { for (let k = 0; k < size; k++) o[n * size + k] = src[v * size + k]; });
    return o;
  };
  const channels = a.channels && Object.fromEntries(
    Object.entries(a.channels).map(([name, ch]) => {
      // (the vertices no longer stand in runs of their own: each run is as long as it lasts)
      const mine = from.map((v, n) => [v, n]).filter(([v]) => ch.at.some((s, k) => k % 2 === 0 && v >= s && v < s + ch.at[k + 1])).map(([, n]) => n), at: number[] = [];
      for (const n of mine) if (at.length && at[at.length - 2] + at[at.length - 1] === n) at[at.length - 1]++; else at.push(n, 1);
      return [name, { ...ch, at }];
    }),
  );
  return {
    position: take(pos, 3, (n) => new Float32Array(n)),
    normal: take(nor, 3, (n) => new Float32Array(n)),
    uv: uv && take(uv, 2, (n) => new Float32Array(n)),
    inkId: ink && take(ink, 1, (n) => new Uint8Array(n)),
    color: take(col, nc, (n) => new Uint16Array(n)),
    skinIndex: take(si, 4, (n) => new Uint8Array(n)),
    skinWeight: take(sw, 4, (n) => new Uint8Array(n)),
    index: from.length > 65535 ? Uint32Array.from(idx, (v) => to[v]) : Uint16Array.from(idx, (v) => to[v]),
    shapes: null,
    turns: null,
    tints: null,
    ...(channels ? { channels } : {}),
  };
}
