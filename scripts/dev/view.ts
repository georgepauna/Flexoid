import { writeFileSync } from 'node:fs';
import '../../src/node';
// Writes a sheet spec of clips as the one who plays sees them, a row (or more) a clip:
//   npx tsx scripts/dev/view.ts out.json ViewReload,ViewFire [gun,…] [--n 6] [--config Operator] [--w 480]
//   node scripts/shot.cjs out.json out.png
import { CLIP_INFO, ClipName } from '../../src';
const args = process.argv.slice(2), opt = (k: string, d: string) => { const i = args.indexOf('--' + k); return i < 0 ? d : args.splice(i, 2)[1]; };
const n = +opt('n', '6'), config = opt('config', 'Operator'), w = +opt('w', '480'), fov = +opt('fov', '55');
const [out, clips, guns = 'carbine'] = args;
const cells = guns.split(',').flatMap((gun) => (clips.split(',') as ClipName[]).flatMap((anim) => {
  const D = CLIP_INFO[anim].duration, marks = CLIP_INFO[anim].marks ?? [], handles = anim === 'ViewThrow' ? 'fraggrenade' : anim === 'ViewInject' ? 'injector' : anim === 'ViewPlant' ? 'breachcharge' : undefined;
  return Array.from({ length: n }, (_, i) => +((D * i) / Math.max(1, n - 1)).toFixed(3)).map((time) => ({ config, anim, time, eyes: true, gun: handles && handles !== 'fraggrenade' ? undefined : gun, handles, fov, game: { only: 'arms' }, label: `${gun} ${anim} ${time}${marks.filter((m) => Math.abs(m.t - time) < D / n / 2).map((m) => ' ' + m.kind).join('')}` }));
}));
writeFileSync(out, JSON.stringify({ cols: n, w, h: Math.round((w * 9) / 16), cells }));
