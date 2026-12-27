import '../../src/node';
import { Vector3, SkinnedMesh } from 'three';
import { Flexoid, limiting, strains } from '../../src/index';
// many settings in one go: _tmp-try.ts Clip t asked|held '{"a":[..],..}' ...  or a grid from TRY='{"r":[..],"w":[..]}'
const [clip, when, how, ...sets] = process.argv.slice(2), v = new Vector3();
let list: any[] = sets.map((s) => JSON.parse(s));
if (process.env.TRY) { list = [{}]; for (const [k, vs] of Object.entries(JSON.parse(process.env.TRY)) as any) list = list.flatMap((o) => vs.map((x: any) => ({ ...o, [k]: x }))); }
limiting.on = how !== 'asked';
const only = process.env.BONES ? new RegExp(process.env.BONES) : /./;
const rows: [number, string][] = [];
for (const tu of list) {
  const T = (globalThis as any).TU; for (const k of Object.keys(T)) delete T[k]; Object.assign(T, tu);
  const f = new Flexoid({ parts: { top: 'tshirt', bottom: 'jeans' } } as any, { faceResolution: 64 });
  let out = '', score = 0;
  for (const t of when.split(',').map(Number)) {
    f.play(clip as any, { fade: 0, at: t } as any); f.update(0); f.object.updateMatrixWorld(true);
    const low = new Map<string, number>();
    f.object.traverse((o: any) => {
      if (!(o instanceof SkinnedMesh) || !o.visible) return;
      const p = o.geometry.getAttribute('position'), si = o.geometry.getAttribute('skinIndex'), sw = o.geometry.getAttribute('skinWeight');
      for (let k = 0; k < p.count; k++) {
        let b = 0; for (let j = 1; j < 4; j++) if (sw.getComponent(k, j) > sw.getComponent(k, b)) b = j;
        const n = o.skeleton.bones[si.getComponent(k, b)].name; if (!only.test(n)) continue;
        o.getVertexPosition(k, v); o.localToWorld(v); if (v.y < (low.get(n) ?? 9)) low.set(n, v.y);
      }
    });
    const s = strains((b) => f.getBone(b).quaternion).filter((x) => x.over > 1).sort((a, b) => b.over - a.over);
    const l = [...low].sort((x, y) => x[1] - y[1]);
    const lo = l[0][1] * 100, spread = process.env.FLAT ? Math.max(...l.map((x) => x[1])) * 100 : 0;
    score += Math.max(0, ...s.map((x) => x.over)) + 3 * Math.max(0, -lo - 0.5) + spread;
    out += `  ${t}: ${s.map((x) => `${x.joint} ${x.what} ${x.over.toFixed(0)}`).join(', ') || 'within'} | ${l.slice(0, 3).map(([n, y]) => `${n} ${(y * 100).toFixed(1)}`).join(' ')}${spread ? ` (highest ${spread.toFixed(1)})` : ''}`;
  }
  rows.push([score, `${score.toFixed(1)} ${JSON.stringify(tu)}${out}`]);
}
for (const r of rows.sort((a, b) => a[0] - b[0]).slice(0, Number(process.env.TOP ?? 14))) console.log(r[1]);
