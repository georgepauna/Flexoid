import '../../src/node';
import { Quaternion } from 'three';
import { Flexoid } from '../../src';
import { CLIP_INFO } from '../../src/anim/clips';
const FOLLOWS = /Hair|Cape|Coat|Skirt|Lap|Hem|Bend|Fall|Drape|Tail|Finger|Thumb|Index|Middle|Ring|Little|Grip|Pend|Earr|Belt|Deltoid|Twist|Gear|Shoulder$/;
const f = new Flexoid({}) as any, I = CLIP_INFO as any;
const pose = (name: string, last: boolean) => new Map<string, Quaternion>(f.getClip(name).tracks.flatMap((t: any) => { const b = t.name.slice(0, t.name.lastIndexOf('.')), at = last ? t.values.length - 4 : 0; return t.name.endsWith('.quaternion') && !FOLLOWS.test(b) ? [[b, new Quaternion().fromArray(t.values, at)]] : []; }));
const only = process.argv.slice(2);
for (const n of Object.keys(I)) for (const [o, last] of [[I[n].from, false], [I[n].into, true]] as any) {
  if (!o || (last && I[n].ends) || (only.length && !only.includes(n))) continue;
  const a = pose(n, last), b = pose(o, !!I[o].holds), w = [...a].filter(([k]) => b.has(k)).map(([k, q]) => [k, (q.angleTo(b.get(k)!) * 180) / Math.PI] as const).filter(([, v]) => v > 6).map(([k, v]) => `${k} ${v.toFixed(1)}`);
  if (w.length) console.log(n, last ? 'into' : 'from', o, w.join(', '));
}
