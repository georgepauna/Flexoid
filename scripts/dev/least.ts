import '../../src/node';
import { Flexoid, Locomotion } from '../../src';
const f = new Flexoid({}, { game: { lod: 3 } });
// lowest share of the unprojected stride a steady gait makes, by speed
for (const s of [0.6, 1.3, 2, 3, 4.5, 6, 7]) { let low = 9, at = 0; for (let a = -180; a < 180; a += 5) { const go: any = new Locomotion(f, { top: 'sprint' }); go.reset(); go.heading = a;
  for (let i = 0; i < 90; i++) { go.update(1 / 60, s, true); f.update(1 / 60); if (i < 60 || !a) continue;
    let hips = 0, L = 0, full = 0, sum = 0; const { on, off } = go.evens(), down = go.u % 0.5 < off;
    for (const r of go.every()) { const w = go.share.get(r.name) ?? 0; hips += w * r.hips; sum += w; } hips /= sum;
    for (const r of go.every()) { const w = go.share.get(r.name) ?? 0; if (!w) continue; full += w * r.stride; L += w * r.stride * Math.cos((r.heading - r.hips + hips + f.bearing.steer - go.way) * Math.PI / 180) * (1 + on * ((down ? r.off / off : (0.5 - r.off) / (0.5 - off)) - 1)); }
    if (L / full < low) (low = L / full), (at = a); } }
  console.log(s, low.toFixed(3), 'at', at); }
