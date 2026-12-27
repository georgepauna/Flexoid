// Runs the tests of what a change touches, in place of the whole suite.
//   npm run test:touched             what differs from the last commit, and files not yet added
//   npm run test:touched -- main     what the branch has changed since it left main, as well
//   npm run test:touched -- --list   says what it would run and why, and runs nothing
//   npm run test:touched -- --check  goes through AREAS as if every file had changed: every test it names is there
// AREAS says which tests are of which file: the tests that are about it, not every test that would notice. A target
// is a test file (`perform`), one `describe` of it (`animation: a hand taken to a point`), or the tests of a
// `describe` whose names begin a certain way (`catalogue: catalogue: every hat builds`). Every line that matches a
// changed file counts. A source file that no line names runs everything: give it a line.
// `docs/DEVELOPMENT.md`, "Tests", says when the whole suite is still due.
import { execSync, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ALL = '*';
/** Where every part and every preset is gone through, a share of them to a file (`tests/wardrobekit.ts`). */
const WARDROBE = readdirSync('tests').filter((f) => /^wardrobe\d+\.test\.ts$/.test(f)).map((f) => f.slice(0, -8));
/** The tests that build every part of a slot, pristine and worn out. */
const slots = (...names) => names.flatMap((s) => WARDROBE.flatMap((w) => [`${w}: catalogue: every ${s} builds`, `${w}: condition: every ${s} builds`]));
/** The tests of the presets: what they are, and every one there and back. */
const PRESETS = ['presets', ...WARDROBE.map((w) => `${w}: configuration`)];
/** Where every animal is gone through, a file to a few groups of them. */
const MENAGERIE = ['beasts', 'wilds', 'plains', 'jungles', 'waters', 'wings', 'fables'];
const AREAS = [
  // the body under everything, and how the tests are run
  [/^src\/(Flexoid|figure|index|node)\.ts$|^src\/core\/(rig|bones|turn|builder|params|math|prims|tube|solid|seat|weld)\.ts$|^src\/body\/(body|muscle|nape|shoulder|lower|hip|foot)\.ts$/, [ALL]],
  [/^(package-lock\.json|tsconfig\.json|vitest\.config\.\w+|tests\/(kit|fullspeed)\.ts)$/, [ALL]],
  // clothes: a file of one slot is that slot built, a file of many is the catalogue built
  [/^src\/parts\/(\w+)\.ts$/, (m) => ({ tops: slots('top'), bottoms: slots('bottom'), boots: slots('boots'), hats: slots('hat'), hair: [...slots('hair'), 'catalogue: look: gives a hairstyle'], hairstyles: [...slots('hair'), 'catalogue: look: gives a hairstyle', 'worlds', 'people: people: draws the people'], beards: slots('beard'), glasses: slots('glasses'), ears: slots('ears'), marks: slots('marks'), gloves: slots('gloves'), neck: slots('neck'), back: slots('back'), capes: [...slots('cape'), 'cloth'], limbs: [...slots('falseleg', 'falsehand', 'aid'), 'limbs'], gear: slots('arms', 'belt', 'harness', 'legs', 'neck') })[m[1]]],
  // (a part of any file may keep a thing: the test that every part that says so gives the point; the sporran went eight releases without)
  [/^src\/parts\/(historic|medieval|nations|empire|future|ancient|ironage|norse|caravan|americas|steppe|southasia|africa|southseas|nile|firstcities|hunters|antiquity|estates|homelands|salon|callings|fixtures|pageant|beyond|heyday|kindred|prehistoric|modern|scifi|otherfolk|everyday|casual|sport|century|wayfarer|service|wear|tear|util|types|drape|floor|tuck|all)\.ts$/, ['catalogue: catalogue', 'catalogue: look', 'wear', ...WARDROBE.flatMap((w) => [`${w}: catalogue`, `${w}: condition`]), 'carry: things kept on the body: gives a carry point']],
  // (a part of any file is described and says who wears it: four went without until the whole suite was run)
  [/^src\/parts\/\w+\.ts$/, ['presets: catalogue as data']],
  // (a preset named as another is hides it, and only the presets tests see that)
  [/^src\/parts\/(historic|medieval|nations|empire|future|ancient|ironage|norse|caravan|americas|steppe|southasia|africa|southseas|nile|firstcities|hunters|antiquity|estates|homelands|salon|callings|fixtures|pageant|beyond|heyday|kindred|prehistoric|modern|scifi|otherfolk)\.ts$/, [...PRESETS, 'worlds', 'people: people: draws a face']],
  [/^src\/parts\/(util|floor|tuck)\.ts$/, ['cloth: cloth that hangs from the hips, where the thighs are lifted under it', 'carry: things kept on the body: leaves the front of a coat']],
  [/^src\/parts\/(everyday|casual|sport|century|wayfarer|service|worlds|about|clash|all)\.ts$/, [...PRESETS, 'worlds', 'people: people: has ordinary people', 'people: people: draws the people', 'limbs: a limb missing: is in the catalogue']],
  // (the style's tiles and its dial; what the inked ones look like is asked elsewhere)
  [/^src\/(style|real|cel|flesh|studio|core\/sky|body\/(person|whisker)|anim\/calm)\.ts$/, ['style']],
  [/^src\/(style|facet\/\w+)\.ts$/, ['facet', 'style: the style of a character: is said by name']],
  [/^src\/parts\/folds\.ts$/, ['facet']],
  [/^src\/(patch|figure)\.ts$|^src\/game\/(bake|data)\.ts$|^src\/facet\/game\.ts$/, ['patch']],
  [/^src\/Flexoid\.ts$|^src\/game\/(bake|hidden|simplify|data)\.ts$|^src\/facet\/(game|index)\.ts$/, ['maker']],
  [/^src\/parts\/(pockets|things)\.ts$|^src\/carry\.ts$|^src\/anim\/(carry|handle|pockets)\.ts$/, ['carry']],
  [/^tests\/wardrobekit\.ts$/, WARDROBE],
  [/^tests\/words\.json$/, ['worlds']],
  // (the twin of a C++ game's door in TypeScript, `native/test/flexoid.ts`, is read by the one test of what a game asks of it)
  [/^native\/test\/flexoid\.ts$|^src\/anim\/(gait|clips|combat|soldier|downed|fallen|view|chores|story)\.ts$|^src\/play\.ts$/, ['timing']],
  [/^native\/test\/flexoid\.ts$|^src\/(hold|figure|carry)\.ts$|^src\/anim\/(weapons|strikes|skirmish|pose|clips|combat)\.ts$/, ['inhand']],
  [/^native\/vulkan\/glsl\/paint/, ['facet: the faceted look: is painted alike']],
  [/^native\/vulkan\/(flex|glsl|test|shaders)|^native\/vulkan\/(flexoid|facet)_shaders/, ['shared']],
  // (what the C++ makes is held to Node by `npm run native`, no other test reads that; what is tested is that nothing of src is missing there)
  [/^native\/(js|vulkan|include|test|CMakeLists|port)|^native\/src\/(test\/|WRITING)|^scripts\/(native|programs|test)\.ts$|^scripts\/test\/|^scripts\/dev\/(fingerprints|prints|hash)\.ts$|^scripts\/dev\/pow\.mjs$/, []],
  [/^src\/.*\.ts$|^native\/(src\/|order\.ts)|^tests\/fingerprints\//, ['native']],
  [/^src\/host\.ts$/, ['play', 'game', 'face', 'catalogue: look']],
  [/^src\/(config|presets|random|catalogue)\.ts$/, [...PRESETS, 'worlds', 'limbs: a limb missing: is in the catalogue']],
  [/^src\/person\.ts$/, ['people: people']],
  [/^src\/limbs\.ts$/, ['limbs']],
  [/^src\/hold\.ts$/, ['animation: things in hands', 'limbs: a limb missing: holds nothing', 'perform: flexoids that sit, handle things and say when they are done']],
  [/^src\/(cord|props\/cords|anim\/roped)\.ts$/, ['cord']],
  [/^src\/(works|props\/standing|anim\/worked)\.ts$/, ['worked']],
  [/^src\/(props\/(kitchen|home|desk|farm|trade|melee|shot|rite|arts|learn|gadget|oddments|pastimes)|anim\/(hearth|trades|rites|arts|aloft|pastimes))\.ts$/, ['trades']],
  [/^src\/props\//,['animation: things in hands', 'animation: animation: cooks, cleans', 'game: a pack of props']],
  [/^src\/handling\.ts$/, ['perform: things that say how they are handled', 'perform: things the scene has, and what the cast tells of them', 'perform: hands that show']],
  // skin, paint and ink
  [/^src\/hologram\.ts$/, ['hologram']],
  [/^src\/(paint|textures|materials)\.ts$|^src\/core\/(occlusion|weather)\.ts$/, ['catalogue: look', "catalogue: paint under a game's light", 'wear: condition: goes from pristine', 'game: game build: bakes the full build']],
  [/^src\/(cull|ink|reach)\.ts$/, ['cull', 'export', 'catalogue: ink in a game scene']],
  [/^src\/textures\.ts$/, ['cull']],
  [/^src\/ink\.ts$/, ['catalogue: ink in a game scene']],
  [/^src\/core\/bust\.ts$/, ['people: people: gives a body with a bust', 'game: live changes: keeps what hangs over a skirt']],
  [/^src\/body\/hand\.ts$/, ['people: a bare hand', 'animation: things in hands', 'perform: things that say how they are handled']],
  [/^src\/body\/(head|shapes)\.ts$|^src\/core\/face\.ts$|^src\/(expression|letters)\.ts$/, ['face', 'bearing', 'export: a face that moves', 'people: people: gives people faces', 'people: people: draws a face']],
  [/^src\/bearing\.ts$/, ['bearing']],
  [/^src\/anim\/(ahead|layer|gait|clips)\.ts$|^src\/(bearing|Flexoid|play)\.ts$/, ['ahead']],
  // files and game builds
  [/^src\/export\.ts$/, ['export', 'face: the face a clip asks for: comes back out', 'limbs: a limb missing: is a game build', 'carry: things kept on the body: writes the carry points']],
  [/^src\/game\/props\.ts$/, ['game: a pack of props']],
  [/^src\/(game\/arms|world\/firstperson)\.ts$/, ['firstperson']],
  [/^src\/anim\/(fallen|yielding|downed|combat|pose)\.ts$/, ['fallen', 'yielding']],
  [/^src\/anim\/(starved|parts|pose|living|going|handle)\.ts$/, ['starved']],
  [/^src\/anim\/(spells|parts|combat|pose|living|fallen)\.ts$/, ['spells']],
  [/^src\/anim\/(weak|spells|parts|fallen|going|pose|living)\.ts$/, ['weak']],
  [/^src\/(anim\/(standard|pose)|props\/(wind|quest|base))\.ts$/, ['standard']],
  [/^src\/anim\/(gathering|social|handle|spells|moves|pose)\.ts$/, ['gathering']],
  [/^src\/anim\/(chores|social|clips|gait|pose)\.ts$|^src\/(Flexoid|game\/pack)\.ts$/, ['workplace']],
  [/^src\/anim\/(parts|combat|pose|handle|gait)\.ts$|^native\/test\/flexoid\.ts$/, ['inparts']],
  [/^native\/test\/flexoid\.ts$|^src\/world\/(aim|look|legs|plant)\.ts$|^src\/anim\/(reach|limits)\.ts$/, ['laid']],
  [/^src\/(world\/aim|anim\/(soldier|downed|view))\.ts$/, ['soldier', 'firstperson', 'limits', 'animation']],
  [/^src\/props\/gundata\.ts$/, ['firstperson', 'soldier']],
  // (what the light door is made of, and what it must not bring along: an import is enough to break that)
  [/^src\/(play|cel|ink|paint|hologram|cull|reach|letters|hold|handling|expression|bearing|carry|style|person)\.ts$|^src\/game\/(data|lend|pack)\.ts$|^src\/core\/face\.ts$|^src\/anim\/(pose|limits|gait|fit|manner|reach)\.ts$|^src\/world\/legs\.ts$/, ['play']],
  [/^src\/game\/(?!(props|arms)\.ts)|^src\/worker\.ts$/, ['game', 'export: export', 'limbs: a limb missing: is a game build']],
  // clips, and what is laid over them
  [/^src\/anim\/(clips|chores|combat|moves|social|story|pose|fit|motion|gait|going|manner|afoot|facing|bodily|living|worked|afield|borne|quiet|company|hearth|trades|rites|arts|aloft|greetings|strikes|ahead|skirmish|dodges|hurt|fallen|yielding|starved|parts|spells|weak|standard)\.ts$/, ['style: the style of a character', 'animation', 'limits', 'face: the face a clip asks for', 'cloth: cloth that hangs from the hips, where the thighs are lifted under it', 'carry: things kept on the body: goes into a place on one side']],
  [/^src\/anim\/aid\.ts$|^scripts\/dev\/aid\.ts$/, ['limbs: a limb missing']],
  [/^src\/anim\/contact\.ts$/, ['animation: somewhere to sit', 'animation: the moments of a clip']],
  [/^src\/anim\/face\.ts$/, ['face']],
  [/^src\/anim\/respond\.ts$/, ['animation: what a clip brings about in someone else']],
  [/^src\/anim\/weight\.ts$/, ['animation: a body with weight']],
  [/^src\/anim\/layer\.ts$/, ['timing', 'animation: gestures over a gait', 'animation: several gestures at once', 'animation: clips asked for one right after the other']],
  [/^src\/anim\/reach\.ts$/, ['animation: a hand taken to a point', 'limits', 'perform: an arm that reaches as an arm does', 'world']],
  [/^src\/anim\/limits\.ts$/, ['limits', 'perform: an arm that reaches as an arm does']],
  [/^src\/anim\/(facing|going|gait|pose|limits)\.ts$|^src\/bearing\.ts$/, ['facing']],
  [/^src\/locomotion\.ts$/, ['facing', 'animation: getting about', 'world', 'perform: a flexoid with nothing under it']],
  // animals (of whichever the change touches: scripts/test.ts has them by their species)
  [/^src\/animals\/species\/\w+\.ts$/, ['animals', 'animal-game', 'stripped', ...MENAGERIE]],
  [/^src\/animals\/(?!species\/)|^scripts\/dev\/animal-faults\.ts$|^tests\/animalkit\.ts$/, ['animals', 'animal-game', 'stripped', ...MENAGERIE]],
  // a flexoid in a place
  [/^src\/world\/(perform|shots|solids)\.ts$/, ['perform']],
  [/^src\/world\/legs\.ts$/, ['world', 'limits', 'perform: an arm that reaches as an arm does', 'perform: flexoids that act']],
  [/^src\/world\/(plant|contact|climb|carry)\.ts$|^scripts\/dev\/carrybox\.ts$/, ['world', 'limits: what a body bends to: what is laid over a clip']],
  [/^src\/(anim\/quiet|world\/(look|legs)|expression)\.ts$/, ['quiet']],
  [/^src\/(world\/(borne|load|touch|legs)|anim\/borne)\.ts$|^scripts\/dev\/borne\.ts$/, ['borne']],
  [/^src\/world\/touch\.ts$|^src\/anim\/(fallen|yielding|afoot|afield)\.ts$/, ['touch']],
  [/^src\/world\/room\.ts$/, ['room', 'perform: flexoids that act: two who are sent']],
  [/^src\/world\/balance\.ts$/, ['balance']],
  [/^src\/world\/ragdoll\.ts$/, ['ragdoll', 'limits: what a body bends to: a body gone limp', 'cloth: a cape and a hem as cloth: lies down']],
  [/^src\/world\/cloth\.ts$/, ['cloth', 'hang']],
  // what hangs: how it is laid, how it swings, and what it hangs on
  [/^src\/anim\/hang\.ts$/, ['hang', 'cloth', 'animation: animation', 'export: export']],
  [/^src\/parts\/lie\.ts$/, ['hang', ...slots('neck', 'belt', 'hip'), 'game: live changes']],
  [/^src\/core\/ear\.ts$/, [...slots('ears'), 'hang', 'people: people: gives people faces']],
  [/^scripts\/dev\/through\.ts$/, ['catalogue: look: keeps the seat of the trousers', 'catalogue: look: hangs a coat']],
  // a test that changed is run itself; the rest (demo, docs, scripts, the app) has no test: `npm run typecheck`
  [/^tests\/(\w+)\.test\.ts$/, (m) => [m[1]]],
  // (the one part of the page that is logic and no picture: a cast file read, tuned and written back)
  [/^demo\/castfile\.ts$/, ['castfile']],
  [/^(demo|docs|scripts|android|\.claude|\.github|\.vscode)\/|^[^/]+\.(md|html|json|ts|cjs|mjs)$|^\.[^/]+$/, []],
];

const args = process.argv.slice(2), check = args.includes('--check'), list = check || args.includes('--list'), since = args.find((a) => !a.startsWith('--'));
// (a flag it does not know runs nothing: a slip of the hand is not a run of the whole suite)
const odd = args.find((a) => a.startsWith('--') && a !== '--list' && a !== '--check');
if (odd) throw new Error(`${odd}: no such flag (--list, --check)`);
const git = (cmd) => execSync(`git ${cmd}`, { encoding: 'utf8' }).split('\n').map((s) => s.trim()).filter(Boolean);
const changed = new Set(check ? git('ls-files src tests scripts') : [...git('diff --name-only HEAD'), ...git('ls-files --others --exclude-standard')]);
if (since) for (const f of git(`diff --name-only ${git(`merge-base ${since} HEAD`)[0]} HEAD`)) changed.add(f);

// what each test file has: its `describe`s and the tests of each (a test made in a loop, by the part of its name that is written out)
const TEST = /^\s+it(?:\.\w+(?:\((?:[^()]|\([^()]*(?:\([^()]*\)[^()]*)*\))*\))?)?\((['"`])(.*?)(?:\$\{|%s|\1)/;
// (and a loop several files share is a function of a file that is no test itself: `describe('each animal', () => eachOf('air'))`)
const kits = new Map();
for (const f of readdirSync('tests').filter((f) => f.endsWith('kit.ts'))) {
  let of = null;
  for (const line of readFileSync(`tests/${f}`, 'utf8').split('\n')) {
    const d = /^export function (\w+)\(/.exec(line), t = TEST.exec(line);
    if (d) kits.set(d[1], (of = []));
    else if (t && of) of.push(t[2]);
  }
}
const files = new Map();
for (const f of readdirSync('tests').filter((f) => f.endsWith('.test.ts'))) {
  const has = new Map();
  let of = null;
  for (const line of readFileSync(`tests/${f}`, 'utf8').split('\n')) {
    const d = /^describe\((['"])(.*?)\1, (?:\(\) => (\w+)\()?/.exec(line), t = TEST.exec(line);
    if (d) has.set(d[2], (of = [...(kits.get(d[3]) ?? [])]));
    else if (t && of) of.push(t[2]);
  }
  files.set(f.slice(0, -8), has);
}

const want = new Map(), why = [];
let all = false;
for (const path of [...changed].sort()) {
  let named = false;
  const of = new Set();
  for (const [re, to] of AREAS) {
    const m = re.exec(path), tests = m && (typeof to === 'function' ? to(m) : to);
    if (!tests) continue;
    named = true;
    for (const t of tests) of.add(t);
  }
  if (!named && !path.startsWith('src/')) continue;
  if (!named || of.has(ALL)) (all = true), why.push(`${path}: everything${named ? '' : ' (no line in AREAS names it)'}`);
  else if (of.size) why.push(`${path}:\n    ${[...of].join('\n    ')}`);
  for (const t of of) {
    if (t === ALL) continue;
    const [file, part, test] = t.split(': '), has = files.get(file), stale = (what) => new Error(`${what}, which AREAS in scripts/dev/touched.mjs names for ${path}, is not there any more`);
    // (a test file that has been taken away is not run)
    if (!has && path.startsWith('tests/')) continue;
    if (!has) throw stale(`tests/${file}.test.ts`);
    if (part && !has.has(part)) throw stale(`describe '${part}' of tests/${file}.test.ts`);
    if (test && !has.get(part).some((name) => name.startsWith(test) || test.startsWith(name))) throw stale(`a test '${test}…' in '${part}' of tests/${file}.test.ts`);
    // (a whole file takes in its parts, a whole `describe` its tests)
    const names = want.get(file) ?? want.set(file, new Set()).get(file);
    for (const p of part ? [part] : has.keys()) names.add(test ? `${p} > ${test}` : `${p} > `);
  }
}

if (check) {
  const none = why.filter((w) => w.endsWith('names it)'));
  console.log(`every test AREAS names is there (${changed.size} files gone through)`);
  if (none.length) console.log(['with no line of their own, so running everything:', ...none].join('\n  '));
  process.exit(0);
}
console.log(why.length ? why.join('\n') : 'nothing changed that has a test');
if (!all && !want.size) process.exit(0);
const names = [...new Set([...want.values()].flatMap((s) => [...s]))].filter((n, _, a) => !a.some((o) => o !== n && n.startsWith(o)));
// (scripts/test.ts has the wardrobe by the files of parts and the animals by their species, and runs of those only what has changed)
const programs = [...new Set([...want.keys()].flatMap((f) => (WARDROBE.includes(f) ? ['parts-', '=presets-all'] : MENAGERIE.includes(f) ? ['animal-'] : [`=${f}`])))];
const run = all ? [] : [...programs, '-t', `^(?:${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`];
console.log(`\n${list ? 'would run' : 'running'} ${all ? 'the whole suite' : `${names.length} group${names.length > 1 ? 's' : ''} of tests in ${[...want.keys()].join(', ')}`}\n`);
if (list) process.exit(0);
process.exit(spawnSync(process.execPath, [fileURLToPath(import.meta.resolve('tsx/cli')), 'scripts/test.ts', ...run], { stdio: 'inherit' }).status ?? 1);
