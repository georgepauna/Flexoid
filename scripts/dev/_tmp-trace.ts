import '../../src/node';
import { Vector3 } from 'three';
import { CLIP_INFO, Flexoid } from '../../src';
const [name, side, a0, b0] = process.argv.slice(2);
const f = new Flexoid({} as never, { faceResolution: 64 }), info = CLIP_INFO[name as never] as any, a = f.play(name as never, { fade: 0 }), h = (info.heading ?? 0) * Math.PI / 180;
for (let i = Math.round(+a0 * 60); i <= +b0 * 60; i++) {
  a.time = i / 60; f.update(0); f.object.updateMatrixWorld(true);
  const w = info.speed * Math.min(i / 60, info.travels), g = (b: string) => { const p = f.getBone(b as never).getWorldPosition(new Vector3()); return `${((p.x + Math.sin(h) * w) * 100).toFixed(1).padStart(7)} ${(p.y * 100).toFixed(1).padStart(5)} ${((p.z + Math.cos(h) * w) * 100).toFixed(1).padStart(7)}`; };
  console.log((i / 60).toFixed(3), 'ankle', g(side + 'Foot'), ' toes', g(side + 'Toes'), ' hip', g(side + 'UpperLeg'));
}
