import '../../src/node';
import { Quaternion, Vector3 } from 'three';
import { Flexoid, Locomotion, Planter, PRESETS } from '../../src';
import { ankleTurn, hipRoll } from '../../src/anim/limits';

// What the legs do while the body turns over planted feet: `npx tsx scripts/dev/turn.ts [speed m/s] [turn °/s] [--trace]`
// Per foot: how far the thigh is turned in its socket and the foot on its shin, the most the sole turns over the floor
// in a frame while it is down, and how far its ball and its heel slide.
const want = +(process.argv[2] ?? 0), spin = (+(process.argv[3] ?? 90) * Math.PI) / 180, trace = process.argv.includes('--trace');
const f = new Flexoid(PRESETS.Scrapper), go = new Locomotion(f), feet = new Planter(f);
const dt = 1 / 60, DEG = 180 / Math.PI, v = new Vector3(), w = new Vector3(), q = new Quaternion();
const S = { L: { hip: 0, ankle: 0, jump: 0, ball: 0, heel: 0, both: 0, n: 0, yaw: NaN, b: new Vector3(), h: new Vector3(), was: false }, R: { hip: 0, ankle: 0, jump: 0, ball: 0, heel: 0, both: 0, n: 0, yaw: NaN, b: new Vector3(), h: new Vector3(), was: false } };
let yaw = 0;
for (let i = 0; i < 480; i++) {
  const speed = go.update(dt, want);
  // (a turn that starts and stops: two seconds round, one still)
  if (i % 180 < 120) yaw += spin * dt;
  f.object.rotation.y = yaw;
  f.object.position.x += Math.sin(yaw) * speed * dt;
  f.object.position.z += Math.cos(yaw) * speed * dt;
  f.update(dt);
  feet.update(dt);
  f.object.updateMatrixWorld(true);
  for (const side of ['L', 'R'] as const) {
    const P = side === 'L' ? 'Left' : 'Right', s = S[side], K = f.rig.K;
    const ball = f.getBone(`${P}Toes`).getWorldPosition(v).clone(), ankle = f.getBone(`${P}Foot`).getWorldPosition(w).clone();
    const heel = ankle.clone().addScaledVector(v.copy(ball).sub(ankle).setY(0).normalize(), -0.05 * K).setY(0);
    const down = feet.contacts.some((c) => c.bone === `${P}Foot`);
    // (the way the sole points: the foot's own forward, laid on the floor)
    v.set(0, 0, 1).applyQuaternion(f.getBone(`${P}Foot`).getWorldQuaternion(q));
    const way = Math.atan2(v.x, v.z);
    s.hip = Math.max(s.hip, Math.abs(hipRoll(f.getBone(`${P}UpperLeg`).quaternion, side === 'R')));
    s.ankle = Math.max(s.ankle, Math.abs(ankleTurn(f.getBone(`${P}Foot`).quaternion)));
    if (down && s.was && i > 20) {
      const turn = Math.abs(Math.atan2(Math.sin(way - s.yaw), Math.cos(way - s.yaw))) * DEG, db = Math.hypot(ball.x - s.b.x, ball.z - s.b.z), dh = Math.hypot(heel.x - s.h.x, heel.z - s.h.z);
      s.jump = Math.max(s.jump, turn);
      s.ball += db, s.heel += dh, s.both += Math.min(db, dh), s.n++;
    }
    if (trace) console.log(i, side, down ? 'down' : 'up  ', `sole ${(way * DEG).toFixed(1)}  body ${(yaw * DEG).toFixed(1)}  hip ${hipRoll(f.getBone(`${P}UpperLeg`).quaternion, false).toFixed(1)}  ankle ${ankleTurn(f.getBone(`${P}Foot`).quaternion).toFixed(1)}`, ((x) => `shuffle ${x.shuffle.toFixed(2)} swing ${x.swing} spin ${x.spin.toFixed(2)} twist ${(x.twist * DEG).toFixed(1)} ${x.pivot}`)((feet as any).feet[side === 'L' ? 0 : 1]));
    s.yaw = way, s.b.copy(ball), s.h.copy(heel), s.was = down;
  }
}
for (const side of ['L', 'R'] as const) {
  const s = S[side], per = (x: number) => ((x / Math.max(1, s.n)) * 60 * 100).toFixed(1);
  console.log(`${side}: thigh turned ${s.hip.toFixed(0)}° at most, foot on its shin ${s.ankle.toFixed(0)}°; down, the sole turns ${s.jump.toFixed(1)}° in a frame at most; ball slides ${per(s.ball)} cm/s, heel ${per(s.heel)} cm/s, the end that stands ${per(s.both)} cm/s (${s.n} frames down)`);
}
