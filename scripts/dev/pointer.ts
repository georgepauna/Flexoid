// How far the shoulder-to-hand line (or the barrel) is from what a `Pointer` was asked, at the moment of launch, over gaits.
import '../../src/node';
import { Quaternion, Vector3 } from 'three';
import { CLIP_INFO, Flexoid, Locomotion } from '../../src';
import { aimWay, Pointer } from '../../src/world/aim';
const D = Math.PI / 180, dir = (y: number, p: number) => new Vector3(Math.sin(y * D) * Math.cos(p * D), Math.sin(p * D), Math.cos(y * D) * Math.cos(p * D));
for (const clip of (process.argv[2] ?? 'AimGun,AimCrossbow,ShootCrossbow,Cast,WandCast,Channel').split(',') as any[]) for (const gait of [null, 'Walk', 'Run', 'PaceLeft','RunRight'] as any[]) {
  const row: string[] = [];
  for (const [y, p] of [[0, 0], [0, 35], [0, -50], [0, 45], [0, -60], [30, 0], [-30, 0], [30, 30], [-30, -40]]) for (const point of [false, true]) {
    const f = new Flexoid({}, { faceResolution: 64 }), aim = new Pointer(f), way = aimWay(clip)!;
    if (gait) f.play(gait, { fade: 0, loop: true }), f.gesture(clip, { fade: 0, ...(process.argv[3] ? { part: process.argv[3] } : {}) } as any);
    else f.play(clip, { fade: 0 });
    if (point) aim.at = dir(y, p).multiplyScalar(4).add(new Vector3(0, 1.4, 0));
    else (aim.on = true), (aim.yaw = y), (aim.pitch = p);
    const pre = ({ ShootCrossbow: 'AimCrossbow', FireGun: 'AimGun' } as any)[clip];
    if (pre) { if (gait) f.gesture(pre, { fade: 0 }); else f.play(pre, { fade: 0 }); for (let i = 0; i < 40; i++) f.update(1 / 60), aim.update(1 / 60); if (gait) f.gesture(clip, { fade: 0 }); else f.play(clip, { fade: 0 }); }
    const m = (CLIP_INFO[clip as 'Walk'].marks ?? []).find((m) => m.kind === 'launch'), until = m?.t || 1.5;
    let was = new Quaternion(), fast = 0;
    const v = new Vector3(), w = new Vector3(), info: any = CLIP_INFO[clip as 'Walk'];
    let t = 0;
    for (; t < until - 1e-6; t += 1 / 60) { f.update(1 / 60); aim.update(1 / 60); }
    f.object.updateMatrixWorld(true);
    const s = way === 'both' ? 'R' : way;
    if (way === 'barrel') f.grips.R.getWorldPosition(v), w.set(0, 0, 1).transformDirection(f.grips.R.matrixWorld);
    else if (way === 'both') { for (const S of ['Left', 'Right'] as const) w.add(f.getBone(`${S}Hand`).getWorldPosition(new Vector3()).sub(f.getBone(`${S}UpperArm`).getWorldPosition(v)).normalize()); w.normalize(); f.getBone('LeftUpperArm').getWorldPosition(v).lerp(f.getBone('RightUpperArm').getWorldPosition(new Vector3()), 0.5); }
    else f.getBone(s === 'L' ? 'LeftUpperArm' : 'RightUpperArm').getWorldPosition(v), f.getBone(s === 'L' ? 'LeftHand' : 'RightHand').getWorldPosition(w).sub(v).normalize();
    const want = point ? aim.at!.clone().sub(v).normalize() : dir(y, p), yaw = (a: Vector3) => Math.atan2(a.x, a.z) / D, pit = (a: Vector3) => Math.asin(a.y) / D;
    row.push(point ? `(${(w.angleTo(want) / D).toFixed(1)})` : `${y}/${p}: ${(w.angleTo(want) / D).toFixed(1)} [${(yaw(w) - yaw(want)).toFixed(0)} ${(pit(w) - pit(want)).toFixed(0)}]${aim.short > 0.5 ? ' short ' + aim.short.toFixed(0) : ''}`);
  }
  console.log(String(clip).padEnd(13), String(gait ?? '-').padEnd(10), row.join('  '));
}
