// Which way the arms and what they hold point at the shot, the launch: yaw/pitch of shoulder to hand, and of the grip's +Z.
import '../../src/node';
import { Vector3 } from 'three';
import { CLIP_INFO, Flexoid } from '../../src';
const f = new Flexoid({}, { faceResolution: 64 }), D = Math.PI / 180, a = new Vector3(), b = new Vector3();
const yp = (v: Vector3) => `${(Math.atan2(v.x, v.z) / D).toFixed(0)}/${(Math.asin(v.y / v.length()) / D).toFixed(0)}`.padEnd(9);
for (const [clip, info] of Object.entries(CLIP_INFO) as any) {
  const m = (info.marks ?? []).filter((m: any) => /launch|shot|fire|loose|cast|release/.test(m.kind));
  if (!m.length && !/^(Aim|Fire|Shoot|Cast|Channel|Wand)/.test(clip)) continue;
  const at = (m[0] && (m[0].at ?? m[0].time ?? m[0].t)) ?? info.duration / 2;
  f.play(clip, { fade: 0, at });
  f.update(0); f.object.updateMatrixWorld(true);
  const s = (['Left', 'Right'] as const).map((S) => { f.getBone(`${S}UpperArm`).getWorldPosition(a); f.getBone(`${S}Hand`).getWorldPosition(b).sub(a); return yp(b) + `(${(b.length() * 100).toFixed(0)})`; });
  const g = (['L', 'R'] as const).map((h) => { f.object.updateMatrixWorld(true); return yp(a.set(0, 0, 1).transformDirection(f.grips[h].matrixWorld)); });
  console.log(clip.padEnd(16), m.map((x: any) => x.kind + '@' + (+(x.at ?? x.time ?? x.t)).toFixed(2)).join(' ').padEnd(24), 'L', s[0], 'R', s[1], ' gripZ L', g[0], 'R', g[1], 'hold', JSON.stringify(info.hands ?? info.hold ?? ''), info.part ?? '');
}
