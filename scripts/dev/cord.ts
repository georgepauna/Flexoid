// How the cords of a clip's things go: the clip played at 60 frames a second with its props in hand, and a line every so often.
//   npx tsx scripts/dev/cord.ts Crack [config=Scrapper] [every=0.1] [rounds of a loop=1]
// at: where the end of the cord is in the character's space, metres (left, up, ahead); speed: how fast it goes, m/s; drawn: how much
// longer the cord is than it should be, %; and at the end the end's fastest moment and what a frame cost.
import '../../src/node';
import { CLIP_INFO, ClipName, cordsOf, Flexoid, PRESETS } from '../../src';

const [name, config = 'Scrapper', every = '0.1', rounds = '1'] = process.argv.slice(2);
const info = CLIP_INFO[name as ClipName];
if (!info) throw new Error('usage: cord.ts Clip [config] [every] [rounds]');
const f = new Flexoid(PRESETS[config as keyof typeof PRESETS], { game: { lod: 2 } });
f.play(name as ClipName, { fade: 0 });
const props = f.propsFor(name as ClipName), T = info.duration * (info.loop ? +rounds : 1), dt = 1 / 60;
for (const p of props) f.propAt(p, 0);
f.update(0);
const cords = props.flatMap((p) => [...cordsOf(p.object)].map((c) => ({ id: p.id, c, was: c.points[c.points.length - 1].clone(), top: { speed: 0, t: 0, at: '' } })));
if (!cords.length) throw new Error(`nothing ${name} is played with has a cord`);
let cost = 0, frames = 0, next = 0;
for (let t = 0; t < T - 1e-6; t += dt) {
  const s = performance.now();
  f.update(dt);
  cost += performance.now() - s;
  frames++;
  for (const p of props) f.propAt(p, f.clipTime);
  for (const o of cords) {
    const P = o.c.points, e = P[P.length - 1], speed = e.distanceTo(o.was) / dt, at = e.toArray().map((v) => v.toFixed(2)).join(' ');
    o.was.copy(e);
    if (speed > o.top.speed) o.top = { speed, t: t + dt, at };
    if (t + dt >= next) {
      let run = 0;
      for (let i = 1; i < P.length; i++) run += P[i].distanceTo(P[i - 1]);
      console.log(`${(t + dt).toFixed(2)}  ${o.id}/${o.c.name}  at ${at}  speed ${speed.toFixed(1)}  drawn ${((run / (o.c.length + (o.c.def.tip ?? 0)) - 1) * 100).toFixed(1)}%${o.c.def.opens ? `  open ${o.c.open.toFixed(2)}` : ''}${o.c.flying ? '  flying' : ''}`);
    }
  }
  if (t + dt >= next) next += +every;
}
for (const o of cords) console.log(`${o.id}/${o.c.name}: fastest ${o.top.speed.toFixed(1)} m/s at ${o.top.t.toFixed(2)} s, ${o.top.at}`);
console.log(`${(cost / frames).toFixed(2)} ms a frame, the figure with it`);
