// Dev tool: where what is worn under comes through what is worn over it, round the hips, at moments of a clip.
//   npx tsx scripts/dev/through.ts parka/cargo [Run,Walk,Idle] [body as JSON] [times as fractions of the clip, default 8 of them]
// Rays go in at the trunk from all round, from 6 cm over the hip joints down to the hem of the top. Where one meets
// the trousers (or the skin) before the top that should cover it, that is counted, with how deep the top lies under
// (reference centimetres) and where: the angle round the body (0 the left, 90 the front, 270 the back) and the height
// under the hip joints. A top that ends above a ray covers nothing there and is not counted, nor is what stands more
// than 6 cm outside the cloth (a knee lifted in front of the body) or the arms.
import '../../src/node';
import { BufferAttribute, BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, SkinnedMesh, Vector3 } from 'three';
import { ClipName, Flexoid } from '../../src';

export interface Through {
  /** Rays that met the top, and those of them that met what is under it first. */
  rays: number;
  count: number;
  /** The same count by the side of the body: front, right, back, left. */
  by: [number, number, number, number];
  /** The deepest, in reference metres, and where. */
  worst: number;
  where: string;
}

const ARM = /Shoulder|Arm|Hand|Thumb|Index|Middle|Ring|Little/;
const mat = new MeshBasicMaterial({ side: DoubleSide });
const v = new Vector3();
/**
 * The meshes of a slot as they stand now, skinned, as plain meshes a ray can be sent at: what is between `lo` and `hi`
 * of it, without the arms and hands, which hang and swing outside everything at this height.
 */
function posed(f: Flexoid, slot: 'top' | 'bottom' | 'body', lo: number, hi: number): Mesh[] {
  return f.getMeshes(slot).filter((m) => !/_ink$/.test(m.name)).map((m) => {
    const sm = m as SkinnedMesh, src = m.geometry, n = src.getAttribute('position').count, at = new Float32Array(n * 3), out = new Uint8Array(n);
    const bone = src.getAttribute('skinIndex'), weight = src.getAttribute('skinWeight');
    for (let i = 0; i < n; i++) {
      sm.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).toArray(at, i * 3);
      let arm = 0;
      for (let k = 0; k < 4; k++) if (ARM.test(sm.skeleton.bones[bone.getComponent(i, k)].name)) arm += weight.getComponent(i, k);
      out[i] = arm > 0.5 || v.y < lo || v.y > hi ? 1 : 0;
    }
    const index: number[] = [], from = src.index!;
    for (let i = 0; i < from.count; i += 3) {
      const a = from.getX(i), b = from.getX(i + 1), c = from.getX(i + 2);
      if (!(out[a] && out[b] && out[c])) index.push(a, b, c);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(at, 3));
    g.setIndex(index);
    return new Mesh(g, mat);
  });
}

const ray = new Raycaster();
const first = (meshes: Mesh[]): number => meshes.reduce((d, m) => Math.min(d, ray.intersectObject(m, false)[0]?.distance ?? Infinity), Infinity);
/** The top of `f` and what is under it round the hips, as it stands now, and a ray in at them: from `a` degrees round the body, `y` over the hip joints. */
function hipsOf(f: Flexoid) {
  const K = f.rig.K;
  f.object.updateMatrixWorld(true);
  // between the hip joints, wherever the clip has them
  const hips = f.getBone('LeftUpperLeg').getWorldPosition(new Vector3()).add(f.getBone('RightUpperLeg').getWorldPosition(new Vector3())).multiplyScalar(0.5);
  const lo = hips.y - 0.34 * K, hi = hips.y + 0.1 * K;
  const over = posed(f, 'top', lo, hi), under = [...posed(f, 'bottom', lo, hi), ...posed(f, 'body', lo, hi)];
  return {
    over,
    under,
    aim(a: number, y: number): void {
      const dir = new Vector3(-Math.cos((a * Math.PI) / 180), 0, -Math.sin((a * Math.PI) / 180));
      ray.set(new Vector3(hips.x, hips.y + y * K, hips.z).addScaledVector(dir, -0.6 * K), dir);
      ray.far = 0.6 * K;
    },
    done: () => [...over, ...under].forEach((m) => m.geometry.dispose()),
  };
}

/** What of the trousers and the skin comes through the top of `f` round the hips, at these fractions of a clip. `step`: degrees between rays. */
export function through(f: Flexoid, clip: ClipName, times: number[], step = 5): Through {
  const K = f.rig.K, length = f.getClip(clip).duration;
  const out: Through = { rays: 0, count: 0, by: [0, 0, 0, 0], worst: 0, where: '' };
  for (const u of times) {
    f.play(clip, { fade: 0 });
    f.mixer.setTime(u * length);
    const h = hipsOf(f);
    for (let y = 0.06; y >= -0.3; y -= 0.01) {
      for (let a = 0; a < 360; a += step) {
        h.aim(a, y);
        const dOver = first(h.over);
        if (dOver === Infinity) continue;
        out.rays++;
        const deep = (dOver - first(h.under)) / K;
        // (a knee lifted in front of the body is not through anything: only what is just outside the cloth counts)
        if (deep <= 0.0005 || deep > 0.06) continue;
        out.count++;
        out.by[Math.floor(((a + 315) % 360) / 90)]++;
        if (deep > out.worst) (out.worst = deep), (out.where = `${a}° round, ${(-y * 100).toFixed(0)} cm under the hip joints, at ${u.toFixed(2)} of the clip`);
      }
    }
    h.done();
  }
  return out;
}

/**
 * How far the top of `f` stands off what is under it round the hips, as `f` stands now: the least and the most, in
 * reference metres, over these heights from the hip joints and these angles round the body (0 the left, 90 the front).
 */
export function standoff(f: Flexoid, heights: number[], angles: number[]): [number, number] {
  const h = hipsOf(f);
  let least = Infinity, most = -Infinity;
  for (const y of heights) {
    for (const a of angles) {
      h.aim(a, y);
      const off = (first(h.under) - first(h.over)) / f.rig.K;
      if (Number.isFinite(off)) (least = Math.min(least, off)), (most = Math.max(most, off));
    }
  }
  h.done();
  return [least, most];
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/dev/through.ts')) {
  const [top = 'parka', bottom = 'cargo'] = (process.argv[2] ?? '').split('/');
  const clips = (process.argv[3] ?? 'Run,Walk,Idle').split(',') as ClipName[];
  const body = process.argv[4] ? JSON.parse(process.argv[4]) : {};
  const times = process.argv[5] ? process.argv[5].split(',').map(Number) : [0, 1, 2, 3, 4, 5, 6, 7].map((i) => i / 8);
  const f = new Flexoid({ body, parts: { top, bottom: bottom === 'none' ? null : bottom } }, { faceResolution: 64 });
  for (const clip of clips) {
    const t = through(f, clip, times);
    console.log(`${top} over ${bottom}, ${clip.padEnd(6)} ${t.count ? `through at ${t.count} of ${t.rays} rays (${((100 * t.count) / t.rays).toFixed(1)}%), deepest ${(t.worst * 100).toFixed(1)} cm: ${t.where}; front ${t.by[0]}, right ${t.by[1]}, back ${t.by[2]}, left ${t.by[3]}` : `nothing through (${t.rays} rays)`}`);
  }
}
