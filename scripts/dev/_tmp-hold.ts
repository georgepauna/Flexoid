import '../../src/node';
import { Vector3, SkinnedMesh } from 'three';
import { CLIP_INFO, Flexoid } from '../../src';
for (const name of process.argv.slice(2)) for (const body of [{}, { height: 1.52 }, { height: 1.95 }]) {
  const f = new Flexoid({ body } as never, { faceResolution: 64 }), K = f.rig.K, info = CLIP_INFO[name as never] as any;
  const a = f.play(name as never, { fade: 0 }), d = info.duration, h = (info.heading ?? 0) * Math.PI / 180, T = info.travels ?? d;
  const meshes: SkinnedMesh[] = []; f.object.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh) meshes.push(o as SkinnedMesh); });
  const out: string[] = []; let deep = 0, at = 0;
  const held: Record<string, { from: number; p: Vector3; slip: number }> = {};
  for (let t = 0; t <= d + 1e-6; t += 1 / 60) {
    a.time = Math.min(t, d - 1e-4); f.update(0); f.object.updateMatrixWorld(true);
    const way = (info.speed ?? 0) * Math.min(t, T), root = new Vector3(Math.sin(h) * way, 0, Math.cos(h) * way);
    for (const s of ['Left', 'Right']) {
      const p = f.getBone((s + 'Toes') as never).getWorldPosition(new Vector3()).multiplyScalar(1 / K), low = p.y < 0.052;
      p.add(root); p.y = 0;
      if (low) { held[s] ??= { from: t, p, slip: 0 }; held[s].slip = Math.max(held[s].slip, held[s].p.distanceTo(p)); }
      if ((!low || t >= d - 1 / 60) && held[s]) { out.push(`${s[0]} ${held[s].from.toFixed(2)}-${t.toFixed(2)}: ${(held[s].slip * 100).toFixed(1)}`); delete held[s]; }
    }
    if (body.height === undefined && Math.round(t * 60) % 2 === 0) { const v = new Vector3(); for (const m of meshes) { const n = m.geometry.attributes.position.count; for (let i = 0; i < n; i += 3) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); if (v.y < deep) (deep = v.y), (at = t); } } }
  }
  console.log(`${name.padEnd(16)} ${String((body as any).height ?? '1.75').padEnd(5)} slides cm: ${out.join('  ')}   lowest ${(deep * 100).toFixed(1)} cm @${at.toFixed(2)}`);
}
