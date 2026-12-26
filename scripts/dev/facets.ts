/**
 * Every part in the faceted look: `npx tsx scripts/dev/facets.ts [--jobs 3] [--slots ears,hip] [--sheets dir]`. Figures are dressed from every slot at
 * once, so that some hundred of them wear the whole catalogue; a part of which nothing is left, or whose mesh is broken, is
 * built again by itself and named if it still is. It ends in `no faults`, or in how many there are. `--sheets` writes the
 * specs of contact sheets with the same figures on them, for scripts/shot.cjs.
 */
import '../../src/node';
import { fork } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import type { SkinnedMesh } from 'three';
import { Flexoid, type FlexoidConfig, listParts, SLOTS, type SlotId } from '../../src';

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? undefined : process.argv[i + 1]; };
const wanted = SLOTS.filter((s) => !arg('slots') || arg('slots')!.split(',').includes(s));
const all = Object.fromEntries(wanted.map((s) => [s, listParts(s).map((p) => p.id)])) as Record<SlotId, string[]>, many = Math.max(...wanted.map((s) => all[s].length));
// (a slot of few parts is gone through again and again; each starts somewhere else, so that the same two do not always meet)
const figure = (i: number): FlexoidConfig => ({ style: 'faceted', missing: { leg: 'L', hand: 'R' }, frame: i & 1 ? 'feminine' : 'masculine', parts: Object.fromEntries(wanted.flatMap((s, k) => (all[s].length && (i < all[s].length || (i + k) % 3 === 0) ? [[s, all[s][i % all[s].length]]] : []))) } as FlexoidConfig);

/** What is wrong with each part of a figure, by its slot. */
function faults(config: FlexoidConfig): Record<string, string> {
  const f = new Flexoid(config, { faceResolution: 32 }), out: Record<string, string> = {}, left: Record<string, number> = {};
  f.object.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isMesh) return;
    const slot = m.name.split('_')[0], g = m.geometry;
    left[slot] = (left[slot] ?? 0) + g.index!.count / 3;
    for (const name of ['position', 'normal', 'skinWeight']) if (g.getAttribute(name) && !(g.getAttribute(name).array as Float32Array).every(Number.isFinite)) out[slot] = `${m.name}: ${name} is no number`;
    // (a tone that is no number ends as black in a colour of bytes, and nothing is painted quite black)
    const c = g.getAttribute('color');
    for (let v = 0, n = 0; c && v < c.count; v += 3) if (!(c.getX(v) + c.getY(v) + c.getZ(v) > 0)) out[slot] = `${m.name}: ${++n} triangles have no colour`;
  });
  for (const s of Object.keys(config.parts!)) if (!left[s]) out[s] ??= 'nothing is left';
  f.dispose();
  return out;
}

if (process.send) {
  process.on('message', (i: number) => {
    const c = figure(i), wrong = faults(c), said: string[] = [];
    // (what a hat hides, or a coat, is there without them)
    for (const s of Object.keys(wrong)) {
      const id = (c.parts as Record<string, string>)[s], own = faults({ ...c, parts: { [s]: id } })[s];
      if (own) said.push(`${s}/${id}: ${own}`);
    }
    process.send!(said);
  });
} else {
  const dir = arg('sheets'), n = Number(arg('jobs') ?? 3), found = new Set<string>();
  if (dir) {
    mkdirSync(dir, { recursive: true });
    for (let at = 0, k = 0; at < many; at += 24, k++) writeFileSync(`${dir}/parts${k}.json`, JSON.stringify({ cols: 8, w: 240, h: 400, styled: true, stage: 'field', cells: Array.from({ length: Math.min(24, many - at) }, (_, i) => ({ config: figure(at + i), anim: 'Idle', time: 0.5, yaw: 25, dist: 2.3, y: 0.52, label: String(at + i) })) }));
    console.log(`${Math.ceil(many / 24)} sheets in ${dir}`);
  } else {
    let next = 0, going = n;
    const t = Date.now();
    for (let j = 0; j < n; j++) {
      const p = fork(process.argv[1], process.argv.slice(2), { execArgv: process.execArgv });
      const give = () => (next < many ? p.send(next++) : (p.kill(), --going || (console.log([...found].sort().join('\n')), console.log(`${wanted.reduce((s, k) => s + all[k].length, 0)} parts on ${many} figures in ${((Date.now() - t) / 1000).toFixed(0)} s: ${found.size ? `${found.size} faults` : 'no faults'}`))));
      p.on('message', (said: string[]) => { for (const x of said) found.add(x); give(); });
      give();
    }
  }
}
