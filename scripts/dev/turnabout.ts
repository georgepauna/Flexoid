// how far a hand and a foot go in one picture, in the figure's own space, as the way it goes changes at once: npx tsx scripts/dev/turnabout.ts [speeds]
import '../../src/node';
import { Vector3 } from 'three';
import { Flexoid, Locomotion } from '../../src';
const f = new Flexoid({}, { game: { lod: 3 } }), HANDS = ['LeftHand', 'RightHand'] as const, FEET = ['LeftFoot', 'RightFoot'] as const, dt = 1 / 60;
const at = () => (f.object.updateMatrixWorld(true), [...HANDS, ...FEET].map((b) => new Vector3().setFromMatrixPosition(f.bones[b].matrixWorld)));
const WAYS = [0, 45, 90, 135, 180, -135, -90, -45];
type Worst = { hand: number; foot: number; how: string; howF: string };
function run(go: Locomotion, speed: number, way: (i: number) => number, n: number, now: boolean, w: Worst, name: string, log?: string[]) {
  let was = at();
  for (let i = 0; i < n; i++) {
    go.heading = way(i); go.update(dt, speed, now); f.update(dt);
    const is = at(), d = is.map((v, k) => v.distanceTo(was[k])); was = is;
    const h = Math.max(d[0], d[1]), t = Math.max(d[2], d[3]);
    if (h > w.hand) (w.hand = h), (w.how = `${name} +${i}`);
    if (t > w.foot) (w.foot = t), (w.howF = `${name} +${i}`);
    log?.push(`${i}: hand ${h.toFixed(2)} foot ${t.toFixed(2)}`);
  }
}
const say = (what: string, w: Worst) => console.log(`${what.padEnd(26)} hand ${w.hand.toFixed(2)} (${w.how})  foot ${w.foot.toFixed(2)} (${w.howF})`);
const none = (): Worst => ({ hand: 0, foot: 0, how: '', howF: '' });
const only = process.env.ONLY;
if (only) { // speed from to moment
  const [s, a, b, m] = only.split(',').map(Number), go = new Locomotion(f, { top: 'sprint' }), log: string[] = [];
  const n = process.env.FREE !== "1"; run(go, s, () => a, 60 + Math.round(m * 7), n, none(), ""); run(go, s, () => b, 34, n, none(), "", log); console.log(log.join("\n")); process.exit();
}
for (const s of process.argv.slice(2).map(Number)) {
  const steady = none(), once = none(), again = none(), round = none(), free = none(), over: string[] = [];
  for (const a of WAYS) { const go = new Locomotion(f, { top: 'sprint' }); go.heading = a; run(go, s, () => a, 60, true, none(), ''); run(go, s, () => a, 60, true, steady, `${a}`); go.reset(); }
  const period = 0.7 / 6 * 60;
  for (const a of WAYS) for (const b of WAYS) if (a !== b) for (let m = 0; m < 6; m++) for (const now of [true, false]) {
    const go = new Locomotion(f, { top: 'sprint' }), w = none(); go.reset();
    run(go, s, () => a, 60 + Math.round(m * period), now, none(), '');
    run(go, s, () => b, 30, now, w, `${a}>${b} m${m}`);
    const all = now ? once : free; if (w.hand > all.hand) (all.hand = w.hand), (all.how = w.how); if (w.foot > all.foot) (all.foot = w.foot), (all.howF = w.howF);
    if (now && (w.hand > 0.2 || w.foot > 0.3)) over.push(`${a}>${b}`);
  }
  { const go = new Locomotion(f, { top: 'sprint' }); go.reset(); let k = 7; const r = () => (k = (k * 48271) % 2147483647) / 2147483647, list = Array.from({ length: 200 }, () => WAYS[Math.floor(r() * 8)]); run(go, s, () => 0, 60, true, none(), ''); run(go, s, (i) => list[Math.floor(i / 18)], 3600, true, again, 'again'); }
  for (const v of [2, 3, 4, 5, 6, 7, -2, -3, -4, -5, -6, -7]) { const go = new Locomotion(f, { top: 'sprint' }); go.reset(); run(go, s, () => 0, 60, true, none(), ''); run(go, s, (i) => { const x = (v * i * dt * 180) / Math.PI; return Math.abs(x) >= 360 ? 0 : ((x + 540) % 360 + 360) % 360 - 180; }, Math.ceil(2 * Math.PI / Math.abs(v) * 60) + 20, true, round, `${v} rad/s`); }
  console.log(`-- ${s} m/s`); say('steady', steady); say('changed once, now', once); say('again every 0.3 s, now', again); say('brought round, now', round); say('changed once, not now', free); console.log(`   over: ${over.length} of 336`);
}
