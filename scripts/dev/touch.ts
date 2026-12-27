import '../../src/node';
// Where the hands of the one are on the body of the other in a clip for two: the nearest spot of the skin (`BodySpot`), and how far the hand is from it.
//   npx tsx scripts/dev/touch.ts HelpUpGive HelpUpTake            every 0.1 s, two bodies of 1.75 m, the clips alone
//   npx tsx scripts/dev/touch.ts HelpUpGive HelpUpTake 1.9 1.2    of these heights, with their hands sent (`Toucher`): how far each is off its spot
//   --spot armL,0.93,130,0.05   where that spot is, in metres from the place of the first (what `Touch.was` takes)
//   --at left,ahead,yaw   where the other stands, for clips that do not say; --tube torso   look on this tube alone; --step 0.05
import { Vector3 } from 'three';
import { bodySpot, type BodySpot, CLIP_INFO, type ClipName, Flexoid, Toucher, type TubeName } from '../../src';
const args = process.argv.slice(2), flag = (n: string) => { const i = args.indexOf(n); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const place = flag('--at')?.split(',').map(Number), only = flag('--tube'), ask = flag('--spot')?.split(','), step = Number(flag('--step') ?? 0.1), [one, two, ha, hb] = args as [ClipName, ClipName, string?, string?];
const a = new Flexoid({ body: { height: Number(ha ?? 1.75) } }), b = new Flexoid({ body: { height: Number(hb ?? 1.75) } }), w = CLIP_INFO[one].with?.find((o) => o.clip === two);
const [left, ahead, yaw] = place ?? (w ? [w.left, w.ahead, w.yaw] : [0, 0.8, 180]);
b.object.position.set(left, 0, ahead), (b.object.rotation.y = (yaw * Math.PI) / 180);
a.play(one, { fade: 0 }), b.play(two, { fade: 0 });
const t = ha ? new Toucher(a, b) : null, G = new Vector3(), S = new Vector3(), f = (v: number, n = 2) => v.toFixed(n).padStart(6);
for (let s = 0; s <= CLIP_INFO[one].duration + 1e-6; s += step) {
  b.update(s ? step : 0), a.update(s ? step : 0), t?.update();
  a.object.updateMatrixWorld(true), b.object.updateMatrixWorld(true);
  const out: string[] = [];
  if (ask) out.push(`spot ${a.object.worldToLocal(bodySpot(b, { on: ask[0] as TubeName, t: Number(ask[1]), round: Number(ask[2]), off: Number(ask[3]) }, S)).toArray().map((v) => f(v, 3)).join('')}`);
  for (const h of ['L', 'R'] as const) {
    a.grips[h].getWorldPosition(G);
    let best: BodySpot | null = null, least = Infinity;
    const tubes = (only ? [only] : ['torso', 'head', 'armL', 'armR', 'legL', 'legR']) as TubeName[], look = (on: TubeName, t0: number, t1: number, nt: number, r0: number, r1: number, nr: number) => {
      for (let i = 0; i <= nt; i++) for (let j = 0; j <= nr; j++) {
        const spot = { on, t: t0 + ((t1 - t0) * i) / nt, round: r0 + ((r1 - r0) * j) / nr }, d = bodySpot(b, spot, S).distanceTo(G);
        if (d < least) (least = d), (best = spot);
      }
    };
    for (const on of tubes) look(on, 0.02, 0.98, 14, 0, 345, 12);
    const c = best! as BodySpot;
    look(c.on as TubeName, c.t! - 0.06, c.t! + 0.06, 8, c.round! - 25, c.round! + 25, 8);
    const e = best! as BodySpot, hands = Math.min(...(['L', 'R'] as const).map((o) => b.grips[o].getWorldPosition(S).distanceTo(G)));
    out.push(`${h} ${G.toArray().map((v) => f(v)).join('')}  ${e.on} t${f(e.t!)} round${f(((e.round! % 360) + 360) % 360, 0)} off${f(least, 3)}  to a hand${f(hands)}${t ? ` short${f(t.short[h], 3)}` : ''}`);
  }
  console.log(s.toFixed(2), out.join('  |  '));
}
