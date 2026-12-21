// A contact-sheet spec for scripts/shot.cjs of the named expressions (`EXPRESSIONS`), each held still and close up.
//   npx tsx scripts/dev/expressions.ts out.json [name ...] [--yaw 25] [--config '{"parts":{"beard":"full"}}'] [--preset Knight] [--body] [--cols 8]
//   node scripts/shot.cjs out.json out.png
//   npx tsx scripts/dev/expressions.ts --table [--body]     the table of them for the README, with what the body does
// With no names, all of them, in the order of the table; a name that is a family's (`low`, `guarded` …) is everyone
// of it. `--body` shows each with the bearing that goes with it (`BODY_LANGUAGE`), framed as head and shoulders;
// without, the face alone on a head held straight. More than about thirty cells is a slow sheet: `--from` and
// `--count` take a part of the list.
import { writeFileSync } from 'node:fs';
import '../../src/node';
import { BODY_LANGUAGE, EXPRESSION_FAMILIES, FACE_NAMES, FaceName, GLANCES, PRESETS } from '../../src';

const [out, ...rest] = process.argv.slice(2);
if (out === '--table') {
  // the README's table of them, and what goes with each: `npx tsx scripts/dev/expressions.ts --table [--body]`
  const body = rest.includes('--body');
  const row = (n: FaceName) => {
    const b = BODY_LANGUAGE[n], g = GLANCES[n], look = g?.look ? ` eyes ${g.look[1] > 0.3 ? 'up' : g.look[1] < -0.3 ? 'down' : ''}${Math.abs(g.look[0]) > 0.25 ? ' aside' : ''}`.replace('eyes  ', 'eyes ') : g?.dart === 0 ? ' a fixed stare' : '';
    return `\`${n}\`${body ? ` (${[b.as === 'easy' ? '' : `${b.as}${(b.much ?? 1) < 1 ? ` ${b.much}` : ''}`, b.move, b.onset, look.trim()].filter(Boolean).join(', ') || 'as it stands'})` : ''}`;
  };
  console.log(`| | |\n|---|---|`);
  for (const [family, names] of Object.entries(EXPRESSION_FAMILIES)) console.log(`| ${family} | ${names.map(row).join(', ')} |`);
  console.log(`\n${FACE_NAMES.length} expressions`);
  process.exit(0);
}
if (!out) throw new Error('usage: npx tsx scripts/dev/expressions.ts out.json [name ...] [--yaw n] [--config json] [--preset name] [--body] [--cols n] [--from n] [--count n]');
let yaw = 0, config: unknown = {}, body = false, cols = 8, from = 0, count = Infinity;
let names: FaceName[] = [];
for (let i = 0; i < rest.length; i++) {
  if (rest[i] === '--yaw') yaw = +rest[++i];
  else if (rest[i] === '--config') config = JSON.parse(rest[++i]);
  else if (rest[i] === '--preset') config = PRESETS[rest[++i]] ?? (() => { throw new Error(`no preset called ${rest[i]}`); })();
  else if (rest[i] === '--body') body = true;
  else if (rest[i] === '--cols') cols = +rest[++i];
  else if (rest[i] === '--from') from = +rest[++i];
  else if (rest[i] === '--count') count = +rest[++i];
  else if (rest[i] in EXPRESSION_FAMILIES) names.push(...EXPRESSION_FAMILIES[rest[i] as keyof typeof EXPRESSION_FAMILIES]);
  else if ((FACE_NAMES as string[]).includes(rest[i])) names.push(rest[i] as FaceName);
  else throw new Error(`no expression and no family called ${rest[i]}`);
}
if (!names.length) names = [...FACE_NAMES];
names = names.slice(from, from + count);
const cells = names.map((name) => ({
  config, anim: 'Idle', time: 0, yaw, pitch: 0, fov: 16, label: name,
  ...(body ? { head: 4.2, express: name } : { head: 1.9, faceOn: true, face: { as: name } }),
}));
writeFileSync(out, JSON.stringify({ cols, w: 300, h: 330, bg: '#8d949c', cells }));
console.log(`${cells.length} cells`);
