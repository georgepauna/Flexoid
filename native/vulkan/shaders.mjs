// Makes the shaders of the Vulkan renderer into headers, which are kept in the repository so that a game needs no compiler
// of shaders: `node native/vulkan/shaders.mjs [glslc]`, after any change in glsl/, test/ or flex/*.glsl. glslc comes with the Vulkan
// SDK. (What is made of the shared folder comes with it from Flexitect as it is, and is never made here.) `--check` makes nothing
// and says what is older than its GLSL, or was changed in flex/ (`tests/shared.test.ts`).
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SPV, faults, saidSources, shadersInto, sourcesOf } from './flex/flex_make.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
/** Each header, what stands round its shaders, the folder of their GLSL, and for each its name, its file and what is defined for it. */
const HEADERS = [
  ['flexoid_shaders.h', [`${SPV}\nnamespace flexoid {`, '}  // namespace flexoid'], 'glsl', [['figure_vert', 'figure.vert'], ['shade_vert', 'shade.vert'], ['figure_frag', 'figure.frag'], ['figure_ink_frag', 'figure.frag', '-DINK'], ['glass_frag', 'figure.frag', '-DGLASS'], ['glass_ink_frag', 'figure.frag', '-DGLASS', '-DINK']]],
  ['facet_shaders.h', [`${SPV}\nnamespace flexoid {`, '}  // namespace flexoid'], 'glsl', [['facet_vert', 'facet.vert'], ['facet_frag', 'facet.frag'], ['facet_ink_frag', 'facet.frag', '-DINK'], ['pane_frag', 'facet.frag', '-DGLASS'], ['pane_ink_frag', 'facet.frag', '-DGLASS', '-DINK']]],
  ['test/shaders.h', [SPV, ''], 'test', [['sky_vert', 'sky.vert'], ['ground_vert', 'ground.vert'], ['sky_frag', 'sky.frag'], ['sky_ink_frag', 'sky.frag', '-DINK'], ['ground_frag', 'ground.frag'], ['ground_ink_frag', 'ground.frag', '-DINK']]],
];
/** What of a folder like this one is not as it should be. */
export const forgotten = (at = HERE) => [...faults(join(at, 'flex')), ...HEADERS.filter(([to, , folder, list]) => saidSources(join(at, to)) !== sourcesOf(join(at, folder), list)).map(([to]) => `${to} is older than its GLSL`)];
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // (what is as its GLSL says stays as it is: another glslc makes other code of the same source, and every picture would be a hair different)
  if (process.argv[2] !== '--check') for (const [to, space, folder, list] of HEADERS) if (!existsSync(join(HERE, to)) || saidSources(join(HERE, to)) !== sourcesOf(join(HERE, folder), list)) shadersInto(join(HERE, to), space, join(HERE, folder), list, process.argv[2]);
  for (const f of forgotten()) console.error(f), process.exitCode = 1;
}
