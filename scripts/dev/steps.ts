import '../../src/node';
import { Vector3 } from 'three';
import { CLIP_INFO, Flexoid, Locomotion, Planter, stairsGround, stairsSlope, type Stairs } from '../../src';
for (const [told, run, treads] of [[true, 0.3, 1], [false, 0.3, 1], [false, 1.3, 0]] as const) for (const way of [1, -1]) for (const clip of ['Idle', 'Walk', 'Run'] as const) {
  // up: along the flight; down: the flight turned round, begun at its top
  const s: Stairs = { kind: 'stairs', origin: new Vector3(0, 0, way > 0 ? 1 : 1 + run * Math.round(12 / run)), dir: new Vector3(0, 0, way), rise: 0.18, run, count: Math.round(12 / run), width: 2 };
  const top = s.count * 0.18, end = s.origin.z + way * s.count * run, past = (z: number) => (z - end) * way >= 0;
  const ground = (x: number, z: number) => (past(z) ? top : Math.max(0, stairsGround(s, x, z)));
  const f = new Flexoid(JSON.parse(process.env.WHO ?? '{}'), { faceResolution: 64 }), feet = new Planter(f, { ground }), root = f.object.position, K = f.rig.K, p = new Vector3(), go = new Locomotion(f), per = clip === 'Run' ? 2 * treads : treads, full = CLIP_INFO[clip].speed ?? 0;
  if (treads && full) go.stride = (2 * run * per) / (full * CLIP_INFO[clip].duration);
  const v = full * go.stride;
  // (over single steps the body goes up in a ramp of a stride's length about each edge, as a capsule that is smoothed does)
  const high = (z: number) => { let a = 0; for (let k = -10; k <= 10; k++) a += ground(0, z + k * 0.035) / 21; return a; };
  if (told) feet.stairs = s;
  root.z = clip === 'Idle' ? 5.1 : 2.4;
  let held = 0, late = 0, longest = 0, worst = 0, at = 0, sum = 0, n = 0, over = 0; const y: number[] = [];
  for (let i = 0; i < 420 && root.z < 11.5; i++) {
    root.z += go.update(1 / 60, v) / 60; root.y = run > 1 ? high(root.z) : stairsSlope(s, 0, root.z);
    f.update(1 / 60); feet.update(1 / 60); f.object.updateMatrixWorld(true);
    if (i < 90) continue;
    if (process.argv[2] === `${told ? 'told' : run > 1 ? 'single' : 'plain'}${way}${clip}` && i >= +process.argv[3] && i < +process.argv[3] + 22) console.log(i, ...(feet as any).feet.map((o: any) => { const t = o.toes.getWorldPosition(new Vector3()), c = (q: number) => (q * 100).toFixed(1).padStart(6); return `${o.down ? o.pivot.padEnd(4) : '-   '} ball ${c(t.y - ground(t.x, t.z) - f.rig.joints.LeftToes.y * K)} heel ${c(o.heelAt.y - ground(o.heelAt.x, o.heelAt.z))} lift ${c(o.lift)} push ${o.push.toFixed(2)} z ${c(((t.z - s.origin.z) * way) % run)}${c(((o.heelAt.z - s.origin.z) * way) % run)} off ${c(o.off.z)} |`; }), 'sink', (feet.sink * 100).toFixed(1));
    y.push(f.getBone('Hips').getWorldPosition(p).y - root.y);
    for (const o of (feet as any).feet) if (o.down) { held++; if (!feet.contacts.includes(o.contact)) { late++; o.gap = (o.gap ?? 0) + 1; longest = Math.max(longest, o.gap); } else o.gap = 0; } else o.gap = 0;
    for (const c of feet.contacts) {
      const o = (feet as any).feet[c.bone === 'LeftFoot' ? 0 : 1], b = o.toes.getWorldPosition(p), at0 = c.at as Vector3;
      const off = c.part === 'ball' ? Math.abs(b.y - ground(at0.x, at0.z) - f.rig.joints.LeftToes.y * K) : Math.abs(o.heelAt.y - ground(at0.x, at0.z));
      sum += off; n++; if (off > 0.02) over++;
      if (off > worst) (worst = off), (at = i);
    }
  }
  let a = 0; for (let i = 1; i < y.length - 1; i++) a = Math.max(a, Math.abs(y[i + 1] - 2 * y[i] + y[i - 1]) * 3600);
  console.log(told ? 'told ' : run > 1 ? 'single' : 'plain', way > 0 ? 'up  ' : 'down', clip.padEnd(5), `worst ${(worst * 100).toFixed(1)} cm (${at}), mean ${((sum / n) * 100).toFixed(1)}, over 2 cm ${over} of ${n}, on its way ${late} of ${held}, at most ${longest} frames; hips ${((Math.max(...y) - Math.min(...y)) * 100).toFixed(1)} cm, ${a.toFixed(0)} m/s2`);
}
