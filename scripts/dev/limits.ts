// Where a clip bends a body further than a body bends: for each clip, every joint that leaves its range
// (`src/anim/limits.ts`), by how many degrees, and when. Baked on the usual body and on a small one with a big head.
//   npx tsx scripts/dev/limits.ts              every clip with a joint out of range, worst first
//   npx tsx scripts/dev/limits.ts Kick Sit     these, with every joint that is out and how the nearest ones stand
//   npx tsx scripts/dev/limits.ts --asked      what the clips ask for, with the solver's own limits off: what it has to hold back
//   npx tsx scripts/dev/limits.ts --layers [word] [--all]   what is laid over the clips at run time (feet on slopes, carrying, ladder, ledges, chest and head turned), on three bodies: what each leaves out of range
//   npx tsx scripts/dev/limits.ts --doll [n]   the rag doll over a sweep of falls (every nth of 252): how many leave the ranges, where, and how long they take to lie still
import '../../src/node';
import { CLIP_INFO, ClipName, Flexoid, FlexoidConfig, limiting, strains, measure, Strain } from '../../src';

const args = process.argv.slice(2);
if (args.includes('--asked')) limiting.on = false;
if (args.includes('--doll')) {
  // every `n`th fall of the sweep (1: all 252), and the falls that are worst
  const { dollSweep } = await import('./limits-layers');
  const r = dollSweep(+(args[args.indexOf('--doll') + 1] ?? 1) || 1);
  console.log(`${r.falls} falls: ${r.out} leave a joint's range, ${r.outAtRest} still do at rest; ${r.framesOut} of ${r.frames} frames; ${r.unrested} not at rest after 6 s; at rest after ${r.restMean.toFixed(2)} s on average, ${r.restMost.toFixed(2)} s at most; ${r.side} end on the side; deepest in the ground ${(r.sunk * 100).toFixed(1)} cm (a joint of the skeleton ${(r.under * 100).toFixed(1)} cm, over 3 cm in ${r.underFrames} frames, at rest ${(r.underAtRest * 100).toFixed(1)} cm at most); a bone furthest from its point ${(r.off * 100).toFixed(1)} cm (${r.offWhere}), over 4 cm in ${r.offFrames} frames (${Object.entries(r.offBy).map(([k, v]) => `${k} ${v}`).join(', ')}), at rest ${(r.offAtRest * 100).toFixed(1)} cm at most; ${r.pops} frames in which a bone jumps 8 cm from its point's side (${r.popWhere.join(' ')}); ${r.standing.length} shins or forearms left standing (${r.standing.slice(0, 12).join(' ')})`);
  for (const [key, w] of r.worst) console.log(`   ${key.padEnd(24)} ${w.over.toFixed(0).padStart(4)}° over  in ${String(w.falls).padStart(3)} falls, ${String(w.frames).padStart(5)} frames  (${w.where})`);
  process.exit(0);
}
if (args.includes('--layers')) {
  const { layers } = await import('./limits-layers');
  // (with a word after it, only the layers whose name has it; `--all` prints the ones within as well)
  const word = args[args.indexOf('--layers') + 1], all = args.includes('--all');
  let n = 0, out = 0;
  for (const [name, list] of layers()) {
    if (word && !word.startsWith('--') && !name.toLowerCase().includes(word.toLowerCase())) continue;
    n++;
    if (list.length) out++;
    else if (!all) continue;
    console.log(`${name.padEnd(52)} ${list.length ? `${list[0].over.toFixed(0)}° over` : 'within'}`);
    for (const s of list) console.log(`   ${`${s.joint} ${s.what}`.padEnd(24)} ${s.value.toFixed(0).padStart(5)}°  (${s.range.min.toFixed(0)} to ${s.range.max.toFixed(0)})  ${s.over.toFixed(0).padStart(3)}° over  ${s.when}`);
  }
  console.log(`${out} of ${n} runs leave a joint's range`);
  process.exit(0);
}
const only = args.filter((a) => a !== '--asked') as ClipName[];
const BODIES: [string, FlexoidConfig][] = [['usual', {}], ['small', { body: { height: 1.2, headSize: 1.6, legLength: 0.8, belly: 0.6 } }]];
const rows: { name: string; worst: number; lines: string[] }[] = [];
for (const [body, config] of BODIES) {
  const f = new Flexoid({ ...config, style: { motion: Number(process.env.STYLE ?? 0.7) } }, { faceResolution: 64 }); // STYLE=0: as the clips move in that style (`style.ts`)
  for (const name of only.length ? only : Flexoid.animations) {
    if (name === 'TPose') continue;
    if (process.env.WORK) f.workAt(name, JSON.parse(process.env.WORK)); // WORK='{"height":0.4}': the clip done at that (`Flexoid.workAt`)
    const action = f.play(name, { fade: 0 }), d = CLIP_INFO[name].duration, n = Math.max(2, Math.round(d * 15));
    // each joint's turn at its worst, and when
    const worst = new Map<string, Strain & { t: number }>();
    const most = new Map<string, number>();
    for (let i = 0; i <= n; i++) {
      action.time = Math.min((i / n) * d, d - 1e-4);
      f.update(0);
      const get = (bone: Parameters<typeof f.getBone>[0]) => f.getBone(bone).quaternion;
      for (const s of strains(get)) {
        const key = `${s.joint} ${s.what}`, was = worst.get(key);
        if (!was || s.over > was.over) worst.set(key, { ...s, t: action.time });
      }
      if (only.length) for (const t of measure(get)) {
        const key = `${t.joint} ${t.what}`, near = Math.max(t.range.min - t.value, t.value - t.range.max);
        // (a hinge's sideways and a collar bone at rest are at the end of a range that starts there: not news)
        if (!/collar|(elbow|knee) side/.test(key) && near > (most.get(key) ?? -Infinity)) most.set(key, near);
      }
    }
    const list = [...worst.values()].sort((a, b) => b.over - a.over);
    let row = rows.find((r) => r.name === name);
    if (!row) rows.push((row = { name, worst: 0, lines: [] }));
    row.worst = Math.max(row.worst, list[0]?.over ?? 0);
    for (const s of list) row.lines.push(`   ${body.padEnd(6)} ${`${s.joint} ${s.what}`.padEnd(22)} ${s.value.toFixed(0).padStart(5)}°  (${s.range.min.toFixed(0)} to ${s.range.max.toFixed(0)})  ${s.over.toFixed(0).padStart(3)}° over  at ${s.t.toFixed(2)}`);
    if (only.length) row.lines.push(`   ${body.padEnd(6)} nearest: ${[...most.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} ${v > 0 ? '+' : ''}${v.toFixed(0)}`).join(', ')}`);
  }
}
rows.sort((a, b) => b.worst - a.worst);
let out = 0;
for (const r of rows) {
  if (!only.length && !r.worst) continue;
  out++;
  console.log(`${r.name.padEnd(18)} ${r.worst ? `${r.worst.toFixed(0)}° over` : 'within'}`);
  for (const l of r.lines) console.log(l);
}
if (!only.length) console.log(`${out} of ${rows.length} clips leave a joint's range`);
