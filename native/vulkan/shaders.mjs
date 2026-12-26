// Makes the shaders of the Vulkan renderer into headers, which are kept in the repository so that a game needs no compiler
// of shaders: `node native/vulkan/shaders.mjs [glslc]`, after any change in glsl/, test/ or flex/*.glsl. glslc comes with the Vulkan
// SDK. (What is made of the shared folder comes with it from Flexitect as it is, and is never made here.) `--check` makes nothing
// and says what is older than its GLSL, or was changed in flex/ (`tests/shared.test.ts`).
//
// A game that does something to the surface of its figures writes a text for that (glsl/surface.glsl says what is in one) and makes
// the shaders with it into a folder of its own: `node native/vulkan/shaders.mjs [glslc] --surface <file.glsl> --into <header.h>`.
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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
/** The same for figures with a surface text of a game's in them: with what is common alone, and with all of it; also the holes by themselves (a `discard` in a shader has a card paint what is hidden too, though it never comes to it), and a line round them. */
const SURFACED = [['figure_vert', 'figure.vert'], ['shade_vert', 'shade.vert'], ['line_vert', 'figure.vert', '-DLINE'], ['few_frag', 'figure.frag', '-DSURFACE_FEW'], ['few_ink_frag', 'figure.frag', '-DSURFACE_FEW', '-DINK'], ['figure_frag', 'figure.frag'], ['figure_ink_frag', 'figure.frag', '-DINK'], ['glass_frag', 'figure.frag', '-DGLASS', '-DSURFACE_HOLES'], ['glass_ink_frag', 'figure.frag', '-DGLASS', '-DSURFACE_HOLES', '-DINK'], ['cut_frag', 'cut.frag'], ['line_frag', 'line.frag'], ['line_ink_frag', 'line.frag', '-DINK'],
  // (of flat triangles; the holes and the line are the same for them)
  ['facet_vert', 'facet.vert'], ['facet_few_frag', 'facet.frag', '-DSURFACE_FEW'], ['facet_few_ink_frag', 'facet.frag', '-DSURFACE_FEW', '-DINK'], ['facet_frag', 'facet.frag'], ['facet_ink_frag', 'facet.frag', '-DINK'], ['pane_frag', 'facet.frag', '-DGLASS', '-DSURFACE_HOLES'], ['pane_ink_frag', 'facet.frag', '-DGLASS', '-DSURFACE_HOLES', '-DINK']];
/** The surface text of the test program, and its header. */
const TESTED = ['test/scorch.glsl', 'test/scorch.h'];
const sumWith = (at, text) => sourcesOf(join(at, 'glsl'), [...SURFACED, ['', resolve(text)]]);
/** What of a folder like this one is not as it should be. */
export const forgotten = (at = HERE) => [
  ...faults(join(at, 'flex')),
  ...[...HEADERS.map(([to, , folder, list]) => [to, sourcesOf(join(at, folder), list)]), [TESTED[1], sumWith(at, join(at, TESTED[0]))]].filter(([to, sum]) => saidSources(join(at, to)) !== sum).map(([to]) => `${to} is older than its GLSL`),
];
/** Makes the shaders of figures with a surface text in them into a header, which has them as `flexoid::SURFACED`. */
export function surfaceInto(text, to, glslc) {
  // (the shaders ask for `<surface>`, whatever it is called and wherever it lies; what it includes is looked for beside it)
  const dir = mkdtempSync(join(tmpdir(), 'flexsurface')), made = join(dir, 'made.h');
  copyFileSync(text, join(dir, 'surface'));
  const space = [`${SPV}\n#include "flexoid_view.h"\nnamespace flexoid {\nnamespace surfaced {`, `}  // namespace surfaced\ninline constexpr SurfaceShaders SURFACED{${SURFACED.map(([name]) => `{SPV(surfaced::${name})}`).join(', ')}};\n}  // namespace flexoid`];
  shadersInto(made, space, join(HERE, 'glsl'), SURFACED.map((s) => [...s, '-DSURFACE', `-I${dir}`, `-I${dirname(resolve(text))}`]), glslc);
  const now = readFileSync(made, 'utf8').replace(/adds up to [0-9a-f]{8}/, `adds up to ${sumWith(HERE, text)}`), was = existsSync(to) ? readFileSync(to, 'utf8') : '';
  if (was.replaceAll('\r\n', '\n') !== now) writeFileSync(to, now);
  rmSync(dir, { recursive: true });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), take = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : undefined), text = take('--surface'), to = take('--into');
  if (text && to) surfaceInto(text, to, args[0]);
  else if (text || to) console.error('--surface <file.glsl> and --into <header.h> go together'), (process.exitCode = 1);
  else {
    if (args[0] !== '--check') for (const [to, space, folder, list] of HEADERS) shadersInto(join(HERE, to), space, join(HERE, folder), list, args[0]);
    if (args[0] !== '--check') surfaceInto(...TESTED.map((f) => join(HERE, f)), args[0]);
    for (const f of forgotten()) console.error(f), (process.exitCode = 1);
  }
}
