import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ACESFilmicToneMapping, AgXToneMapping, AnimationClip, AnimationMixer, Box3, BufferGeometry, DataTexture, DirectionalLight, Group, Line, Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, NoToneMapping, Object3D, Points, Quaternion, Raycaster, ReinhardToneMapping, Scene, ShaderChunk, ShaderLib, SkinnedMesh, Sprite, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import '../src/node';
import * as FLEXOID from '../src/index';
import { spread } from '../src/game/bake';
import { CoverMesh, Field, findCovered, settle } from '../src/game/hidden';
import { Lie, thin, ThinMesh } from '../src/game/simplify';
import { AGES, Locomotion, mannerOf, bakeClip, clipMotion, flight, GRAVITY, HELD_UP, late, LEG, LIMITS, massCentre, rise, weightFaults, BODY_PARAMS, BodyParams, BONE_NAMES, BUILDS, BuildWorker, CARRY_NAMES, CarryId, carryPoints, catalogueText, CLASHES, CLIP_GROUPS, CLIP_INFO, ClipName, CONDITIONS, configSchema, DEFAULT_BODY, describeCatalogue, EVERYDAY_PRESETS, exportClips, exportGLB, Expression, FACE_OPTIONS, FACE_SHAPES, FEATURES, findClashes, fingerBones, fitClip, Flexoid, FlexoidConfig, FRAMES, gameBuffers, gameMeshes, gameSettings, gestureBones, Gestures, getPart, GRIP_NAMES, HandGrip, heldShader, HELPER_BONES, HUNG, INK_ID, inkRole, inkRoles, isHanded, ITEM, itemHand, LEADS, listParts, localWorker, lowerBody, marksPassed, mirrorCarry, PaintHold, PartDef, personBody, personFace, PRESET_GROUPS, PRESETS, randomConfig, randomFace, randomFeatures, randomPerson, reachEnd, reachTo, RESPONSES, rng, SKIN_TONES, SlotId, SLOTS, THEMES, unAces, upperBody, validateConfig, WALKS, wornParts } from '../src';

const BODIES: Record<string, Partial<BodyParams>> = {
  default: {},
  smallest: Object.fromEntries(BODY_PARAMS.map((p) => [p.key, p.min])),
  largest: Object.fromEntries(BODY_PARAMS.map((p) => [p.key, p.max])),
  chibi: { height: 1.2, headSize: 1.6, legLength: 0.8, belly: 0.6 },
};

function check(f: Flexoid, what: string): void {
  let meshes = 0;
  f.object.traverse((o) => {
    if (!(o instanceof SkinnedMesh)) return;
    meshes++;
    const g = o.geometry;
    const pos = g.getAttribute('position');
    const nor = g.getAttribute('normal');
    const sw = g.getAttribute('skinWeight');
    const si = g.getAttribute('skinIndex');
    expect(pos.count, `${what}: ${o.name} has vertices`).toBeGreaterThan(0);
    for (let i = 0; i < pos.count; i++) {
      const ok = isFinite(pos.getX(i)) && isFinite(pos.getY(i)) && isFinite(pos.getZ(i)) && isFinite(nor.getX(i)) && isFinite(nor.getY(i)) && isFinite(nor.getZ(i));
      if (!ok) throw new Error(`${what}: ${o.name} vertex ${i} is not finite`);
      const n = Math.hypot(nor.getX(i), nor.getY(i), nor.getZ(i));
      if (Math.abs(n - 1) > 1e-3) throw new Error(`${what}: ${o.name} normal ${i} has length ${n}`);
      const w = sw.getX(i) + sw.getY(i) + sw.getZ(i) + sw.getW(i);
      if (Math.abs(w - 1) > 1e-4) throw new Error(`${what}: ${o.name} weights of vertex ${i} sum to ${w}`);
      if (Math.max(si.getX(i), si.getY(i), si.getZ(i), si.getW(i)) >= f.skeleton.bones.length) throw new Error(`${what}: ${o.name} bone index out of range`);
    }
    const idx = g.index!;
    expect(idx.count % 3, `${what}: ${o.name} index count`).toBe(0);
    for (let i = 0; i < idx.count; i++) if (idx.getX(i) >= pos.count) throw new Error(`${what}: ${o.name} index out of range`);
    expect(Array.isArray(o.material), `${what}: ${o.name} has one material`).toBe(false);
  });
  expect(meshes).toBeGreaterThan(0);
}

/** Side of a material's colour texture, pixels. */
const side = (m: MeshStandardMaterial) => (m.map!.image as { width: number }).width;

describe('configuration', () => {
  for (const group of PRESET_GROUPS) {
    // (nine to a test: the presets of a big world are more building than one test has time for beside the others)
    const names = group.names.filter((n) => !group.everyday.includes(n));
    for (let from = 0; from < names.length; from += 9)
      it(`round-trips the ${group.label} presets through JSON${names.length > 9 ? `, ${from + 1} to ${Math.min(from + 9, names.length)}` : ''}`, () => {
        for (let i = from; i < Math.min(from + 9, names.length); i++) {
          const name = names[i], a = new Flexoid(PRESETS[name]);
          const json = JSON.parse(JSON.stringify(a.toJSON())) as FlexoidConfig;
          // every preset builds and says what it is; every third is built again from what it said
          expect(validateConfig(json).changes, name).toEqual([]);
          if (i % 3 === 0) {
            const b = new Flexoid(json);
            expect(b.toJSON(), name).toEqual(a.toJSON());
            expect(b.stats(), name).toEqual(a.stats());
            b.dispose();
          }
          a.dispose();
        }
      });
  }

  it('files every preset under one world', () => {
    const grouped = PRESET_GROUPS.flatMap((g) => g.names);
    expect([...grouped].sort()).toEqual(Object.keys(PRESETS).sort());
  });

  it('dresses a random character from one theme only', () => {
    for (const theme of THEMES) {
      // every theme can dress a whole character
      for (const slot of ['top', 'bottom', 'boots', 'hat', 'gloves', 'back', 'belt'] as const) expect(listParts(slot, theme).length, `${theme} ${slot}`).toBeGreaterThan(1);
      for (let seed = 1; seed <= 12; seed++) {
        const cfg = randomConfig(seed, { theme });
        for (const slot of SLOTS) {
          const sel = cfg.parts?.[slot];
          const id = typeof sel === 'string' ? sel : sel?.id;
          if (!id) continue;
          const def = listParts(slot).find((p) => p.id === id)!;
          expect(!def.themes || def.themes.includes(theme), `${theme} ${slot}/${id}`).toBe(true);
        }
      }
      expect(new Flexoid(randomConfig(5, { theme })).stats().triangles).toBeGreaterThan(10000);
    }
  });

  it('presets only reference parts that exist', () => {
    for (const [name, preset] of Object.entries(PRESETS)) {
      for (const slot of SLOTS) {
        const want = preset.parts?.[slot];
        const id = typeof want === 'string' ? want : (want?.id ?? null);
        if (id) expect(listParts(slot).some((p) => p.id === id), `${name}.${slot}: ${id}`).toBe(true);
      }
    }
  });

  it('random characters are repeatable and valid', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const cfg = randomConfig(seed);
      expect(randomConfig(seed)).toEqual(cfg);
      // all of them are valid as data; a third are built
      if (seed % 3) continue;
      const f = new Flexoid(cfg);
      check(f, `random ${seed}`);
      f.dispose();
    }
  });

  it('swaps parts and recolours in place', () => {
    const f = new Flexoid();
    f.setPart('hat', 'wizard');
    expect(f.getPart('hat')?.id).toBe('wizard');
    f.setPartColor('hat', 'main', '#ff0000');
    expect(f.toJSON().parts?.hat).toEqual({ id: 'wizard', colors: { main: '#ff0000' } });
    f.setPart('hat', null);
    expect(f.getPart('hat')).toBeNull();
    expect(f.getMeshes('hat')).toEqual([]);
    f.setBody({ height: 99 });
    expect(f.getBody().height).toBe(2.3);
  });
});

describe('catalogue as data', () => {
  type Schema = { type?: unknown; enum?: unknown[]; properties?: Record<string, Schema>; required?: string[]; additionalProperties?: unknown; description?: string; items?: Schema; anyOf?: Schema[] };
  /** What a strict response format refuses or caps: unions, optional keys, open objects, bounds. */
  function refused(s: Schema, path = '$'): string[] {
    const bad = ['anyOf', 'oneOf', 'allOf', 'not', '$ref', 'minimum', 'maximum', 'pattern', 'minLength', 'maxLength'].filter((k) => k in s).map((k) => `${path}: ${k}`);
    if (typeof s.type !== 'string') bad.push(`${path}: type ${JSON.stringify(s.type)}`);
    if (s.enum && new Set(s.enum.map((e) => String(e).toLowerCase())).size !== s.enum.length) bad.push(`${path}: enum values differ only in case`);
    if (s.type === 'array') return [...bad, ...(s.items ? refused(s.items, `${path}[]`) : [`${path}: a list of anything`])];
    if (s.type !== 'object') return bad;
    if (s.additionalProperties !== false) bad.push(`${path}: open object`);
    if (JSON.stringify(s.required) !== JSON.stringify(Object.keys(s.properties ?? {}))) bad.push(`${path}: optional keys`);
    for (const [k, v] of Object.entries(s.properties ?? {})) bad.push(...refused(v, `${path}.${k}`));
    return bad;
  }
  /** Some answer the schema allows, sliders out of range included. */
  function answer(s: Schema, r: () => number): unknown {
    if (s.anyOf) return answer(s.anyOf[Math.floor(r() * s.anyOf.length)], r);
    if (s.type === 'array') return Array.from({ length: 3 + Math.floor(r() * 6) }, () => answer(s.items!, r));
    if (s.type === 'object') return Object.fromEntries(Object.entries(s.properties!).map(([k, v]) => [k, answer(v, r)]));
    if (s.enum) return s.enum[Math.floor(r() * s.enum.length)];
    if (s.type === 'number') return r() * 3;
    return r() < 0.4 ? '' : '#' + Math.floor(r() * 0xffffff).toString(16).padStart(6, '0');
  }

  it('says of every part what it is and who would wear it', () => {
    for (const slot of SLOTS) {
      for (const part of listParts(slot)) {
        expect(part.about, `${slot}/${part.id}`).toMatch(/^[A-Z].{25,}\.$/);
        for (const walk of part.walks ?? []) expect(WALKS, `${slot}/${part.id}`).toContain(walk);
      }
    }
    for (const p of BODY_PARAMS) expect(p.about, p.key).toMatch(/^[A-Z0-9].{5,}\.$/);
  });

  it('describes one world, or all of them, as plain JSON', () => {
    for (const theme of [null, ...THEMES]) {
      const cat = describeCatalogue(theme);
      expect(JSON.parse(JSON.stringify(cat)), `${theme}`).toEqual(cat);
      expect(cat.slots.map((s) => s.id)).toEqual([...SLOTS]);
      for (const slot of cat.slots) {
        expect(slot.parts.map((p) => p.id), `${theme} ${slot.id}`).toEqual(listParts(slot.id, theme).map((p) => p.id));
        for (const part of slot.parts) {
          if (theme) expect(part.themes, `${slot.id}/${part.id}`).toContain(theme);
          expect(Object.keys(part.channels), `${slot.id}/${part.id}`).toEqual(Object.keys(getPart(slot.id, part.id)!.channels));
        }
      }
      expect(cat.body.map((b) => b.key)).toEqual(BODY_PARAMS.map((p) => p.key));
      expect(cat.face.map((f) => f.key)).toEqual(Object.keys(FACE_OPTIONS));
      expect(cat.presets.map((p) => p.name)).toEqual(PRESET_GROUPS.filter((g) => !theme || g.theme === theme).flatMap((g) => g.names));
      // the text for a prompt names every part, and is a fraction of the JSON
      const text = catalogueText(theme);
      for (const slot of cat.slots) for (const part of slot.parts) expect(text, `${slot.id}/${part.id}`).toContain(`\n- ${part.id}: ${part.about}`);
      expect(text.length).toBeLessThan(JSON.stringify(cat).length / 2);
    }
    expect(describeCatalogue().clashes.length).toBe(CLASHES.length);
    for (const clash of describeCatalogue().clashes) expect(clash.a.ids.length * clash.b.ids.length, clash.why).toBeGreaterThan(0);
  });

  it('gives a schema a strict response format accepts', () => {
    for (const theme of [null, ...THEMES]) {
      for (const colors of ['none', 'main', 'all'] as const) {
        const schema = configSchema(theme, { colors }) as Schema;
        expect(refused(schema), `${theme} ${colors}`).toEqual([]);
        const parts = schema.properties!.parts.properties!;
        for (const slot of SLOTS) {
          const ids = listParts(slot, theme).map((p) => p.id);
          // the slots of a missing limb are only in a schema that was asked for them (`limbs`, tests/limbs.test.ts)
          if (!ids.length || ['falseleg', 'falsehand', 'aid'].includes(slot)) expect(parts[slot], `${theme} ${slot}`).toBeUndefined();
          else expect((colors === 'none' ? parts[slot] : parts[slot].properties!.id).enum, `${theme} ${slot}`).toEqual(slot === 'bottom' ? ids : [...ids, 'none']);
        }
      }
    }
    expect(Object.keys((configSchema('scifi', { sliders: ['height', 'waist'] }) as Schema).properties!.body.properties!)).toEqual(['height', 'waist']);
  });

  it('builds whatever fits the schema, once validated', () => {
    for (const theme of THEMES) {
      for (const colors of ['main', 'all'] as const) {
        const r = rng(theme.length * 7 + colors.length);
        const { config, changes } = validateConfig(answer(configSchema(theme, { colors }) as Schema, r), theme);
        // nothing in an answer is an unknown key, slot or part: only sliders are clamped, colours and clashes dropped
        for (const c of changes) expect(c.problem, c.path).toMatch(/^(out of range|no such colour|cannot be worn)/);
        for (const slot of SLOTS) {
          const sel = config.parts?.[slot];
          if (!sel) continue;
          const def = getPart(slot, typeof sel === 'string' ? sel : sel.id)!;
          expect(def.themes?.includes(theme) ?? true, `${theme} ${slot}/${def.id}`).toBe(true);
          if (typeof sel !== 'string') for (const [ch, col] of Object.entries(sel.colors ?? {})) expect(def.channels[ch] && col, `${slot}/${def.id}.${ch}`).toMatch(/^#[0-9a-f]{6}$/);
        }
        expect(validateConfig(config, theme)).toEqual({ config, changes: [] });
        const f = new Flexoid(config);
        check(f, `${theme} answer`);
        f.dispose();
      }
    }
  });

  it('asks for what is worn as a list as well, with nothing said of an empty slot', () => {
    const limbs = ['falseleg', 'falsehand', 'aid'];
    for (const theme of [null, ...THEMES]) {
      const slots = SLOTS.filter((s) => listParts(s, theme).length && !limbs.includes(s));
      for (const colors of ['none', 'main', 'all'] as const) {
        const list = (configSchema(theme, { colors, parts: 'list' }) as Schema).properties!.parts;
        expect(refused(configSchema(theme, { colors, parts: 'list' }) as Schema), `${theme} ${colors}`).toEqual([]);
        expect(list.type).toBe('array');
        expect(list.items!.properties!.slot.enum).toEqual(slots);
        expect(list.items!.properties!.id.enum).toEqual([...new Set(slots.flatMap((s) => listParts(s, theme).map((p) => p.id)))]);
        expect(Object.keys(list.items!.properties!)).toEqual(colors === 'none' ? ['slot', 'id'] : ['slot', 'id', 'colors']);
        // the slot's description is where a model reads which ids are whose
        for (const slot of slots) expect(list.items!.properties!.slot.description, slot).toContain(`): ${listParts(slot, theme).map((p) => p.id).join(', ')}.`);
        // with unions each entry is of one slot, and nothing else in it is what a strict format refuses
        const union = (configSchema(theme, { colors, parts: 'union' }) as Schema).properties!.parts.items!.anyOf!;
        expect(union.map((u) => u.properties!.slot.enum)).toEqual(slots.map((s) => [s]));
        union.forEach((u, k) => {
          expect(u.properties!.id.enum, slots[k]).toEqual(listParts(slots[k], theme).map((p) => p.id));
          expect(refused(u), slots[k]).toEqual([]);
          if (colors === 'all') expect(Object.keys(u.properties!.colors.properties!), slots[k]).toEqual([...new Set(listParts(slots[k], theme).flatMap((p) => Object.keys(p.channels)))]);
        });
      }
      // an answer comes back by slot and builds: of a list, an id named with a slot that has no such part goes where it belongs
      for (const form of ['list', 'union'] as const) {
        if (!theme) continue;
        const { config, changes } = validateConfig(answer(configSchema(theme, { parts: form, colors: 'all' }) as Schema, rng(theme.length + form.length)), theme);
        const allowed = form === 'union' ? /^(no such colour|cannot be worn|a second piece|nothing worn below)/ : /^(no such colour|cannot be worn|a second piece|nothing worn below|no such part|\w+ is worn in the slot)/;
        for (const c of changes) expect(c.problem, `${theme} ${form} ${c.path}`).toMatch(allowed);
        expect(Array.isArray(config.parts)).toBe(false);
        expect(validateConfig(config, theme)).toEqual({ config, changes: [] });
        const f = new Flexoid(config);
        check(f, `${theme} ${form}`);
        f.dispose();
      }
    }
    const { config, changes } = validateConfig({
      parts: [{ slot: 'top', id: 'tunic', colors: { main: '#123' } }, { slot: 'hat', id: 'breeches' }, { slot: 'Boots', id: 'Buckled' }, { slot: 'top', id: 'robe' }, { slot: 'hat', id: 'none' }, { slot: 'nose', id: 'ring' }, { slot: 'hat', id: 'long' }, 'cape'],
    });
    expect(config.parts).toEqual({ top: { id: 'tunic', colors: { main: '#112233' } }, bottom: 'breeches', boots: 'buckled', hat: null });
    expect(changes.map((c) => `${c.path}: ${c.problem}`)).toEqual([
      'parts[1].slot: breeches is worn in the slot bottom',
      'parts[2].slot: spelling repaired',
      'parts[3]: a second piece for the slot top',
      'parts[5].slot: unknown slot',
      'parts[7]: not { slot, id }',
      'parts.top.colors.main: colour rewritten as #rrggbb',
      'parts.boots: id repaired',
      'parts.hat: no such part',
    ]);
    // a list with nothing below the waist gets what a config by slot gets
    expect(validateConfig({ parts: [{ slot: 'top', id: 'tee' }] }).config.parts).toEqual({ top: 'tee', bottom: 'briefs' });
    // and every preset says the same as a list
    for (const [name, preset] of Object.entries(PRESETS)) {
      const list = wornParts(preset);
      expect(list.map((e) => e.slot), name).toEqual(SLOTS.filter((s) => preset.parts?.[s]));
      const back = validateConfig({ ...preset, parts: list });
      expect(back.changes, name).toEqual([]);
      // (but for a slot a preset says is empty, which a list has no word for and needs none)
      const bySlot = validateConfig(preset).config;
      expect(back.config, name).toEqual({ ...bySlot, parts: Object.fromEntries(Object.entries(bySlot.parts!).filter(([, sel]) => sel)) });
    }
  });

  it('repairs a config and says what it changed', () => {
    const { config, changes } = validateConfig(
      {
        body: { height: 9, waist: 'wide', wingspan: 2, chest: 1, bust: null },
        colors: { skin: 'F80', hair: 'blonde', aura: '#ffffff', eyes: '' },
        face: { mouth: 'grin', eyes: 'narrow' },
        parts: {
          hat: 'Top Hat', // a label
          top: { id: 'TUNIC', colors: { main: '#AABBCC', sparkle: '#ffffff', trim: 'gold' }, mood: 'smug' },
          bottom: 'none',
          boots: 'sneakers', // present day
          mask: 'plague',
          glasses: 'round', // the plague mask has eye pieces
          cape: 'wings',
          tail: 'fox',
          gloves: null,
        },
        condition: 'filthy',
        detail: 9,
        notes: 'a plague doctor',
      },
      'historic',
    );
    expect(config).toEqual({
      body: { height: BODY_PARAMS.find((p) => p.key === 'height')!.max, chest: 1 },
      colors: { skin: '#ff8800' },
      face: { eyes: 'narrow' },
      parts: { hat: 'tophat', top: { id: 'tunic', colors: { main: '#aabbcc' } }, bottom: 'briefs', boots: null, mask: 'plague', glasses: null, cape: null, gloves: null },
      detail: 2,
    });
    const said = Object.fromEntries(changes.map((c) => [c.path, c.problem]));
    expect(Object.keys(said).sort()).toEqual(
      ['body.height', 'body.waist', 'body.wingspan', 'colors.aura', 'colors.hair', 'colors.skin', 'condition', 'detail', 'face.mouth', 'notes', 'parts.boots', 'parts.bottom', 'parts.cape', 'parts.glasses', 'parts.hat', 'parts.tail', 'parts.top', 'parts.top.colors.main', 'parts.top.colors.sparkle', 'parts.top.colors.trim', 'parts.top.mood'].sort(),
    );
    expect(said['parts.hat']).toBe('id repaired');
    expect(said['parts.boots']).toMatch(/^not a historic/);
    expect(said['parts.glasses']).toMatch(/^cannot be worn with mask plague/);
    expect(said['parts.cape']).toBe('no such part');
    expect(said['body.height']).toMatch(/^out of range/);
    // a second pass finds nothing left to do
    expect(validateConfig(config, 'historic')).toEqual({ config, changes: [] });
    expect(validateConfig('a knight').config).toEqual({ parts: { bottom: 'briefs' } });
  });

  it('knows what cannot be worn together, by tag', () => {
    const worn = (parts: Partial<Record<(typeof SLOTS)[number], string>>) => validateConfig({ parts: { bottom: 'jeans', ...parts } }).config.parts!;
    expect(worn({ hat: 'spacehelmet', mask: 'rebreather', beard: 'long' })).toMatchObject({ hat: 'spacehelmet', mask: null, beard: null });
    expect(worn({ hat: 'knight', beard: 'long' })).toMatchObject({ hat: 'knight', beard: 'long' });
    expect(worn({ mask: 'bandit', beard: 'goatee' })).toMatchObject({ mask: 'bandit', beard: null });
    expect(worn({ mask: 'veil', beard: 'goatee' })).toMatchObject({ mask: 'veil', beard: 'goatee' });
    expect(worn({ mask: 'veil', beard: 'chops' })).toMatchObject({ mask: 'veil', beard: null });
    expect(worn({ shoulders: 'pauldrons', harness: 'guard' })).toMatchObject({ shoulders: 'pauldrons', harness: null });
    expect(findClashes({ hat: getPart('hat', 'cap'), mask: getPart('mask', 'gasmask'), glasses: getPart('glasses', 'round') }).map((c) => c.drop)).toEqual(['glasses']);
  });

  it('leaves presets and good configs as they are', () => {
    for (const [name, preset] of Object.entries(PRESETS)) expect(validateConfig(preset).changes, name).toEqual([]);
    for (const name of ['Knight', 'Caravaneer']) {
      const a = new Flexoid(PRESETS[name]);
      const b = new Flexoid(validateConfig(a.toJSON()).config);
      expect(b.toJSON(), name).toEqual(a.toJSON());
      a.dispose();
      b.dispose();
    }
  });
});
