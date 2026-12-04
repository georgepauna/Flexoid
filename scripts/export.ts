/**
 * Export characters to .glb from the command line.
 *
 *   npm run export -- Knight                 → exports/Knight.glb
 *   npm run export -- my-hero.json hero.glb  → from a config saved in the workshop
 *   npm run export -- --all                  → every preset into exports/
 *   npm run export -- --random 42            → a seeded random character
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import '../src/node';
import { exportGLB, Flexoid, FlexoidConfig, PRESETS, randomConfig } from '../src';

async function write(config: FlexoidConfig, out: string): Promise<void> {
  const flexoid = new Flexoid(config);
  const glb = await exportGLB(flexoid);
  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(out, Buffer.from(glb));
  const s = flexoid.stats();
  console.log(`${out}  ${(glb.byteLength / 1024).toFixed(0)} KB  ${Math.round(s.triangles)} triangles  ${s.meshes} meshes  ${Flexoid.animations.length - 1} animations`);
  flexoid.dispose();
}

const args = process.argv.slice(2);
if (!args.length) {
  console.log(`Usage: npm run export -- <preset | config.json | --all | --random [seed]> [out.glb]\nPresets: ${Object.keys(PRESETS).join(', ')}`);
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
