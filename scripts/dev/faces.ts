// A contact-sheet spec for scripts/shot.cjs of the faces clips ask for: a row for each clip, eight moments of its face
// across, close up and from in front of the face wherever the clip has turned the head.
//   npx tsx scripts/dev/faces.ts out.json Punch Walk Read [--yaw 30] [--config '{"parts":{"beard":"full"}}']
//   node scripts/shot.cjs out.json out.png
// Each key of the clip's face track is shown a little after it has begun (the label says when, and which expression);
// what is left of the eight is spread over the track. A loop whose face takes several rounds is shown over all of them.
import { writeFileSync } from 'node:fs';
import '../../src/node';
import { CLIP_INFO, ClipName } from '../../src';

const [out, ...rest] = process.argv.slice(2);
if (!out) throw new Error('usage: npx tsx scripts/dev/faces.ts out.json Clip [Clip ...] [--yaw n] [--config json]');
let yaw = 0, config: unknown = {};
const names: ClipName[] = [];
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === '--yaw') yaw = +rest[++i];
  else if (rest[i] === '--config') config = JSON.parse(rest[++i]);
  else if (CLIP_INFO[rest[i] as ClipName]) names.push(rest[i] as ClipName);
  else throw new Error(`no clip called ${rest[i]}`);
}
const cells: unknown[] = [];
for (const name of names) {
  const info = CLIP_INFO[name], rounds = info.face?.rounds ?? 1, len = info.duration * rounds, keys = info.face!.keys;
  const times = keys.map((k) => Math.min(len - 0.01, k.t + 0.3)).slice(0, 8);
  for (let i = 0; times.length < 8; i++) times.push(((i + 0.5) / 8) * len);
  times.sort((a, b) => a - b);
  for (const t of times) {
    const round = Math.min(rounds - 1, Math.floor(t / info.duration)), time = t - round * info.duration;
    const key = [...keys].reverse().find((k) => k.t <= t) ?? keys[keys.length - 1];
    cells.push({ config, anim: name, time, yaw, pitch: 0, head: 1.9, faceOn: true, fov: 16, label: `${name} ${t.toFixed(2)} ${key.face}`, face: { act: round } });
  }
}
writeFileSync(out, JSON.stringify({ cols: 8, w: 300, h: 330, bg: '#8d949c', cells }));
console.log(`${cells.length} cells`);
