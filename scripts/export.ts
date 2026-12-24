/**
 * Export characters to .glb from the command line.
 *
 *   npm run export -- Knight                 → exports/Knight.glb
 *   npm run export -- my-hero.json hero.glb  → from a description saved from the page
 *   npm run export -- --all                  → every preset into exports/
 *   npm run export -- --random 42            → a seeded random character
 *
 * The file carries every animation unless told otherwise:
 *
 *   npm run export -- Knight --groups Basics,Move,Fight
 *   npm run export -- Knight --clips Idle,Walk,Run,Jump
 *   npm run export -- Knight --clips none
 *
 * and, with --face, the shapes of a face that moves (expressions, eyes that look, blinks, a mouth that talks),
 * in a game build as well; each clip's own face is in its extras either way
 * (--no-sparse writes them out for every vertex, for a loader that cannot read sparse accessors):
 *
 *   npm run export -- Knight --face
 *
 * For a game: one mesh and one texture at a triangle budget, and smaller files.
 *
 *   npm run export -- Knight --game                  → the game-ready build (level 1: 8000 triangles)
 *   npm run export -- Knight --lod 0                 → the full build baked, for close-ups
 *   npm run export -- Knight --lod 2                 → 5000 triangles, a 512 px texture, 38 bones (3: 2500, 256)
 *   npm run export -- Knight --game --triangles 5000 --atlas 512 --few-bones
 *                                                    → or any of a level's settings by hand (--tolerance 0.001, --all-bones)
 *   npm run export -- Knight --merge --quantize --face-resolution 256 --no-face-normal
 *                                                    → the full build, in a smaller file
 *   npm run export -- Knight clips.glb --clips-only  → skeleton and clips, to share between bodies
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import '../src/node';
import { CLIP_GROUPS, CLIP_INFO, ClipName, exportClips, exportGLB, ExportOptions, Flexoid, FlexoidConfig, GameOptions, PRESETS, randomConfig } from '../src';

const args = process.argv.slice(2);

/** Take `--name value` out of the arguments. */
function option(name: string): string | undefined {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const [, value] = args.splice(i, 2);
  if (value === undefined) throw new Error(`${name} needs a value`);
  return value;
}

/** Take `--name` out of the arguments; true if it was there. */
function flag(name: string): boolean {
  const i = args.indexOf(name);
  if (i >= 0) args.splice(i, 1);
  return i >= 0;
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
const number = (name: string) => {
  const v = option(name);
  if (v !== undefined && !(Number(v) > 0)) throw new Error(`${name} needs a number`);
  return v === undefined ? undefined : Number(v);
};
const lodArg = option('--lod');
if (lodArg !== undefined && !['0', '1', '2', '3'].includes(lodArg)) throw new Error('--lod is 0, 1, 2 or 3');
const lod = lodArg === undefined ? undefined : (Number(lodArg) as 0 | 1 | 2 | 3);
const triangles = number('--triangles'), atlas = number('--atlas'), tolerance = number('--tolerance');
const bones = flag('--few-bones') ? 'few' : flag('--all-bones') ? 'all' : undefined;
const game: GameOptions | null = flag('--game') || lod !== undefined || triangles || atlas || tolerance || bones ? { lod, triangles, atlas, tolerance, bones } : null;
const how: ExportOptions = { merge: flag('--merge'), quantize: flag('--quantize'), faceResolution: number('--face-resolution'), face: flag('--face'), faceNormalMap: !flag('--no-face-normal'), inkIds: !flag('--no-ink-ids'), sparse: !flag('--no-sparse') };
const clipsOnly = flag('--clips-only');

async function write(config: FlexoidConfig, out: string): Promise<void> {
  const flexoid = new Flexoid(config, game ? { game: { ...game, face: how.face } } : {});
  const glb = clipsOnly ? await exportClips(flexoid, { animations }) : await exportGLB(flexoid, { ...how, animations });
  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(out, Buffer.from(glb));
  // count what is in the file: merging and --clips-only change it
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
  const shape = clipsOnly ? `${json.nodes.length} bones` : `${Math.round(flexoid.stats().triangles)} triangles  ${json.meshes.length} meshes`;
  console.log(`${out}  ${(glb.byteLength / 1024).toFixed(0)} KB  ${shape}  ${json.animations?.length ?? 0} animations`);
  flexoid.dispose();
}

if (!args.length) {
  console.log(`Usage: npm run export -- <preset | config.json | --all | --random [seed]> [out.glb] [--groups A,B] [--clips X,Y | none]
  [--game] [--lod 0-3] [--triangles N] [--tolerance M] [--atlas N] [--few-bones | --all-bones] [--merge] [--quantize] [--face] [--no-sparse] [--face-resolution N] [--no-face-normal] [--no-ink-ids] [--clips-only]\nPresets: ${Object.keys(PRESETS).join(', ')}`);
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
