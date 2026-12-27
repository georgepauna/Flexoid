import '../../src/node';
import { Vector3 } from 'three';
import { Flexoid, reachTo } from '../../src';
const f = new Flexoid({}, { faceResolution: 64 }), p = new Vector3(), S = new Vector3(); let worst = 0, n = 0, far = 0; const bad: string[] = [];
for (const clip of ['Idle', 'Walk', 'Run', 'Lie', 'Crouch'] as const) for (const hand of ['L', 'R'] as const) for (let x = -0.6; x <= 0.61; x += 0.2) for (let y = 0.1; y < 2; y += 0.2) for (let z = 0; z < 0.8; z += 0.2) {
  f.play(clip, { fade: 0 }); f.update(0.3); f.object.updateMatrixWorld(true);
  const side = hand === 'L' ? 1 : -1, name = hand === 'L' ? 'Left' : 'Right';
  f.getBone(`${name}UpperArm`).getWorldPosition(S);
  const len = f.getBone(`${name}LowerArm`).getWorldPosition(new Vector3()).distanceTo(S) + f.getBone(`${name}Hand`).getWorldPosition(p).distanceTo(f.getBone(`${name}LowerArm`).getWorldPosition(new Vector3()));
  const to = new Vector3(x, y, z); if (to.distanceTo(S) > len * 0.99 || to.distanceTo(S) < len * 0.4 || x * side < -0.15 || (clip !== 'Lie' && z < 0.15)) continue;
  reachTo(f, hand, to, 1, { wrist: true }); f.object.updateMatrixWorld(true);
  const d = f.getBone(`${name}Hand`).getWorldPosition(p).distanceTo(to); n++; if (d > 0.02) far++, bad.push(`${clip} ${hand} ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)} ${(d * 100).toFixed(0)}`); worst = Math.max(worst, d);
}
console.log(n, 'points, over 2 cm:', far, 'worst', (worst * 100).toFixed(1)); console.log(bad.slice(0, 40).join(' | '));
