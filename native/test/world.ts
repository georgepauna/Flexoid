// The scenes: what a figure does in a world (src/world and what stands beside it), which the fingerprints
// (scripts/dev/prints.ts) do not have. A scene is a figure or two, a small world written alike on both sides, and a script
// of what is asked of them, 60 steps a second for some seconds. This is Node's half; native/src/test/area_world.cpp is the
// same for the C++. The scenes themselves are in files of their own beside the two: native/test/world_<name>.ts and
// native/src/test/world_<name>.cpp, line for line, and each of them has a line in SCENES below and in area_world.cpp.
//
//   npx tsx native/test/world.ts [processes] [--match REGEX]     Node's lines, into native/build-port/node: all of them, or only
//                                                                those whose name matches, beside what is there
//   python native/port.py check world --match '^stairs ' --as NAME --jobs 2         (`dump`: and the first number that differs)
//
// A line is a scene: `stairs up child`. Its hashes are named by the step they were taken at, each tenth: where every bone is,
// and all that was said since the last one.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import type { Object3D, Quaternion, Vector3 } from 'three';
import '../../src/node';
import '../../src/parts/all';
import { type Data, hash } from '../../scripts/dev/hash';
import type { FlexoidConfig } from '../../src/config';
import { BONE_NAMES } from '../../src/core/bones';
import { Flexoid } from '../../src/Flexoid';
import type { Contact } from '../../src/world/contact';
import worldA from './world_worldA';
import worldB from './world_worldB';

export const DT = 1 / 60;
/** The bodies a scene is played with: the usual one, a child and a big one. */
export const BODIES = { usual: {}, child: { age: 'child' }, big: { build: 'heavy', body: { height: 1.95 } } } satisfies Record<string, FlexoidConfig>;
export type Body = keyof typeof BODIES;
/** A figure for a scene: bare, but for what `more` puts on it. */
export const figure = (body: Body, more: FlexoidConfig = {}): Flexoid => new Flexoid({ ...BODIES[body], ...more }, { faceResolution: 64 });

type Said = number | boolean | null | undefined | Vector3 | Quaternion | readonly number[];
/** What a scene comes to. */
export class Tale {
  readonly of: [string, string][] = [];
  private all: Data[] = [];
  private steps = 0;
  /** Something that came of it: a word, and whatever numbers go with it (nothing at all is 1e9). */
  say(word: string, ...said: Said[]): void {
    const n = said.flatMap((x): readonly number[] => (x == null ? [1e9] : typeof x === 'object' ? ('toArray' in x ? (x as Vector3).toArray() : x) : [Number(x)]));
    this.all.push(word, n);
  }
  /** What touches what. */
  touches(all: readonly Contact[]): void {
    for (const c of all) this.say(`${c.bone} ${c.part ?? 'joint'} ${c.holds ?? 'nothing'}`, c.at as Vector3, c.normal, c.along, c.weight ?? 1, c.blow?.dir, c.blow?.speed, c.blow?.mass);
  }
  /** Where a thing is in what it hangs on. */
  thing(name: string, o: Object3D): void { this.say(name, o.position, o.quaternion, o.visible); }
  /** A step is over. Every tenth, where all the bones of these are is held, and what was said. */
  step(...who: Flexoid[]): void {
    if (++this.steps % 10 === 0) this.hold(...who);
  }
  /** The same now, whichever step it is. */
  hold(...who: Flexoid[]): void {
    for (const f of who) {
      // (as it is when it is drawn: the shoulders are set as the matrices are made)
      f.object.updateMatrixWorld(true);
      const n = [...f.object.position.toArray(), ...f.object.quaternion.toArray()];
      for (const b of BONE_NAMES) n.push(...f.getBone(b).position.toArray(), ...f.getBone(b).quaternion.toArray());
      this.all.push(n);
    }
    if (!this.all.length) return;
    this.of.push([`${this.steps}${this.of.some(([k]) => k === `${this.steps}`) ? `-${this.of.length}` : ''}`, hash(...this.all)]);
    this.all = [];
  }
}
export type Scene = [name: string, play: (t: Tale) => void];

/** A line for each file of scenes. */
const SCENES: (() => Scene[])[] = [worldA, worldB];

// ---- running -----------------------------------------------------------------------------------------------------------------
const OUT = 'native/build-port/node', args = process.argv.slice(2), after = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
/** Some of the lines, each after the number of its scene, as scripts/dev/fingerprints.ts writes them. */
function make(nth: number, shares: number, only: Set<number> | null, match: RegExp | null): void {
  let k = 0;
  SCENES.flatMap((of) => of()).forEach(([name, play], i) => {
    if ((only && !only.has(i)) || (match && !match.test(name)) || k++ % shares !== nth) return;
    const t = new Tale();
    play(t);
    t.hold();
    process.stdout.write(`${i}\t${name} ${t.of.map(([at, h]) => `${at}:${h}`).join(' ')}\n`);
  });
}
async function run(): Promise<void> {
  const { build } = await import('esbuild'), many = Number(args.find((a) => /^\d+$/.test(a)) ?? 4), match = after('--match'), there = `${OUT}/world.jobs`;
  fs.mkdirSync(OUT, { recursive: true });
  await build({
    entryPoints: ['native/test/world.ts'], bundle: true, platform: 'node', format: 'esm', target: 'node24', outfile: `${OUT}/world.mjs`, external: ['esbuild'], logLevel: 'warning',
    supported: { 'exponent-operator': false },
    // (that of native/ has a `three` of its own)
    tsconfig: 'tsconfig.json',
    banner: { js: `{\n${fs.readFileSync('scripts/dev/pow.mjs', 'utf8')}}\nimport { createRequire as requireOf } from 'node:module';\nconst require = requireOf(import.meta.url);` },
  });
  const t0 = performance.now(), nameOf = (l: string) => l.slice(l.indexOf('\t') + 1).split(/ \S+:[0-9a-f]{12}/)[0];
  const made = (await Promise.all(Array.from({ length: many }, (_, i) => new Promise<string>((done, fail) => {
    const p = spawn(process.execPath, [`${OUT}/world.mjs`, 'world', '--share', `${i}/${many}`, ...(match ? ['--match', match] : [])], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
    // (a program without a window is kept on the slow cores otherwise)
    try { if (p.pid) os.setPriority(p.pid, os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* then slowly */ }
    let said = '';
    p.stdout.setEncoding('utf8').on('data', (d: string) => (said += d));
    p.on('close', (code) => (code ? fail(new Error(`share ${i} ended with ${code}`)) : done(said)));
  })))).join('').split('\n').filter(Boolean);
  // (by its name, not its number: that is another one as soon as somebody puts a scene before it)
  const all = new Map((match && fs.existsSync(there) ? fs.readFileSync(there, 'utf8').split('\n').filter(Boolean) : []).map((l) => [nameOf(l), l]));
  for (const l of made) all.set(nameOf(l), l);
  const lines = [...all.values()].sort((a, b) => parseInt(a) - parseInt(b));
  for (const [file, text] of [[there, lines], [`${OUT}/world.txt`, lines.map((l) => l.slice(l.indexOf('\t') + 1))]] as const) fs.writeFileSync(`${file}.${process.pid}`, `${text.join('\n')}\n`), fs.renameSync(`${file}.${process.pid}`, file);
  console.log(`world: ${made.length} lines made in ${((performance.now() - t0) / 1000).toFixed(0)} s, ${lines.length} there`);
}
const share = after('--share')?.split('/').map(Number);
if (share) make(share[0], share[1], after('--only') ? new Set(after('--only')!.split(',').map(Number)) : null, after('--match') ? new RegExp(after('--match')!) : null);
else run().catch((e: Error) => { console.error(e.message); process.exit(2); });
