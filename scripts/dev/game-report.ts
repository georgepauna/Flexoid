/**
 * Full build against game build, as numbers: meshes (draw calls), triangles
 * and .glb sizes with 20 clips, without clips, and for the clips alone; each
 * also as the smaller file the export options make of it.
 *
 *   npx tsx scripts/dev/game-report.ts                       the four default presets
 *   npx tsx scripts/dev/game-report.ts Knight Wizard --triangles 5000 --bones few
 *   npx tsx scripts/dev/game-report.ts --lod 0               the full build baked, against the full build
 */
import '../../src/node';
import { ClipName, exportClips, exportGLB, Flexoid, GameOptions, PRESETS } from '../../src';

const args = process.argv.slice(2);
const option = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i < 0 ? undefined : args.splice(i, 2)[1];
};
const game: GameOptions = {};
const lod = option('--lod');
if (lod) game.lod = Number(lod) as 0 | 1 | 2 | 3;
const triangles = option('--triangles');
if (triangles) game.triangles = Number(triangles);
const atlas = option('--atlas');
if (atlas) game.atlas = Number(atlas);
const bones = option('--bones');
if (bones === 'few') game.bones = 'few';
// level 0 is the full build as it stands; the others are measured against the Workshop's usual density
const detail = game.lod === 0 ? 1 : 0.6;
const label = game.lod === undefined ? 'game' : `level ${game.lod}`;
const CLIPS: ClipName[] = ['Idle', 'Walk', 'Run', 'Sneak', 'Carry', 'Jump', 'Sit', 'Crouch', 'Sleep', 'Wave', 'Talk', 'Nod', 'PickUp', 'Interact', 'Give', 'Eat', 'Drink', 'Chop', 'Dig', 'Gather'];
const kb = (b: ArrayBuffer) => `${(b.byteLength / 1024).toFixed(0)} KB`;
const meshes = (glb: ArrayBuffer) => JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true)))).meshes.length;
const SMALL = { merge: true, quantize: true, faceResolution: 256, faceNormalMap: false };

console.log('| | meshes | triangles | .glb, 20 clips | .glb, no clips | build |');
console.log('|---|---|---|---|---|---|');
const names = args.length ? args : ['Astronaut', 'Salvager', 'Farmhand', 'Woodsman'];
for (const name of names) {
  const cfg = PRESETS[name];
  if (!cfg) throw new Error(`No preset "${name}"`);
  let t = performance.now();
  const full = new Flexoid({ ...cfg, detail });
  const tf = performance.now() - t;
  t = performance.now();
  const g = new Flexoid(cfg, { game });
  const tg = performance.now() - t;
  const row = async (label: string, f: Flexoid, how: object, ms?: number) => {
    const bare = await exportGLB(f, { ...how, animations: 'none' });
    console.log(`| ${name}, ${label} | ${meshes(bare)} | ${Math.round(f.stats().triangles)} | ${kb(await exportGLB(f, { ...how, animations: CLIPS }))} | ${kb(bare)} | ${ms === undefined ? '' : Math.round(ms) + ' ms'} |`);
  };
  await row(`full at detail ${detail}`, full, {}, tf);
  await row('full, merged and quantized, face at 256', full, SMALL);
  await row(label, g, {}, tg);
  await row(`${label}, quantized`, g, { quantize: true });
  if (name === names[0]) console.log(`| the 20 clips alone | | | ${kb(await exportClips(g, { animations: CLIPS }))} | | |`);
  full.dispose();
  g.dispose();
}
