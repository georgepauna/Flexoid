/**
 * Export characters to .glb from the command line.
 *
 *   npm run export -- Knight                 → exports/Knight.glb
 *   npm run export -- my-hero.json hero.glb  → from a config saved in the workshop
 *   npm run export -- --all                  → every preset into exports/
 *   npm run export -- --random 42            → a seeded random character
 *
 * The file carries every animation unless told otherwise:
 *
 *   npm run export -- Knight --groups Basics,Move,Fight
 *   npm run export -- Knight --clips Idle,Walk,Run,Jump
 *   npm run export -- Knight --clips none
 *
 * and, with --face, the shapes of a face that moves (mouthOpen, blink):
 *
 *   npm run export -- Knight --face
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import '../src/node';
import { CLIP_GROUPS, CLIP_INFO, ClipName, exportGLB, Flexoid, FlexoidConfig, PRESETS, randomConfig } from '../src';

const args = process.argv.slice(2);

/** Take `--name value` out of the arguments. */
function option(name: string): string | undefined {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const [, value] = args.splice(i, 2);
  if (value === undefined) throw new Error(`${name} needs a value`);
  return value;
}

function pickClips(): ClipName[] | 'none' {
  const all: ClipName[] = Flexoid.animations.filter((n) => n !== 'TPose');
  const groups = option('--groups');
  const clips = option('--clips');
  if (clips === 'none') return 'none';
  const want = new Set<string>(clips ? clips.split(',') : []);
  const inGroups = new Set<string>(groups ? groups.split(',') : []);
  for (const g of inGroups) if (!(CLIP_GROUPS as readonly string[]).includes(g)) throw new Error(`Unknown group "${g}". Groups: ${CLIP_GROUPS.join(', ')}`);
  for (const c of want) if (!all.includes(c as ClipName)) throw new Error(`Unknown animation "${c}"`);
  if (!groups && !clips) return all;
  return all.filter((n) => want.has(n) || inGroups.has(CLIP_INFO[n].group));
}
const animations = pickClips();
const face = args.includes('--face');
if (face) args.splice(args.indexOf('--face'), 1);

async function write(config: FlexoidConfig, out: string): Promise<void> {
  const flexoid = new Flexoid(config);
  const glb = await exportGLB(flexoid, { animations, face });
  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(out, Buffer.from(glb));
  const s = flexoid.stats();
  console.log(`${out}  ${(glb.byteLength / 1024).toFixed(0)} KB  ${Math.round(s.triangles)} triangles  ${s.meshes} meshes  ${animations === 'none' ? 0 : animations.length} animations`);
  flexoid.dispose();
}

if (!args.length) {
  console.log(`Usage: npm run export -- <preset | config.json | --all | --random [seed]> [out.glb] [--groups A,B] [--clips X,Y | none] [--face]\nPresets: ${Object.keys(PRESETS).join(', ')}`);
  process.exit(1);
}
if (args[0] === '--all') {
  for (const [name, cfg] of Object.entries(PRESETS)) await write(cfg, `${args[1] ?? 'exports'}/${name}.glb`);
} else if (args[0] === '--random') {
  const seed = Number(args[1] ?? Date.now() % 100000);
  await write(randomConfig(seed), args[2] ?? `exports/random-${seed}.glb`);
} else if (PRESETS[args[0]]) {
  await write(PRESETS[args[0]], args[1] ?? `exports/${args[0]}.glb`);
} else {
  const config = JSON.parse(readFileSync(args[0], 'utf8')) as FlexoidConfig;
  await write(config, args[1] ?? `exports/${basename(args[0]).replace(/\.json$/i, '')}.glb`);
}
