// A cape and a hem as cloth, in numbers: where the cape's joints are, seen from the chest (x to its left, y up its spine, z out of its front),
// and how far each hem hangs off its shin, as a clip is played with the body going at the clip's speed.
//   npx tsx scripts/dev/cloth.ts [clip=Run] [config=Wizard] [seconds=2] [wind=0,0,0] [going=1]
import '../../src/node';
import { Quaternion, Vector3 } from 'three';
import { CLIP_INFO, ClipName, Cloth, Flexoid, PRESETS } from '../../src';

const [clip = 'Run', config = 'Wizard', secs = '2', wind = '0,0,0', going = '1'] = process.argv.slice(2);
const f = new Flexoid(PRESETS[config]);
const cloth = new Cloth(f);
cloth.wind.set(...(wind.split(',').map(Number) as [number, number, number]));
cloth.going.set(0, 0, (CLIP_INFO[clip as ClipName].speed ?? 0) * +going);
const DT = 1 / 60, q = new Quaternion(), at = new Vector3(), v = new Vector3();
f.play(clip as ClipName, { fade: 0 });
console.log(`${config}: cape ${cloth.has.cape}, hem ${cloth.has.hem}`, (cloth as any).len.map((x: number) => x.toFixed(2)).join(' '), (cloth as any).hems.map((h: any) => `drop ${h.drop.toFixed(2)} slack ${((h.slack * 180) / Math.PI).toFixed(0)}°`).join(', '));
console.log('    t   ' + [1, 2, 3, 4].map((i) => `joint ${i}: y     z  `).join('  ') + '  tip y in scene   hems off shin °');
for (let i = 0; i <= +secs * 60; i++) {
  f.update(i ? DT : 0);
  cloth.update(DT);
  if (i % 6) continue;
  const chest = f.getBone('Chest');
  chest.getWorldQuaternion(q).invert();
  chest.getWorldPosition(at);
  const row = cloth.points.slice(1).map((p) => (v.copy(p).sub(at).applyQuaternion(q), `${v.x.toFixed(2).padStart(5)} ${v.y.toFixed(2).padStart(5)} ${v.z.toFixed(2).padStart(5)}`));
  const hems = (cloth as any).hems.map((h: any) => {
    const knee = h.lower.getWorldPosition(new Vector3()), shin = f.getBone(h.knee === 1 ? 'LeftFoot' : 'RightFoot').getWorldPosition(new Vector3()).sub(knee).normalize();
    return ((Math.acos(Math.min(1, h.at.clone().sub(knee).normalize().dot(shin))) * 180) / Math.PI).toFixed(0).padStart(3);
  });
  console.log(`${(i * DT).toFixed(2).padStart(5)}  ${row.join('  ')}   ${cloth.points[4].y.toFixed(2)}   ${hems.join(' ')}`);
}
