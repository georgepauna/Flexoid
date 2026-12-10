// Dev tool: how much of the trousers shows from behind through a top that hangs over them, in a game build beside the
// full build of the same flexoid, at moments of a clip.
//   npx tsx scripts/dev/seen.ts parka/cargo [Run,Sprint,Walk] [body as JSON] [levels, default 1,2,3]
// The figure is drawn into a depth buffer from behind and from behind either shoulder (2 mm a pixel, no perspective),
// at eight moments of each clip. A pixel counts where the nearest thing is trousers that stand behind the top's skirt
// as the figure is built (over the top's hem, under the belt line). What the full build shows is seen under a hem
// that a stride lifts, and is the measure for the rest; a game build that shows more has its top thinned to somewhere
// else than its trousers. `through.ts` asks the same of the full build alone, with rays, all round.
// The game build's one mesh does not say which part a triangle is of, so the top is built red and the trousers blue.
import '../../src/node';
import { SkinnedMesh, Vector3 } from 'three';
import { ClipName, Flexoid, FlexoidConfig } from '../../src';

const [pair = 'parka/cargo', clipList = 'Run,Sprint,Walk', bodyJson = '{}', levelList = '1,2,3'] = process.argv.slice(2);
const [top, bottom] = pair.split('/');
const clips = clipList.split(',') as ClipName[], levels = ['full', ...levelList.split(',')];
const ARM = /Shoulder|Arm|Hand|Thumb|Index|Middle|Ring|Little/;
const PX = 0.002, YAWS = [180, 120, 240], MOMENTS = 8;
const v = new Vector3();

// every channel of the top red, of the trousers blue, and of whatever else is worn grey
const plain: FlexoidConfig = { body: JSON.parse(bodyJson), parts: { top, bottom } };
const first = new Flexoid(plain);
const parts: Record<string, { id: string; colors: Record<string, string> }> = { top: { id: top, colors: {} }, bottom: { id: bottom, colors: {} } };
first.object.traverse((o) => {
  const [slot, channel] = o.name.split('_');
  if ((o as SkinnedMesh).isSkinnedMesh && parts[slot] && channel) parts[slot].colors[channel] = slot === 'top' ? '#ff0000' : '#0000ff';
});
first.dispose();
const config: FlexoidConfig = { ...plain, parts };

let ref: Float32Array[] = [];
for (const level of levels) {
  const f = level === 'full' ? new Flexoid(config) : new Flexoid(config, { game: { lod: +level as 1, face: false } });
  const K = f.rig.K, hip = f.rig.dims.hipY * K;
  // every triangle of every mesh, its corners in one list of points, and what it is of: 2 the top, 1 the trousers, 0 anything else
  const meshes: SkinnedMesh[] = [];
  f.object.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh && o.visible && !/_ink$/.test(o.name)) meshes.push(o as SkinnedMesh); });
  const rest: number[] = [], arm: number[] = [], tri: number[] = [], kind: number[] = [];
  for (const m of meshes) {
    const g = m.geometry, p = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), col = g.getAttribute('color'), ix = g.index!, base = rest.length / 3;
    for (let i = 0; i < p.count; i++) {
      rest.push(p.getX(i), p.getY(i), p.getZ(i));
      let a = 0;
      for (let k = 0; k < 4; k++) if (ARM.test(m.skeleton.bones[si.getComponent(i, k)].name)) a += sw.getComponent(i, k);
      arm.push(a > 0.5 ? 1 : 0);
    }
    const slot = m.name.split('_')[0];
    const of = (i: number) => {
      if (level === 'full') return slot === 'top' ? 2 : slot === 'bottom' ? 1 : 0;
      const r = col.getX(i), g2 = col.getY(i), b = col.getZ(i);
      return r > 4 * Math.max(g2, b) + 0.02 ? 2 : b > 4 * Math.max(r, g2) + 0.02 ? 1 : 0;
    };
    for (let t = 0; t < ix.count; t += 3) {
      const a = ix.getX(t), b = ix.getX(t + 1), c = ix.getX(t + 2);
      tri.push(base + a, base + b, base + c);
      kind.push(Math.max(of(a), of(b), of(c)));
    }
  }
  const nv = rest.length / 3, nt = kind.length;
  // the hem: the lowest the top goes, its sleeves aside
  let hem = Infinity;
  for (let t = 0; t < nt; t++) if (kind[t] === 2) for (let k = 0; k < 3; k++) { const i = tri[t * 3 + k]; if (!arm[i] && rest[i * 3 + 1] < hem) hem = rest[i * 3 + 1]; }
  const lo = hem + 0.01 * K, hi = hip + 0.12 * K;
  const W = Math.ceil((0.8 * K) / PX), H = Math.ceil((0.5 * K) / PX), x0 = -0.4 * K, y0 = hip - 0.3 * K;
  const depth = new Float32Array(W * H), seen = new Uint8Array(W * H), cloth = new Float32Array(W * H), P = new Float32Array(nv * 3), at = new Float32Array(nv * 3);
  /** Draws the figure as `from` has it, seen from `yaw` (180: from behind): how many pixels show trousers that stood behind the top's skirt. */
  const look = (from: Float32Array, yaw: number): number => {
    const c = Math.cos(((yaw - 180) * Math.PI) / 180), s = Math.sin(((yaw - 180) * Math.PI) / 180);
    for (let i = 0; i < nv; i++) {
      P[i * 3] = (c * from[i * 3] + s * from[i * 3 + 2] - x0) / PX;
      P[i * 3 + 1] = (from[i * 3 + 1] - y0) / PX;
      P[i * 3 + 2] = -s * from[i * 3] + c * from[i * 3 + 2];
    }
    depth.fill(Infinity);
    cloth.fill(Infinity);
    seen.fill(0);
    for (let t = 0; t < nt; t++) {
      const a = tri[t * 3], b = tri[t * 3 + 1], d = tri[t * 3 + 2];
      const ax = P[a * 3], ay = P[a * 3 + 1], bx = P[b * 3], by = P[b * 3 + 1], dx = P[d * 3], dy = P[d * 3 + 1];
      const X0 = Math.max(0, Math.ceil(Math.min(ax, bx, dx) - 0.5)), X1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, dx) - 0.5));
      const Y0 = Math.max(0, Math.ceil(Math.min(ay, by, dy) - 0.5)), Y1 = Math.min(H - 1, Math.floor(Math.max(ay, by, dy) - 0.5));
      const det = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
      if (X0 > X1 || Y0 > Y1 || Math.abs(det) < 1e-9) continue;
      const under = kind[t] === 1 && !arm[a] && !arm[b] && !arm[d];
      for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
        const px = x + 0.5 - ax, py = y + 0.5 - ay, g = (px * (dy - ay) - py * (dx - ax)) / det, h = ((bx - ax) * py - (by - ay) * px) / det;
        if (g < 0 || h < 0 || g + h > 1) continue;
        const z = P[a * 3 + 2] + g * (P[b * 3 + 2] - P[a * 3 + 2]) + h * (P[d * 3 + 2] - P[a * 3 + 2]), o = y * W + x;
        if (kind[t] === 2 && z < cloth[o]) cloth[o] = z;
        if (z >= depth[o]) continue;
        depth[o] = z;
        const height = rest[a * 3 + 1] + g * (rest[b * 3 + 1] - rest[a * 3 + 1]) + h * (rest[d * 3 + 1] - rest[a * 3 + 1]);
        seen[o] = under && height > lo && height < hi ? 1 : 0;
      }
    }
    let count = 0;
    for (let i = 0; i < W * H; i++) count += seen[i];
    return count;
  };
  const pose = () => {
    f.object.updateMatrixWorld(true);
    let o = 0;
    for (const m of meshes) for (let i = 0, n = m.geometry.getAttribute('position').count; i < n; i++, o++) m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld).toArray(at, o * 3);
  };
  const cm2 = (px: number) => (px * PX * PX * 1e4) / (K * K);
  let total = 0, views = 0, worst = 0, where = '', frame = 0, inside = 0, pixels = 0;
  for (const clip of clips) {
    const length = f.getClip(clip).duration;
    f.play(clip, { fade: 0 });
    for (let u = 0; u < MOMENTS; u++, frame++) {
      const time = ((u + 0.5) / MOMENTS) * length;
      f.mixer.setTime(time);
      pose();
      for (const yaw of YAWS) {
        const px = look(at, yaw);
        total += px;
        views++;
        if (px > worst) { worst = px; where = `${clip} at ${time.toFixed(2)} s from ${yaw}°`; }
        if (yaw !== 180) continue;
        // how far inside its full form the top's skirt stands, between the hem and the hip joints
        if (level === 'full') ref[frame] = cloth.slice();
        else for (let y = Math.round((hem - y0) / PX); y < Math.round((hip - y0) / PX); y++) for (let x = 0; x < W; x++) {
          const o = y * W + x;
          if (isFinite(cloth[o]) && isFinite(ref[frame][o])) { inside += cloth[o] - ref[frame][o]; pixels++; }
        }
      }
    }
  }
  const tris = level === 'full' ? nt : f.stats().triangles;
  console.log(`${top} over ${bottom}, ${level === 'full' ? 'full   ' : 'level ' + level} ${String(tris).padStart(6)} triangles: ${cm2(total / views).toFixed(2).padStart(6)} cm² of the trousers shows in a view (${views} views), most ${cm2(worst).toFixed(1).padStart(5)} (${where})${level === 'full' ? '' : `; the skirt stands ${((inside / pixels / K) * 100).toFixed(2)} cm inside its full form`}`);
  f.dispose();
}
