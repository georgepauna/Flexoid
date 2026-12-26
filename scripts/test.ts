// The whole suite, and of it only what has to be asked again. Every test file is a program with what it needs of src/ in it
// (scripts/programs.ts). A test that passed in a program as it is now is not run again, and a file that takes long is dealt out
// to several processes.
//   npm test                          every test
//   npm test -- carry animation       of these files alone (a part of the name will do; `=play` is that name and no longer one)
//   npm test -- -t "every top"        those of this name alone; that they passed is not kept, there are others in the file
//   npm test -- --again               all of it, whatever passed before
//   npm test -- --list                what would be run, and nothing else
//   npm test -- --jobs 12             so many processes; unless said, eight, and more only where cores idle
// `npx vitest run tests/x.test.ts` runs a file as it is, with nothing kept and nothing cut out.
//
// Each test is first asked in a program without the clips and the world. What asks for them all the same is asked again in one
// that has them, and from then on there: so a new clip has those tests run that use clips, and no others.
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { SourceMap } from 'node:module';
import { relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { TestCase, TestModule, TestSpecification } from 'vitest/node';
import { at, brought, type Of, pooled, program, ROOT, roomNow, sha } from './programs';
import { ASK } from './test/fs';
import type { Share } from './test/vitest';

/** What a program does without, from the least that is tried to everything there is. */
const LEVELS = [['src/anim/clips.ts', 'src/world'], ['src/world'], []];
/** What goes to the disk by ways that are not written down (scripts/test/fs.ts), so that nobody can say whether it is as it was. */
const ALWAYS = ['native', 'shared'];

interface Unit { name: string; entry: string; of: Of; always?: boolean }
const INSTEAD = { vitest: 'scripts/test/vitest.ts', 'node:fs': 'scripts/test/fs.ts' }, KEPT = at('.kept/tests'), RUN = `${KEPT}/run`;
const files = readdirSync(at('tests')).filter((f) => f.endsWith('.test.ts')).map((f) => f.slice(0, -8)), text = (f: string) => readFileSync(at(`tests/${f}.test.ts`), 'utf8');
const written = (name: string, code: string, of: Of): Unit => ({ name, entry: `${name}.test.ts`, of: { ...of, written: { [`${name}.test.ts`]: code } } });

/** Which parts each file of parts brings, by asking the list of them after every file. */
async function partsBy(): Promise<[string, [string, string][]][]> {
  const names = brought('parts'), mark = (f: string) => `import { listParts, SLOTS } from '../src/parts/types'; const g = globalThis; g.__seen ??= new Set();
(g.__parts ??= []).push(['${f}', SLOTS.flatMap((s) => listParts(s).map((p) => [s, p.id])).filter((p) => !g.__seen.has(p.join()) && g.__seen.add(p.join()))]);`;
  const { text } = await program('index.ts', { written: { 'index.ts': names.map((f) => `import '../src/parts/${f}'; import 'after ${f}';`).join('\n'), ...Object.fromEntries(names.map((f) => [`after ${f}`, mark(f)])) } });
  writeFileSync(`${KEPT}/parts.mjs`, text);
  await import(pathToFileURL(`${KEPT}/parts.mjs`).href);
  return (globalThis as unknown as { __parts: [string, [string, string][]][] }).__parts.filter(([, of]) => of.length);
}
async function units(): Promise<Unit[]> {
  // (the wardrobe goes by the files of parts, the animals by the species: a change to one asks for that one alone)
  const wardrobe = files.filter((f) => /^wardrobe\d/.test(f)), animals = files.filter((f) => /^describe\('each animal', \(\) => eachOf\(/m.test(text(f)));
  return [
    ...(await partsBy()).map(([file, parts]) => written(`parts-${file}`, `import { partsOf } from './wardrobekit';\npartsOf('${file}', ${JSON.stringify(parts)});`, { only: { parts: [file, 'about'] } })),
    written('presets-all', `import { describe } from 'vitest';\nimport { everyPreset } from './wardrobekit';\ndescribe('configuration', () => { for (let i = 1; i <= ${wardrobe.length}; i++) everyPreset(i); });`, {}),
    ...brought('species').map((id) => written(`animal-${id}`, `import { describe } from 'vitest';\nimport { each } from './animalkit';\ndescribe('each animal', () => each(['${id}']));`, { only: { species: [id] } })),
    ...files.filter((f) => !wardrobe.includes(f) && !animals.includes(f)).map((f): Unit => ({ name: f, entry: `tests/${f}.test.ts`, of: {}, always: ALWAYS.includes(f) })),
  ];
}

/** What passed in a program: which it was and of what files, what its tests read and what that said, how long it all took. */
interface Passed { key: string; made: string; stamps: Record<string, string>; reads: Record<string, string>; seconds: number; tests: string[] }
/** Of a test file: its tests, and by level what passed. */
interface Known { tests: string[]; levels: (Passed | null)[] }
const FILE = `${KEPT}/passed.json`, known: Record<string, Known> = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
const says = (ask: string): string => { const [how, path, o] = JSON.parse(ask) as [string, string, unknown]; try { return sha(JSON.stringify(ASK[how](path.startsWith('file:') ? (new URL(path) as unknown as string) : path, o ?? undefined))).slice(0, 16); } catch { return 'nothing'; } };
const stamps = new Map<string, string>(), stamp = (f: string): string => stamps.get(f) ?? stamps.set(f, existsSync(at(f)) ? `${statSync(at(f)).mtimeMs} ${statSync(at(f)).size}` : '').get(f)!;

const maps = new Map<string, SourceMap>();
/** A line of a stack with the place in the sources in it, where it is one of a program. */
const placed = (line: string): string => line.replace(/(?:file:\/\/\/)?[^\s(]*\/programs\/([^/\s]+\.mjs):(\d+):(\d+)/, (as, f: string, row: string, col: string) => {
  const map = maps.get(f) ?? maps.set(f, new SourceMap(JSON.parse(readFileSync(`${RUN}/programs/${f}.map`, 'utf8')))).get(f)!, e = map.findEntry(+row - 1, +col - 1);
  return 'originalSource' in e ? `${relative(ROOT, resolve(`${RUN}/programs`, e.originalSource)).replaceAll('\\', '/')}:${e.originalLine + 1}:${e.originalColumn + 1}` : as;
});
/** Says what fails as soon as it does, and now and then how far it is. */
function telling(all: number) {
  const from = performance.now(), wrong = (what: string, errors: readonly { message?: string; stack?: string; diff?: string }[]) => {
    console.log(`\nFAILED ${what}`);
    for (const e of errors) console.log(`  ${[e.message, e.diff, ...(e.stack ?? '').split('\n').filter((l) => /^\s+at .*:\d+/.test(l)).map(placed).filter((l) => !/node_modules|node:|\.kept.tests.run.shares|scripts.test.vitest/.test(l)).slice(0, 8)].filter(Boolean).join('\n').replaceAll('\n', '\n  ')}`);
  };
  let done = 0, said = 0;
  return {
    onTestCaseResult: (t: TestCase) => { const r = t.result(); if (r.state === 'failed') wrong(`${unitOf(t.module.moduleId).split('@')[0]}: ${t.fullName}`, r.errors); },
    onTestModuleEnd: (m: TestModule) => {
      if (m.errors().length) wrong(unitOf(m.moduleId).split('@')[0], m.errors());
      if (++done < all && done / all >= said + 0.1) said = done / all, console.log(`${Math.round(said * 100)} % (${((performance.now() - from) / 1000).toFixed(0)} s)`);
    },
    onTestRunEnd: (_: unknown, errors: readonly { message?: string; stack?: string }[]) => { if (errors.length) wrong('outside every test', errors); },
  };
}
const unitOf = (path: string): string => path.split('/').pop()!.replace(/\.\d+of\d+\.test\.mjs$/, '');

/** Tests of a file to be asked at a level: these, or all but those that are asked at another. */
interface Due { unit: Unit; level: number; at: string[] | null; not: string[]; passed: Passed; shares: number; long: number }
async function run(): Promise<void> {
  const args = process.argv.slice(2), after = (...flags: string[]) => flags.map((f) => args.indexOf(f)).filter((i) => i >= 0).map((i) => args[i + 1])[0], again = args.includes('--again');
  const name = after('-t'), jobs = after('--jobs'), only = args.filter((a) => !a.startsWith('-') && a !== name && a !== jobs), odd = args.find((a) => a.startsWith('-') && !['-t', '--jobs', '--again', '--list'].includes(a));
  if (odd) throw new Error(`${odd}: no such flag (-t, --jobs, --again, --list)`);
  const t0 = performance.now(), since = () => `${((performance.now() - t0) / 1000).toFixed(0)} s`;
  mkdirSync(KEPT, { recursive: true });
  const every = await units(), all = every.filter((u) => !only.length || only.some((o) => (o.startsWith('=') ? u.name === o.slice(1) : u.name.includes(o))));
  if (!all.length) throw new Error(`no test file is called ${only.join(' or ')}`);
  // (packages are not in the programs, and Node is under them)
  const ground = [process.version, process.platform, readFileSync(at('package-lock.json'), 'utf8')].join('\n'), made = sha(ground, ...['scripts/programs.ts', 'scripts/test.ts'].map((f) => readFileSync(at(f), 'utf8')));
  /** What is to be run of a file at a level, if it is not as it was when it passed. */
  const due = async (unit: Unit, level: number, at_: string[] | null, not: string[], was: Passed | null | undefined): Promise<Due | null> => {
    const same = (p: Passed) => !again && !unit.always && (!at_ || at_.every((t) => p.tests.includes(t))) && Object.entries(p.reads).every(([ask, said]) => says(ask) === said);
    const how = sha(made, unit.of.written?.[unit.entry] ?? '');
    // (nobody touched one of its files: it need not even be made)
    if (was && was.made === how && Object.entries(was.stamps).every(([f, s]) => stamp(f) === s) && same(was)) return null;
    const label = `${unit.name}@${level}`, to = `${RUN}/programs/${label}.mjs`;
    const { text, map, reaches, files } = await program(unit.entry, { ...unit.of, without: LEVELS[level], to, instead: unit.always ? { vitest: INSTEAD.vitest } : INSTEAD }), key = sha(ground, text);
    const blind = reaches.filter((f) => f !== 'scripts/dev/hash.ts' && f !== 'scripts/test/fs.ts');
    if (blind.length && !unit.always) throw new Error(`${unit.name}: ${blind.join(', ')} goes to the disk or starts something: it belongs under ALWAYS in scripts/test.ts`);
    const passed: Passed = { key, made: how, stamps: Object.fromEntries(files.map((f) => [f, stamp(f)])), reads: {}, seconds: was?.seconds ?? 60, tests: [] };
    if (was?.key === key && same(was)) return Object.assign(was, { made: how, stamps: passed.stamps }), null;
    mkdirSync(`${RUN}/programs`, { recursive: true });
    writeFileSync(to, `${text}\n//# sourceMappingURL=${label}.mjs.map\n`), writeFileSync(`${to}.map`, map);
    return { unit, level, at: at_, not, passed, long: passed.seconds, shares: Math.max(1, Math.min(at_?.length ?? was?.tests.length ?? 6, 16, Math.round(passed.seconds / 30))) };
  };
  rmSync(RUN, { recursive: true, force: true });
  const now: Record<string, Known> = Object.fromEntries(all.map((u) => [u.name, { tests: known[u.name]?.tests ?? [], levels: LEVELS.map((_, i) => known[u.name]?.levels[i] ?? null) }]));
  let round = (await pooled(all.flatMap((unit) => LEVELS.map((_, level) => async () => {
    // (each test where it passed, and what is new at the least of those; where nothing is known all of it begins with the least there is)
    const { levels } = now[unit.name], least = Math.max(0, levels.findIndex((l) => l?.tests.length));
    if (level !== least && !levels[level]?.tests.length) return null;
    return level === least ? due(unit, level, null, levels.flatMap((l, i) => (i === level ? [] : (l?.tests ?? []))), levels[level]) : due(unit, level, levels[level]!.tests, [], levels[level]);
  })), 8)).filter((d) => !!d);
  if (args.includes('--list')) return void (round.forEach((d) => console.log(`  ${d.unit.name}, ${['without clips and world', 'without the world', 'with everything'][d.level]} (${d.long.toFixed(0)} s in ${d.shares})`)), console.log(`${round.length} programs to run`));
  const save = () => { if (!name) writeFileSync(FILE, JSON.stringify({ ...Object.fromEntries(Object.entries(known).filter(([n]) => every.some((u) => u.name === n))), ...now })); };
  const total = () => all.reduce((n, u) => n + now[u.name].tests.length, 0), bad = new Set<string>();
  console.log(round.length ? `${round.length} programs to run, ${all.length} test files looked at (${since()})` : `every program is as it was when it passed: ${total()} tests (${since()})`);
  const passing = new Set<string>();
  while (round.length) {
    const lasts = new Map<string, number>();
    for (const f of ['shares', 'said']) rmSync(`${RUN}/${f}`, { recursive: true, force: true }), mkdirSync(`${RUN}/${f}`, { recursive: true });
    for (const { unit, level, at, not, shares, long } of round) for (let nth = 0; nth < shares; nth++) {
      const label = `${unit.name}@${level}`, share: Share = { nth, of: shares, at, not, seen: [], mine: 0, said: {}, whole: false };
      lasts.set(`${label}.${nth + 1}of${shares}`, long / shares);
      writeFileSync(`${RUN}/shares/${label}.${nth + 1}of${shares}.test.mjs`, `import * as vitest from 'vitest';
import { writeFileSync } from 'node:fs';
globalThis.__vitest = vitest;
const share = (globalThis.__share = ${JSON.stringify(share)}), say = () => writeFileSync(${JSON.stringify(`${RUN}/said/${label}.${nth}.json`)}, JSON.stringify({ share, reads: [...(globalThis.__read ?? [])] }));
// (one that is without something before its first test has nothing to run, and nothing after it is run then: it is said here)
try { await import('../programs/${label}.mjs'); } catch (e) { if (!globalThis.__cut) throw e; share.whole = true, say(); }
// (what stands in a \`describe\` is counted when that is gone through, after this file; and a file has to have a test)
vitest.describe('share', () => { if (share.mine <= ${nth}) vitest.it.skip('nothing left for this one', () => {}); });
vitest.afterAll(say);
`);
    }
    const expected = (s: TestSpecification) => lasts.get(s.moduleId.split('/').pop()!.replace('.test.mjs', '')) ?? 0, many = Number(jobs ?? (await roomNow())), { startVitest } = await import('vitest/node');
    const vitest = await startVitest('test', [], {
      config: false, root: ROOT, watch: false, environment: 'node', testTimeout: 60000, hookTimeout: 60000, globalSetup: [at('tests/fullspeed.ts')], include: ['.kept/tests/run/shares/*.test.mjs'], exclude: [], testNamePattern: name, passWithNoTests: true,
      pool: 'forks', maxWorkers: many, cache: false, reporters: [telling(lasts.size)], server: { deps: { external: [/\.kept\/tests\/run\/programs\//] } },
      sequence: { sequencer: class { async shard(f: TestSpecification[]) { return f; } async sort(f: TestSpecification[]) { return [...f].sort((a, b) => expected(b) - expected(a)); } } },
    });
    const modules = new Map<string, TestModule[]>();
    for (const m of vitest.state.getTestModules()) (modules.get(unitOf(m.moduleId)) ?? modules.set(unitOf(m.moduleId), []).get(unitOf(m.moduleId))!).push(m);
    if (vitest.state.getUnhandledErrors().length) bad.add('something outside every test');
    await vitest.close();
    const next: Due[] = [];
    for (const { unit, level, at, not, shares, passed } of round) {
      const label = `${unit.name}@${level}`, of = modules.get(label) ?? [], known = now[unit.name];
      const said = Array.from({ length: shares }, (_, i) => `${RUN}/said/${label}.${i}.json`).map((f) => (existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as { share: Share; reads: string[] }) : null));
      // (a program that broke off, or could not even be loaded, says nothing of its tests; where that was for want of something, all are asked again)
      const broke = of.length !== shares || said.some((s) => !s) || of.some((m) => m.errors().length), whole = !broke && said.every((s) => !s!.share.whole);
      // (one that broke off outside of its tests has no test to say why)
      if (broke) for (const why of new Set(of.flatMap((m) => m.errors()).map((e) => `${e.message}\n${(e.stack ?? '').split('\n').filter((l) => /^\s+at |^ - /.test(l)).slice(0, 3).join('\n')}`))) console.log(`\nFAILED ${unit.name}, outside of its tests: ${why}`);
      const results = Object.assign({}, ...said.map((s) => s?.share.said ?? {})) as Share['said'], asked = name || !whole ? Object.keys(results) : [...new Set(said[0]!.share.seen)].filter((t) => (at ? at.includes(t) : !not.includes(t)));
      const ok = asked.filter((t) => results[t] === 'passed'), short = asked.filter((t) => results[t] === 'cut'), wrong = asked.length > ok.length + short.length || of.some((m) => !m.ok());
      passed.seconds = of.reduce((n, m) => n + m.diagnostic().duration / 1000, 0);
      if (whole) {
        for (const t of ok) passing.add(`${unit.name}: ${t}`);
        known.tests = [...new Set(said[0]!.share.seen)];
        passed.tests = ok, passed.reads = Object.fromEntries([...new Set(said.flatMap((s) => s!.reads))].map((r) => [r, says(r)]));
      }
      known.levels[level] = passed;
      // (it is asked again whatever it is then, and each test there where it was)
      if (broke || wrong) bad.add(unit.name), passed.key = '', passed.stamps = { none: 'as it was' }, passed.tests = broke ? (at ?? []) : asked.filter((t) => !short.includes(t));
      if (broke || (whole && !short.length)) continue;
      const more = whole ? short : at, to = level + 1, there = known.levels[to]?.tests ?? [];
      const d = await due(unit, to, more && [...new Set([...more, ...there])], [], known.levels[to]);
      if (d) next.push(d);
    }
    save();
    round = next;
    if (round.length) console.log(`${round.length} programs more, with what the first ones were without (${since()})`);
  }
  // every test of every file has passed at one level or another, in a program as it is now
  if (!name) for (const u of all) {
    const { tests, levels } = now[u.name], ok = new Set(levels.flatMap((l) => l?.tests ?? [])), missing = tests.filter((t) => !ok.has(t));
    if ((missing.length || !tests.length) && !bad.has(u.name)) bad.add(u.name), console.log(`\nFAILED ${u.name}: ${missing.length ? `${missing.slice(0, 5).join('; ')} did not run` : 'has no tests'}`);
  }
  console.log(bad.size ? `\n${bad.size} test files did not pass: ${[...bad].join(', ')} (${since()})` : passing.size ? `${passing.size} tests passed${name || passing.size === total() ? '' : ` of ${total()}, the others as they were`} (${since()})` : 'all passed');
  process.exitCode = bad.size ? 1 : 0;
}
run().then(() => process.exit(), (e: Error) => { console.error(e.message); process.exit(1); });
