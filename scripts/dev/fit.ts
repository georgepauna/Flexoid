// Dev tool: where bare skin comes out through what is worn over it, for every part of the library.
//   npx tsx scripts/dev/fit.ts [slot,slot | slot/id | all] [least area in cm², default 0.5] [bodies: usual,small,big,fem,heavy,child] [clips: TPose,Idle,Run,…]
//   npx tsx scripts/dev/fit.ts top 0.5 usual TPose,Run --part 0/4      a quarter of it, to run four side by side
// Each part is put on alone. A point of the skin is through the cloth where the cloth lies within a centimetre under it
// and there is none over it. What is counted is the skin's own area that is out, and where it is worst. A part that
// ends in an open edge has a little of it there in any pose; what is looked for is a strap, a collar or a seat gone under.
import '../../src/node';
import { SkinnedMesh, Vector3 } from 'three';
import { ClipName, Flexoid, FlexoidConfig, listParts, SlotId, SLOTS } from '../../src';

export const BODIES: Record<string, Partial<FlexoidConfig>> = {
  usual: {},
  small: { body: { height: 1.55, shoulders: 0.85, chest: 0.88, waist: 0.85, arms: 0.8, legs: 0.82 } },
  big: { body: { height: 1.98, shoulders: 1.3, chest: 1.3, waist: 1.14, belly: 0.12, arms: 1.5, legs: 1.24 } },
  fem: { frame: 'feminine' },
  heavy: { build: 'heavy' },
  child: { age: 'child' },
};
const CELL = 0.02, REACH = 0.01, OVER = 0.035;

/** Every point of a mesh as it stands now. */
function posed(m: SkinnedMesh): Float32Array {
  const n = m.geometry.getAttribute('position').count, out = new Float32Array(n * 3), v = new Vector3();
  for (let i = 0; i < n; i++) m.getVertexPosition(i, v).toArray(out, i * 3);
  return out;
}

/** The triangles of some meshes as they stand now, found by place. */
class Cloth {
  private at = new Map<number, number[]>();
  private T: number[] = [];
  private key = (x: number, y: number, z: number) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
  constructor(meshes: SkinnedMesh[]) {
    const v = [new Vector3(), new Vector3(), new Vector3()];
    for (const m of meshes) {
      const ix = m.geometry.index!, P = posed(m);
      for (let i = 0; i < ix.count; i += 3) {
        for (let k = 0; k < 3; k++) v[k].fromArray(P, ix.getX(i + k) * 3);
        const t = this.T.length;
        for (const p of v) this.T.push(p.x, p.y, p.z);
        const lo = (k: 'x' | 'y' | 'z') => Math.floor(Math.min(v[0][k], v[1][k], v[2][k]) / CELL), hi = (k: 'x' | 'y' | 'z') => Math.floor(Math.max(v[0][k], v[1][k], v[2][k]) / CELL);
        for (let x = lo('x'); x <= hi('x'); x++) for (let y = lo('y'); y <= hi('y'); y++) for (let z = lo('z'); z <= hi('z'); z++) {
          const key = this.key(x, y, z), l = this.at.get(key);
          l ? l.push(t) : this.at.set(key, [t]);
        }
      }
    }
  }
  /** How far along a direction the first of them is, up to `far` (or `far` itself). */
  hit(o: Vector3, d: Vector3, far: number): number {
    let best = far, last = -1;
    const steps = Math.ceil(far / (CELL / 4));
    for (let s = 0; s <= steps; s++) {
      const r = (far * s) / steps, key = this.key(Math.floor((o.x + d.x * r) / CELL), Math.floor((o.y + d.y * r) / CELL), Math.floor((o.z + d.z * r) / CELL));
      if (key === last) continue;
      last = key;
      for (const t of this.at.get(key) ?? []) {
        const T = this.T;
        const ax = T[t + 3] - T[t], ay = T[t + 4] - T[t + 1], az = T[t + 5] - T[t + 2], bx = T[t + 6] - T[t], by = T[t + 7] - T[t + 1], bz = T[t + 8] - T[t + 2];
        const px = d.y * bz - d.z * by, py = d.z * bx - d.x * bz, pz = d.x * by - d.y * bx, det = ax * px + ay * py + az * pz;
        if (Math.abs(det) < 1e-14) continue;
        const sx = o.x - T[t], sy = o.y - T[t + 1], sz = o.z - T[t + 2], u = (sx * px + sy * py + sz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, w = (d.x * qx + d.y * qy + d.z * qz) / det;
        if (w < 0 || u + w > 1) continue;
        const r = (bx * qx + by * qy + bz * qz) / det;
        if (r >= 0 && r < best) best = r;
      }
    }
    return best;
  }
}

/** The triangles of the skin that lie by the cloth in the T-pose, mesh by mesh (kept from one call to the next): an arm that swings against a chest is through nothing. */
export type Beside = Map<SkinnedMesh, Uint8Array>;

/** How much of the skin of a figure is out through the meshes given (cm²), as it stands now, and where it is worst. The first call for a `beside` is made in the T-pose. */
export function skinOut(f: Flexoid, over: SkinnedMesh[], beside: Beside = new Map()): { area: number; deep: number; at: Vector3 } {
  const cloth = new Cloth(over), out = { area: 0, deep: 0, at: new Vector3() };
  const v = [new Vector3(), new Vector3(), new Vector3()], n = new Vector3(), e = new Vector3(), c = new Vector3(), back = new Vector3();
  for (const m of f.getMeshes('body')) {
    if (!/skin$/.test(m.name)) continue;
    const ix = m.geometry.index!, P = posed(m), first = !beside.has(m), by = beside.get(m) ?? new Uint8Array(ix.count / 3);
    beside.set(m, by);
    for (let i = 0; i < ix.count; i += 3) {
      if (!first && !by[i / 3]) continue;
      for (let k = 0; k < 3; k++) v[k].fromArray(P, ix.getX(i + k) * 3);
      n.crossVectors(c.subVectors(v[1], v[0]), e.subVectors(v[2], v[0]));
      const a = n.length() / 2;
      if (a < 1e-9) continue;
      n.divideScalar(2 * a);
      c.copy(v[0]).add(v[1]).add(v[2]).divideScalar(3);
      back.copy(n).negate();
      if (first && Math.min(cloth.hit(c, back, 0.02), cloth.hit(c, n, 0.02)) < 0.02) by[i / 3] = 1;
      const under = cloth.hit(c, back, REACH);
      if (under >= REACH || under < 2e-4 || cloth.hit(c, n, OVER) < OVER) continue;
      out.area += a * 1e4;
      if (under > out.deep) (out.deep = under), out.at.copy(c);
    }
  }
  return out;
}

if (/fit\.ts$/.test(process.argv[1] ?? '')) {
  const args = process.argv.slice(2), pi = args.indexOf('--part'), [pa, pb] = pi < 0 ? [0, 1] : args.splice(pi, 2)[1].split('/').map(Number);
  const [what = 'all', least = '0.5', bodies = 'usual', clips = 'TPose,Run'] = args, [slots, id] = what.split('/');
  const todo = (what === 'all' ? [...SLOTS] : slots.split(',')).flatMap((s) => listParts(s as SlotId).filter((p) => p.id !== 'none' && (!id || p.id === id)).map((p) => [s as SlotId, p.id] as const));
  todo.forEach(([slot, part], i) => {
    if (i % pb !== pa) return;
    for (const b of bodies.split(',')) {
      const f = new Flexoid({ ...BODIES[b], parts: { [slot]: part } });
      const beside: Beside = new Map(), worst = { area: 0, deep: 0, at: new Vector3(), clip: '' };
      for (const clip of clips.split(',')) {
        for (const t of clip === 'TPose' ? [0] : [0.1, 0.45]) {
          f.play(clip as ClipName, { fade: 0 });
          f.mixer.setTime(t * f.getClip(clip as ClipName).duration);
          f.object.updateMatrixWorld(true);
          const r = skinOut(f, f.getMeshes(slot), beside);
          if (r.area > worst.area) Object.assign(worst, r, { clip });
        }
      }
      if (worst.area >= +least) console.log(`${worst.area.toFixed(1).padStart(6)} cm²  ${(worst.deep * 1000).toFixed(1).padStart(4)} mm  ${slot}/${part}  ${b} ${worst.clip}  x ${worst.at.x.toFixed(2)} y ${worst.at.y.toFixed(2)} z ${worst.at.z.toFixed(2)}`);
      f.dispose();
    }
  });
}
