import { describe, expect, it } from 'vitest';
import '../src/node';
import { Flexoid, FlexoidConfig, PRESETS, randomConfig } from '../src';
import { castConfig, changed, inline, keepCast, keptCast, over, overlayOf, readCast, same, sayer, writeCast } from '../demo/castfile';

const say = sayer();
const size = (v: unknown): number => (v && typeof v === 'object' ? Object.values(v).reduce((n: number, x) => n + size(x), 0) : 1);

// a line a person, as a hand writes it
const LIST = `{
  "about": "Who the game draws: a preset by name, and what is other about them.",
  "atlas": 1024,
  "people": [
    {"name": "ana", "preset": "Mechanic", "mood": "focus"},
    {"name": "bo", "preset": "Knight", "mood": "calm", "with": {"age": "elder", "colors": {"hair": "#c9c4b8"}, "parts": {"beard": null}}, "voice": 3},
    {"name": "cy", "preset": "Nobody", "mood": "smile"}
  ]
}
`;
/** Open someone as the Workshop does: build what the file asks for, and keep what the character says back. */
function show(cast: ReturnType<typeof readCast>, name: string) {
  const p = cast.people.find((q) => q.name === name)!;
  const config = say(castConfig(cast, p, PRESETS));
  p.now = { preset: p.preset, mood: p.mood, config, shown: JSON.parse(JSON.stringify(config)) };
  return p;
}

describe('a cast file', () => {
  // (a run of them to a test: the presets grow, and the time a test has does not)
  const configs: FlexoidConfig[] = [...Object.values(PRESETS).filter((_, i) => i % 6 === 0), ...[11, 12, 13, 14, 15, 16].map((seed) => randomConfig(seed)), { age: 'child', missing: { hand: 'L' }, parts: { top: 'no-such-thing' } }], RUN = 15;
  for (let from = 0; from < configs.length; from += RUN) it(`has a config said back without a build as a built character says it, ${from + 1} to ${Math.min(configs.length, from + RUN)}`, () => {
    const built = new Flexoid({}, { faceResolution: 16 });
    for (const c of configs.slice(from, from + RUN)) expect(say(c)).toEqual(JSON.parse(JSON.stringify(built.setConfig(c).toJSON())));
  });

  it('lays a `with` over a preset: objects key by key, null takes away', () => {
    expect(over({ a: 1, b: { c: 2, d: 3 }, e: 'x' }, { b: { c: null, f: 4 }, e: { g: 1 }, h: null })).toEqual({ a: 1, b: { d: 3, f: 4 }, e: { g: 1 } });
    expect(same({ a: null, b: [1, { c: 2 }] }, { b: [1, { c: 2, d: null }] })).toBe(true);
    expect(same({ a: 1 }, { a: 2 })).toBe(false);
  });

  it('reads both shapes, and says who cannot be shown', () => {
    const cast = readCast(LIST, 'cast.json', PRESETS);
    expect(cast.shape).toBe('list');
    expect(cast.people.map((p) => [p.name, p.preset, p.mood, !!p.problem])).toEqual([['ana', 'Mechanic', 'focus', false], ['bo', 'Knight', 'calm', false], ['cy', 'Nobody', 'smile', true]]);
    const bo = castConfig(cast, cast.people[1], PRESETS);
    expect(bo.age).toBe('elder');
    expect(bo.colors?.hair).toBe('#c9c4b8');
    expect(bo.parts && 'beard' in bo.parts).toBe(false);
    expect(bo.parts?.top).toEqual(PRESETS.Knight.parts?.top);

    const map = readCast(JSON.stringify({ Ana: PRESETS.Mechanic, Bo: { body: { height: 1.6 } } }, null, 1), 'people.json', PRESETS);
    expect(map.shape).toBe('map');
    expect(map.people.map((p) => p.name)).toEqual(['Ana', 'Bo']);
    expect(castConfig(map, map.people[1], PRESETS)).toEqual({ body: { height: 1.6 } });

    for (const bad of [JSON.stringify(PRESETS.Knight), '[1]', '{"people": [{"preset": "Knight"}]}', '{"people": []}', '{"a": 1}', 'nope', '{"people": [{"name": "a", "preset": "Knight"}, {"name": "a", "preset": "Knight"}]}']) expect(() => readCast(bad, 'x', PRESETS), bad).toThrow();
  });

  it('writes the least `with` that makes the tuned person again', () => {
    const edits: [string, string, (c: any) => void, number][] = [
      ['a colour of one part', 'Mechanic', (c) => (c.parts.top = { ...(typeof c.parts.top === 'string' ? { id: c.parts.top } : c.parts.top), colors: { main: '#aa2233' } }), 3],
      ['a part off and a part on', 'Knight', (c) => ((c.parts.hat = null), (c.parts.glasses = 'round')), 2],
      ['a slider and a face', 'Wizard', (c) => ((c.body.height = 1.61), (c.face.mouth = 'smile')), 2],
      ['skin, hair and wear', 'Scrapper', (c) => ((c.colors.skin = '#a8703f'), (c.colors.hair = '#16110e'), (c.condition = 'torn')), 3],
    ];
    for (const [what, preset, edit, most] of edits) {
      const raw = PRESETS[preset], edited = say(raw);
      edit(edited);
      const want = say(edited), made = overlayOf(raw, want, say);
      expect(made.exact, what).toBe(true);
      expect(say(over(raw, made.with)), what).toEqual(want);
      expect(size(made.with), `${what}: ${JSON.stringify(made.with)}`).toBeLessThanOrEqual(most);
    }
    // nothing changed: nothing to say
    expect(overlayOf(PRESETS.Knight, say(PRESETS.Knight), say).with).toEqual({});
  });

  it('says an age first, and then only the sliders that do not follow it', () => {
    const raw = PRESETS.Mechanic, adult = say(raw), child = say({ ...raw, age: 'child' });
    // a child, as the age alone makes one: the age and nothing else
    expect(overlayOf(raw, child, say)).toEqual({ with: { age: 'child' }, exact: true });
    // a child with the hands the adult had: that slider is as the preset has it, and now has to be written
    expect(child.body!.hands).not.toBe(adult.body!.hands);
    const want = say({ ...child, body: { ...child.body, hands: adult.body!.hands } });
    const made = overlayOf(raw, want, say);
    expect(made).toEqual({ with: { age: 'child', body: { hands: adult.body!.hands } }, exact: true });
    expect(say(over(raw, made.with))).toEqual(want);
  });

  it('keeps a `with` as it was written, and takes back what a change back made needless', () => {
    const raw = PRESETS.Knight, from = { parts: { beard: null }, colors: { hair: '#c9c4b8' } };
    const was = say(over(raw, from)) as any;
    // nothing other: the hand's own words, the needless one too
    expect(overlayOf(raw, was, say, from).with).toEqual(from);
    // the hair back as the preset has it, and a hat off
    const want = say({ ...was, colors: { ...was.colors, hair: raw.colors!.hair }, parts: { ...was.parts, hat: null } });
    expect(overlayOf(raw, want, say, from)).toEqual({ with: { parts: { beard: null, hat: null } }, exact: true });
  });

  it('writes back only the lines of those who changed', () => {
    const cast = readCast(LIST, 'cast.json', PRESETS);
    expect(writeCast(cast, PRESETS, say).text).toBe(LIST);
    // looked at and left alone: still the file
    const ana = show(cast, 'ana'), bo = show(cast, 'bo');
    expect(changed(ana) || changed(bo)).toBe(false);
    expect(writeCast(cast, PRESETS, say)).toEqual({ text: LIST, changed: [], flaws: [] });

    // bo gets a beard back, another coat colour and another mood; whatever else his entry held stays
    const c = bo.now!.config as any;
    c.parts.beard = 'full';
    c.colors.eyes = '#2e2018';
    bo.now!.mood = 'stern';
    const out = writeCast(cast, PRESETS, say);
    expect(out.changed).toEqual(['bo']);
    expect(out.flaws).toEqual([]);
    const was = LIST.split('\n'), is = out.text.split('\n');
    expect(is.length).toBe(was.length);
    expect(is.filter((l, i) => l !== was[i]).length).toBe(1);
    const line = is.find((l) => l.includes('"bo"'))!;
    expect(line.endsWith(',')).toBe(true);
    const entry = JSON.parse(line.trim().slice(0, -1));
    expect(Object.keys(entry)).toEqual(['name', 'preset', 'mood', 'with', 'voice']);
    expect(entry).toMatchObject({ name: 'bo', preset: 'Knight', mood: 'stern', voice: 3 });
    expect(entry.with).toEqual({ age: 'elder', colors: { hair: '#c9c4b8', eyes: '#2e2018' }, parts: { beard: 'full' } });
    expect(line.trim()).toBe(inline(entry) + ',');
    // and it is the tuned person, as a bake of the file would build him
    const again = readCast(out.text, 'cast.json', PRESETS);
    expect(say(castConfig(again, again.people[1], PRESETS))).toEqual(say(bo.now!.config));
    // whoever could not be shown is as they came
    expect(again.people[2].entry).toEqual(cast.people[2].entry);

    // another preset under someone: the entry names it, and says only what is other than it
    ana.now!.preset = 'Wizard';
    ana.now!.config = say(PRESETS.Wizard);
    const moved = JSON.parse(writeCast(cast, PRESETS, say).text).people[0];
    expect(moved).toEqual({ name: 'ana', preset: 'Wizard', mood: 'focus' });
  });

  it('writes a file that is not a line a person whole, as it was indented', () => {
    const text = JSON.stringify({ note: 'x', people: [{ name: 'ana', preset: 'Mechanic' }, { name: 'bo', config: { body: { height: 1.6 } } }] }, null, 4);
    const cast = readCast(text, 'cast.json', PRESETS);
    const ana = show(cast, 'ana'), bo = show(cast, 'bo');
    (ana.now!.config as any).condition = 'ragged';
    (bo.now!.config as any).colors.hair = '#112233';
    const out = writeCast(cast, PRESETS, say);
    expect(out.text.split('\n')[1].startsWith('    "note"')).toBe(true);
    const root = JSON.parse(out.text);
    expect(root.people[0]).toEqual({ name: 'ana', preset: 'Mechanic', with: { condition: 'ragged' } });
    expect(root.people[1].config.colors.hair).toBe('#112233');
    expect(root.people[1].config.body.height).toBe(1.6);

    const map = readCast(JSON.stringify({ Ana: PRESETS.Mechanic, Bo: PRESETS.Knight }, null, 1), 'people.json', PRESETS);
    const b = show(map, 'Bo');
    (b.now!.config as any).condition = 'worn';
    const written = JSON.parse(writeCast(map, PRESETS, say).text);
    expect(written.Ana).toEqual(JSON.parse(JSON.stringify(PRESETS.Mechanic)));
    expect(written.Bo.condition).toBe('worn');
  });

  it('keeps a cast between visits, with whoever was tuned', () => {
    const cast = readCast(LIST, 'cast.json', PRESETS), bo = show(cast, 'bo');
    (bo.now!.config as any).condition = 'worn';
    const { cast: back, at } = keptCast(JSON.parse(JSON.stringify(keepCast(cast, bo))), PRESETS);
    expect(at?.name).toBe('bo');
    expect(back.people.map(changed)).toEqual([false, true, false]);
    expect(writeCast(back, PRESETS, say).text).toBe(writeCast(cast, PRESETS, say).text);
  });
});
