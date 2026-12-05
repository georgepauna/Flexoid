import { describe, expect, it } from 'vitest';
import { Group, MeshStandardMaterial, Object3D, Quaternion, SkinnedMesh, Vector3 } from 'three';
import '../src/node';
import { AGES, bakeClip, BODY_PARAMS, BodyParams, BONE_NAMES, BUILDS, catalogueText, CLASHES, CLIP_GROUPS, CLIP_INFO, ClipName, CONDITIONS, configSchema, DEFAULT_BODY, describeCatalogue, EVERYDAY_PRESETS, exportGLB, FACE_OPTIONS, findClashes, fingerBones, Flexoid, FlexoidConfig, FRAMES, getPart, GRIP_NAMES, HandGrip, listParts, PartDef, personBody, PRESET_GROUPS, PRESETS, randomConfig, randomPerson, rng, SKIN_TONES, SlotId, SLOTS, THEMES, validateConfig, WALKS } from '../src';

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

describe('look', () => {
  it('bakes painted shading into vertex colours, as bytes', () => {
    const f = new Flexoid(PRESETS.Outlaw);
    const top = f.getMeshes('top').find((m) => m.name === 'top_main')!;
    const col = top.geometry.getAttribute('color');
    expect(col, 'cloth carries vertex colours').toBeTruthy();
    expect(col.normalized && col.array instanceof Uint8Array).toBe(true);
    let lo = 255, hi = 0;
    for (let i = 0; i < col.array.length; i++) {
      lo = Math.min(lo, col.array[i]);
      hi = Math.max(hi, col.array[i]);
    }
    // some of it in shadow, some of it lit, none of it black
    expect(hi).toBeGreaterThan(215);
    expect(lo).toBeLessThan(170);
    expect(lo).toBeGreaterThan(30);
    expect((top.material as any).vertexColors).toBe(true);
    // lenses are not painted
    const lens = f.getMeshes('glasses').find((m) => m.name === 'glasses_lens')!;
    expect(lens.geometry.getAttribute('color')).toBeUndefined();
    f.dispose();
  });

  it('paints the face coarse on request and refines it later', async () => {
    const f = new Flexoid({ colors: { skin: '#c08a64' }, face: { brows: 'thin' } }, { faceResolution: 128 });
    const head = () => f.getMeshes('body').find((m) => m.name === 'body_head')!.material as any;
    expect(head().map.image.width).toBe(128);
    expect(await f.refineFace(256, 50)).toBe(true);
    expect(head().map.image.width).toBe(256);
    // a refinement overtaken by a change is dropped
    const late = f.refineFace(512, 1);
    f.setColor('skin', '#70442b');
    expect(await late).toBe(false);
    f.dispose();
  });

  it('straps gear outside whatever is worn under it', () => {
    const r = (f: Flexoid, name: string) => {
      const m = f.getMeshes(name.split('_')[0] as any).find((x) => x.name === name)!;
      const p = m.geometry.getAttribute('position');
      let far = 0;
      for (let i = 0; i < p.count; i++) far = Math.max(far, Math.hypot(p.getX(i), p.getZ(i)));
      return far;
    };
    const bare = new Flexoid({ parts: { bottom: 'jeans', belt: 'heavy' } });
    const coat = new Flexoid({ parts: { bottom: 'jeans', top: 'coat', belt: 'heavy' } });
    expect(r(coat, 'belt_main')).toBeGreaterThan(r(bare, 'belt_main') + 0.008);
    bare.dispose();
    coat.dispose();
  });

  it('mends cloth, mends skin where there is no cloth, and leaves plate alone', () => {
    const names = (cfg: FlexoidConfig) => {
      const f = new Flexoid(cfg);
      const n = f.getMeshes('wear').map((m) => m.name);
      f.dispose();
      return n;
    };
    expect(names({ parts: { top: 'longsleeve', bottom: 'jeans', wear: 'patched' } })).toContain('wear_main');
    expect(names({ parts: { wear: 'stitched' } })).toContain('wear_thread');
    expect(names({ parts: { top: 'plate', bottom: 'plate', wear: 'patched' } })).toEqual([]);
  });

  it('lets clothes share the shoulder with the arm, as the skin does', () => {
    const f = new Flexoid({ parts: { top: 'longsleeve' } });
    const arm = BONE_NAMES.indexOf('LeftUpperArm');
    const chest = BONE_NAMES.indexOf('Chest');
    let shared = 0;
    for (const m of f.getMeshes('top')) {
      const si = m.geometry.getAttribute('skinIndex');
      const sw = m.geometry.getAttribute('skinWeight');
      for (let i = 0; i < si.count; i++) {
        let a = 0, c = 0;
        for (let k = 0; k < 4; k++) {
          const b = si.getComponent(i, k), w = sw.getComponent(i, k);
          if (b === arm) a += w;
          if (b === chest) c += w;
        }
        if (a > 0.2 && c > 0.2) shared++;
      }
    }
    expect(shared).toBeGreaterThan(20);
    f.dispose();
  });
});

describe('catalogue', () => {
  it('has parts in every slot', () => {
    for (const slot of SLOTS) expect(listParts(slot).length, slot).toBeGreaterThan(1);
  });

  for (const slot of SLOTS) {
    it(`every ${slot} builds a valid mesh on every body`, () => {
      for (const part of listParts(slot)) {
        for (const [bodyName, body] of Object.entries(BODIES)) {
          const f = new Flexoid({ body, parts: { [slot]: part.id } });
          check(f, `${slot}/${part.id} on ${bodyName}`);
          expect(f.getMeshes(slot).length, `${slot}/${part.id} on ${bodyName} produced geometry`).toBeGreaterThan(0);
          f.dispose();
        }
      }
    });
  }

  it('builds at low and high detail', () => {
    for (const detail of [0.6, 1.6]) {
      const f = new Flexoid({ ...PRESETS.Knight, detail });
      check(f, `detail ${detail}`);
      f.dispose();
    }
  });
});

describe('condition', () => {
  const tris = (f: Flexoid, name: string) => (f.object.getObjectByName(name) as SkinnedMesh).geometry.index!.count / 3;
  const mat = (f: Flexoid, name: string) => (f.object.getObjectByName(name) as SkinnedMesh).material as MeshStandardMaterial;

  it('goes from pristine to torn: colour fades, cloth opens, skin shows', () => {
    const parts = { top: 'longsleeve', bottom: 'jeans', boots: 'ankle', cape: 'classic' };
    const at = Object.fromEntries(CONDITIONS.map((condition) => [condition, new Flexoid({ parts, condition })]));
    for (const c of CONDITIONS) check(at[c], c);
    // each level has its own colour and its own drawing of the cloth
    const seenColours = new Set(CONDITIONS.map((c) => mat(at[c], 'top_main').color.getHexString()));
    const seenMaps = new Set(CONDITIONS.map((c) => mat(at[c], 'top_main').map!.uuid));
    expect(seenColours.size).toBe(4);
    expect(seenMaps.size).toBe(4);
    // worn only looks used; ragged and torn uncover more and more of the body
    expect(tris(at.worn, 'body_skin')).toBe(tris(at.pristine, 'body_skin'));
    expect(tris(at.ragged, 'body_skin')).toBeGreaterThan(tris(at.pristine, 'body_skin'));
    expect(tris(at.torn, 'body_skin')).toBeGreaterThan(tris(at.ragged, 'body_skin'));
    // recolouring a worn piece keeps it worn
    at.torn.setPartColor('top', 'main', '#ff0000');
    expect(mat(at.torn, 'top_main').color.getHexString()).not.toBe('ff0000');
    at.pristine.setPartColor('top', 'main', '#ff0000');
    expect(mat(at.pristine, 'top_main').color.getHexString()).toBe('ff0000');
    for (const c of CONDITIONS) at[c].dispose();
  });

  it('lets one piece differ from the rest, and remembers it', () => {
    const f = new Flexoid({ parts: { top: 'tee', bottom: { id: 'jeans', condition: 'torn' } }, condition: 'worn' });
    expect(f.getCondition()).toBe('worn');
    expect(f.getCondition('top')).toBe('worn');
    expect(f.getCondition('bottom')).toBe('torn');
    const whole = new Flexoid({ parts: { top: 'tee', bottom: 'jeans' }, condition: 'worn' });
    expect(tris(f, 'bottom_main')).not.toBe(tris(whole, 'bottom_main'));
    expect(tris(f, 'top_main')).toBe(tris(whole, 'top_main'));
    f.setCondition('pristine', 'top');
    const json = JSON.parse(JSON.stringify(f.toJSON())) as FlexoidConfig;
    expect(json.condition).toBe('worn');
    expect(json.parts!.top).toEqual({ id: 'tee', condition: 'pristine' });
    const again = new Flexoid(json);
    expect(again.toJSON()).toEqual(f.toJSON());
    expect(again.stats()).toEqual(f.stats());
    f.setCondition(null, 'top');
    expect(f.toJSON().parts!.top).toBe('tee');
  });

  it('armour stays in one piece, and a skirt keeps its waist', () => {
    const plate = (condition: 'pristine' | 'torn') => new Flexoid({ parts: { top: 'plate', bottom: 'plate' }, condition });
    expect(plate('torn').stats().triangles).toBe(plate('pristine').stats().triangles);
    // a dress is torn at the hem of its skirt, not at the seam the skirt hangs from
    const dress = (condition: 'pristine' | 'ragged') => new Flexoid({ parts: { top: 'dress' }, condition });
    const box = (f: Flexoid) => {
      const g = (f.object.getObjectByName('top_main') as SkinnedMesh).geometry;
      g.computeBoundingBox();
      return g.boundingBox!;
    };
    expect(box(dress('ragged')).min.y).toBeGreaterThan(box(dress('pristine')).min.y);
    check(dress('ragged'), 'ragged dress');
  });

  // cloth tears in these slots; everything else only fades, so one torn build of each is enough
  const TEARS = ['top', 'bottom', 'cape'];
  for (const slot of SLOTS) {
    // a slot that tears builds six of each part: in two halves, so that neither runs out of time
    const halves = TEARS.includes(slot) ? 2 : 1;
    for (let half = 0; half < halves; half++) {
      it(`every ${slot} builds worn out${halves > 1 ? ` (${half + 1} of ${halves})` : ''}`, () => {
        for (const part of listParts(slot).filter((_, i) => i % halves === half)) {
          for (const condition of TEARS.includes(slot) ? (['ragged', 'torn'] as const) : (['torn'] as const)) {
            for (const bodyName of TEARS.includes(slot) ? ['default', 'largest', 'chibi'] : ['default']) {
              const f = new Flexoid({ body: BODIES[bodyName], parts: { [slot]: part.id }, condition });
              check(f, `${condition} ${slot}/${part.id} on ${bodyName}`);
              f.dispose();
            }
          }
        }
      });
    }
  }
});

describe('configuration', () => {
  for (const group of PRESET_GROUPS) {
    it(`round-trips the ${group.label} presets through JSON`, () => {
      for (const name of group.names.filter((n) => !group.everyday.includes(n))) {
        const a = new Flexoid(PRESETS[name]);
        const json = JSON.parse(JSON.stringify(a.toJSON())) as FlexoidConfig;
        const b = new Flexoid(json);
        expect(b.toJSON(), name).toEqual(a.toJSON());
        expect(b.stats(), name).toEqual(a.stats());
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

describe('people', () => {
  const wornBy = (cfg: FlexoidConfig) => {
    const worn: Partial<Record<SlotId, PartDef>> = {};
    for (const slot of SLOTS) {
      const sel = cfg.parts?.[slot];
      const id = typeof sel === 'string' ? sel : sel?.id;
      if (id) worn[slot] = getPart(slot, id)!;
    }
    return worn;
  };

  it('is the hero it always was when nothing says who it is', () => {
    expect(personBody()).toEqual(DEFAULT_BODY);
    expect(personBody({ age: 'adult', build: 'heroic', frame: 'masculine' })).toEqual(DEFAULT_BODY);
    const f = new Flexoid();
    expect(f.getBody()).toEqual(DEFAULT_BODY);
    expect(f.getPerson()).toEqual({});
    expect(f.toJSON()).not.toHaveProperty('age');
    f.dispose();
  });

  it('takes an age, a build and a frame as where the sliders start', () => {
    const child = personBody({ age: 'child' });
    expect(child.height).toBeLessThan(1.45);
    expect(child.headSize).toBeGreaterThan(1.2);
    expect(child.legLength).toBeLessThan(0.9);
    const elder = personBody({ age: 'elder' });
    expect(elder.stoop).toBeGreaterThan(0.3);
    expect(elder.height).toBeLessThan(DEFAULT_BODY.height);
    expect(personBody({ build: 'heavy' }).waist).toBeGreaterThan(personBody({ build: 'average' }).waist + 0.2);
    expect(personBody({ build: 'slight' }).arms).toBeLessThan(personBody({ build: 'athletic' }).arms);
    const she = personBody({ build: 'average', frame: 'feminine' });
    const he = personBody({ build: 'average' });
    expect(she.shoulders).toBeLessThan(he.shoulders);
    expect(she.hips).toBeGreaterThan(he.hips);
    expect(she.bust).toBeGreaterThan(0.3);
    // whatever a config sets itself wins
    const f = new Flexoid({ age: 'child', body: { height: 1.5 }, colors: { hair: '#b0733a' } });
    expect(f.getBody().height).toBe(1.5);
    expect(f.getBody().headSize).toBe(child.headSize);
    f.dispose();
    // every slider of every person is inside its range
    for (const age of AGES) for (const build of BUILDS) for (const frame of FRAMES) for (const p of BODY_PARAMS) {
      const v = personBody({ age, build, frame })[p.key];
      expect(v >= p.min && v <= p.max, `${age} ${build} ${frame}: ${p.key} = ${v}`).toBe(true);
    }
  });

  it('builds every kind of person, dressed', () => {
    const parts = { hair: 'short', top: 'coverall', bottom: 'coverall', boots: 'workboots', harness: 'apron', belt: 'toolbelt', hat: 'flatcap' };
    for (const age of AGES) {
      for (const build of BUILDS) {
        for (const frame of FRAMES) {
          const f = new Flexoid({ age, build, frame, parts });
          check(f, `${age} ${build} ${frame}`);
          f.dispose();
        }
      }
    }
  });

  it('greys and lines an elder, and remembers who it is', () => {
    const f = new Flexoid({ age: 'elder', build: 'slight', frame: 'feminine', parts: { hair: 'bun' } });
    expect(f.getFace().lines).toBe('aged');
    expect(f.toJSON().colors?.hair).toBe('#9a9a9a');
    const json = JSON.parse(JSON.stringify(f.toJSON())) as FlexoidConfig;
    expect(json).toMatchObject({ age: 'elder', build: 'slight', frame: 'feminine' });
    const g = new Flexoid(json);
    expect(g.toJSON()).toEqual(f.toJSON());
    expect(g.getBody()).toEqual(f.getBody());
    // changing who it is moves the sliders, the face and grey hair with it
    g.setPerson({ age: 'adult' });
    expect(g.getPerson()).toEqual({ age: 'adult', build: 'slight', frame: 'feminine' });
    expect(g.getBody()).toEqual(personBody({ age: 'adult', build: 'slight', frame: 'feminine' }));
    expect(g.getFace().lines).toBe('light');
    expect(g.toJSON().colors?.hair).not.toBe('#9a9a9a');
    g.setPerson({ age: 'child' });
    expect(g.getFace().lines).toBe('none');
    expect(g.getBody().height).toBeLessThan(1.45);
    f.dispose();
    g.dispose();
  });

  it('bends an elder in every clip but the T-pose', () => {
    const lean = (cfg: FlexoidConfig, clip: 'Idle' | 'Walk' | 'TPose') => {
      const f = new Flexoid(cfg);
      f.play(clip, { fade: 0 });
      f.update(0.4);
      f.object.updateMatrixWorld(true);
      const at = (bone: 'Head' | 'Hips') => f.bones[bone].getWorldPosition(f.bones.Root.position.clone());
      const out = (at('Head').z - at('Hips').z) / f.getBody().height;
      f.dispose();
      return out;
    };
    for (const clip of ['Idle', 'Walk'] as const) expect(lean({ age: 'elder' }, clip), clip).toBeGreaterThan(lean({}, clip) + 0.03);
    expect(lean({ age: 'elder' }, 'TPose')).toBeCloseTo(lean({ body: { height: personBody({ age: 'elder' }).height } }, 'TPose'), 3);
    // posture is a slider like any other
    expect(lean({ body: { stoop: 1 } }, 'Idle')).toBeGreaterThan(lean({ body: { stoop: 0.5 } }, 'Idle'));
  });

  it('has ordinary people ready-made in every world', () => {
    const cat = describeCatalogue();
    for (const group of PRESET_GROUPS) {
      expect(group.everyday.length, group.label).toBeGreaterThan(1);
      for (const name of group.everyday) {
        const e = EVERYDAY_PRESETS[name];
        expect(PRESETS[name]).toBe(e.config);
        expect(e.theme).toBe(group.theme);
        expect(e.about.length, name).toBeGreaterThan(30);
        expect(cat.presets.find((p) => p.name === name)).toMatchObject({ theme: e.theme, walk: e.walk, about: e.about });
        // dressed from their own world, in colours those parts have
        for (const [slot, def] of Object.entries(wornBy(e.config)) as [SlotId, PartDef][]) {
          expect(!def.themes || def.themes.includes(e.theme), `${name} ${slot}/${def.id}`).toBe(true);
          const sel = e.config.parts![slot];
          if (typeof sel === 'object' && sel?.colors) for (const ch of Object.keys(sel.colors)) expect(def.channels[ch], `${name} ${slot}/${def.id}.${ch}`).toBeTruthy();
        }
        expect(findClashes(wornBy(e.config)), name).toEqual([]);
        expect(validateConfig(e.config, e.theme).changes, name).toEqual([]);
        // an ordinary person says who they are and leaves most sliders alone
        expect(e.config.age ?? e.config.build ?? e.config.frame, name).toBeTruthy();
        expect(e.config.build, name).not.toBe('heroic');
      }
    }
    const everyday = Object.values(EVERYDAY_PRESETS);
    for (const age of AGES) expect(everyday.some((e) => (e.config.age ?? 'adult') === age), age).toBe(true);
    expect(new Set(everyday.map((e) => e.config.colors?.skin)).size).toBeGreaterThan(6);
    expect(everyday.filter((e) => e.config.frame === 'feminine').length).toBeGreaterThan(5);
  });

  it('round-trips the everyday presets through JSON', () => {
    for (const [name, e] of Object.entries(EVERYDAY_PRESETS)) {
      const a = new Flexoid(e.config);
      const json = JSON.parse(JSON.stringify(a.toJSON())) as FlexoidConfig;
      const b = new Flexoid(json);
      expect(b.toJSON(), name).toEqual(a.toJSON());
      expect(b.stats(), name).toEqual(a.stats());
      a.dispose();
      b.dispose();
    }
  });

  it('draws the people of a walk of life, in every world', () => {
    for (const theme of THEMES) {
      for (const walk of WALKS) {
        for (let seed = 1; seed <= 8; seed++) {
          const cfg = randomConfig(seed, { theme, walk });
          const what = `${theme} ${walk} ${seed}`;
          expect(randomConfig(seed, { theme, walk }), what).toEqual(cfg);
          expect(randomPerson(seed, { theme, walk }), what).toEqual(cfg);
          expect(AGES.includes(cfg.age!) && BUILDS.includes(cfg.build!) && FRAMES.includes(cfg.frame!), what).toBe(true);
          const worn = wornBy(cfg);
          expect(worn.top && worn.bottom && worn.boots, `${what} is dressed`).toBeTruthy();
          for (const [slot, def] of Object.entries(worn) as [SlotId, PartDef][]) {
            expect(!def.themes || def.themes.includes(theme), `${what} ${slot}/${def.id} belongs`).toBe(true);
            expect(def.walks?.length, `${what} ${slot}/${def.id} is worn by someone`).not.toBe(0);
            // only the clothes everyone needs are borrowed from another walk of life
            if (!['top', 'bottom', 'boots'].includes(slot)) expect(!def.walks || def.walks.includes(walk), `${what} ${slot}/${def.id} suits`).toBe(true);
            if (!['guard', 'rogue', 'traveller', 'gentry'].includes(walk) || cfg.age === 'child') expect(def.tags ?? [], `${what} ${slot}/${def.id}`).not.toContain('weapon');
          }
          if (worn.top!.tags?.includes('onepiece')) expect(worn.bottom!.id, what).toBe(worn.top!.id);
          else expect(worn.bottom!.tags ?? [], what).not.toContain('onepiece');
          expect(worn.bottom!.id, what).not.toBe('briefs');
          if (cfg.age === 'child' || cfg.frame === 'feminine') expect(worn.beard, what).toBeUndefined();
          expect(findClashes(worn), what).toEqual([]);
          expect(validateConfig(cfg, theme).changes, what).toEqual([]);
          expect(SKIN_TONES.slice(0, 8), what).toContain(cfg.colors!.skin);
        }
      }
    }
  });

  it('builds them, and keeps to what it is told about them', () => {
    let n = 0;
    for (const theme of THEMES) {
      for (const walk of WALKS) {
        if (n++ % 3) continue;
        const f = new Flexoid(randomConfig(n, { theme, walk }));
        check(f, `${theme} ${walk}`);
        f.dispose();
      }
    }
    for (let seed = 1; seed <= 20; seed++) {
      expect(randomConfig(seed, { walk: 'guard', age: 'child' }).age).toBe('child');
      expect(randomConfig(seed, { age: 'elder', build: 'heavy', frame: 'feminine' })).toMatchObject({ age: 'elder', build: 'heavy', frame: 'feminine' });
      // an option changes that one thing about the person, not who else they are
      const a = randomConfig(seed, { walk: 'townsfolk' });
      const b = randomConfig(seed, { walk: 'townsfolk', build: 'slight' });
      expect(b.age).toBe(a.age);
      expect(b.frame).toBe(a.frame);
      expect(b.colors).toEqual(a.colors);
    }
    // without a walk of life or a word about the person it is the generator it always was
    expect(randomConfig(7, { theme: 'modern' })).not.toHaveProperty('age');
  });

  it('makes a crowd of many kinds', () => {
    const crowd = Array.from({ length: 240 }, (_, i) => randomConfig(i + 1, { theme: 'historic', walk: 'townsfolk' }));
    const count = <T>(of: (c: FlexoidConfig) => T) => {
      const m = new Map<T, number>();
      for (const c of crowd) m.set(of(c), (m.get(of(c)) ?? 0) + 1);
      return m;
    };
    const skin = count((c) => c.colors!.skin);
    expect(skin.size).toBe(8);
    for (const n of skin.values()) expect(n).toBeGreaterThan(12);
    const ages = count((c) => c.age);
    expect(ages.get('adult')!).toBeGreaterThan(130);
    expect(ages.get('elder')!).toBeGreaterThan(20);
    expect(ages.get('child')!).toBeGreaterThan(10);
    const builds = count((c) => c.build);
    expect(builds.get('heroic') ?? 0).toBe(0);
    for (const b of ['slight', 'average', 'heavy'] as const) expect(builds.get(b)!, b).toBeGreaterThan(25);
    const frames = count((c) => c.frame);
    expect(Math.abs(frames.get('feminine')! - 120)).toBeLessThan(30);
    expect(count((c) => c.colors!.hair).size).toBeGreaterThan(6);
    // elders are grey or white, nine in ten
    const old = crowd.filter((c) => c.age === 'elder');
    expect(old.filter((c) => ['#9a9a9a', '#f3efe6'].includes(c.colors!.hair!)).length).toBeGreaterThan(old.length * 0.7);
    // a skirt or a dress on a man is the exception
    const men = crowd.filter((c) => c.frame === 'masculine' && c.age !== 'child');
    const skirted = men.filter((c) => ['longskirt', 'skirt'].includes(typeof c.parts!.bottom === 'string' ? c.parts!.bottom : (c.parts!.bottom?.id ?? '')));
    expect(skirted.length).toBeLessThan(men.length * 0.2);
    expect(count((c) => JSON.stringify(c.parts)).size).toBeGreaterThan(220);
  });
});

describe('catalogue as data', () => {
  type Schema = { type?: unknown; enum?: unknown[]; properties?: Record<string, Schema>; required?: string[]; additionalProperties?: unknown; description?: string };
  /** What a strict response format refuses or caps: unions, optional keys, open objects, bounds. */
  function refused(s: Schema, path = '$'): string[] {
    const bad = ['anyOf', 'oneOf', 'allOf', 'not', '$ref', 'minimum', 'maximum', 'pattern', 'minLength', 'maxLength'].filter((k) => k in s).map((k) => `${path}: ${k}`);
    if (typeof s.type !== 'string') bad.push(`${path}: type ${JSON.stringify(s.type)}`);
    if (s.enum && new Set(s.enum.map((e) => String(e).toLowerCase())).size !== s.enum.length) bad.push(`${path}: enum values differ only in case`);
    if (s.type !== 'object') return bad;
    if (s.additionalProperties !== false) bad.push(`${path}: open object`);
    if (JSON.stringify(s.required) !== JSON.stringify(Object.keys(s.properties ?? {}))) bad.push(`${path}: optional keys`);
    for (const [k, v] of Object.entries(s.properties ?? {})) bad.push(...refused(v, `${path}.${k}`));
    return bad;
  }
  /** Some answer the schema allows, sliders out of range included. */
  function answer(s: Schema, r: () => number): unknown {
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
          if (!ids.length) expect(parts[slot], `${theme} ${slot}`).toBeUndefined();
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

describe('animation', () => {
  it('bakes every clip with finite, loopable keys', () => {
    for (const body of Object.values(BODIES)) {
      const f = new Flexoid({ body });
      for (const name of Flexoid.animations) {
        const clip = f.getClip(name);
        expect(clip.duration).toBeCloseTo(CLIP_INFO[name].duration, 5);
        for (const track of clip.tracks) {
          for (const v of track.values) if (!isFinite(v)) throw new Error(`${name}: ${track.name} has a non-finite key`);
          if (CLIP_INFO[name].loop) {
            const n = track.getValueSize();
            const first = Array.from(track.values.slice(0, n));
            const last = Array.from(track.values.slice(-n));
            first.forEach((v, i) => expect(Math.abs(Math.abs(v) - Math.abs(last[i])), `${name}: ${track.name} loops`).toBeLessThan(1e-4));
          }
        }
      }
    }
  });

  it('files every clip in a group and has the staples games ask for', () => {
    for (const name of Flexoid.animations) expect(CLIP_GROUPS, name).toContain(CLIP_INFO[name].group);
    for (const group of CLIP_GROUPS) expect(Flexoid.animations.some((n) => CLIP_INFO[n].group === group), group).toBe(true);
    for (const name of ['Idle', 'Walk', 'Run', 'Jump', 'Sneak', 'Climb', 'Talk', 'Nod', 'Point', 'PickUp', 'Interact', 'Give', 'Punch', 'Hit', 'Die'] as const) {
      expect(Flexoid.animations, name).toContain(name);
    }
    for (const name of ['WalkBack', 'StrafeLeft', 'StrafeRight', 'Sprint', 'TurnLeft', 'TurnRight', 'Land', 'Roll', 'Crawl', 'Swim', 'Hang', 'Mantle'] as const) {
      expect(Flexoid.animations, name).toContain(name);
    }
    for (const name of ['Slash', 'Stab', 'Parry', 'Knockdown', 'GetUp', 'AimPistol', 'AimRifle', 'Reload', 'Chop', 'Mine', 'Fish', 'Eat', 'Drive', 'Ride'] as const) {
      expect(Flexoid.animations, name).toContain(name);
    }
    expect(Flexoid.animations.length).toBeGreaterThan(110);
  });

  it('says how the character moves while a clip plays', () => {
    for (const name of Flexoid.animations) {
      const info = CLIP_INFO[name];
      if (info.heading !== undefined) expect(info.speed, `${name}: a heading goes with a speed`).toBeGreaterThan(0);
      if (info.holds || info.ends || info.turn) expect(info.loop, `${name}: ends somewhere else, so it cannot loop`).toBe(false);
    }
    expect(CLIP_INFO.Walk.heading ?? 0).toBe(0);
    expect(CLIP_INFO.WalkBack.heading).toBe(180);
    expect(CLIP_INFO.StrafeLeft.heading).toBe(90);
    expect(CLIP_INFO.StrafeRight.heading).toBe(-90);
    expect(CLIP_INFO.TurnLeft.turn).toBe(90);
    expect(CLIP_INFO.TurnRight.turn).toBe(-90);
    expect(CLIP_INFO.Mantle.ends?.[1]).toBeGreaterThan(1.5);
    expect(CLIP_INFO.Sprint.speed!).toBeGreaterThan(CLIP_INFO.Run.speed!);
  });

  it('gets up from where a knockdown leaves the body', () => {
    const f = new Flexoid(PRESETS.Adventurer);
    const pose = (name: 'Knockdown' | 'Die' | 'GetUp', at: 'start' | 'end') => {
      const clip = f.getClip(name);
      return clip.tracks.map((tr) => {
        const n = tr.getValueSize();
        return Array.from(at === 'start' ? tr.values.slice(0, n) : tr.values.slice(-n));
      });
    };
    const up = pose('GetUp', 'start');
    const names = f.getClip('GetUp').tracks.map((tr) => tr.name);
    for (const from of ['Knockdown', 'Die'] as const) {
      const down = pose(from, 'end');
      names.forEach((track, i) => {
        // the cape and the arms settle their own way; the body, legs and where it lies must agree
        if (!/^(Hips|Spine|Chest|.*UpperLeg|.*LowerLeg)\./.test(track)) return;
        const same = track.endsWith('.position') ? Math.hypot(...up[i].map((v, k) => v - down[i][k])) : 1 - Math.abs(up[i].reduce((s, v, k) => s + v * down[i][k], 0));
        expect(same, `${from} → GetUp: ${track}`).toBeLessThan(track.endsWith('.position') ? 0.03 : 0.01);
      });
    }
  });

  it('leaves out keys a player can put back, without moving anything', () => {
    const f = new Flexoid(PRESETS.Adventurer);
    for (const name of ['Idle', 'Run', 'Slash', 'Swim'] as const) {
      const full = bakeClip(name, f.rig, 0);
      const lean = bakeClip(name, f.rig);
      const keys = (c: typeof full) => c.tracks.reduce((s, tr) => s + tr.times.length, 0);
      expect(keys(lean), name).toBeLessThan(keys(full) * (name === 'Idle' ? 0.7 : 1));
      lean.tracks.forEach((tr, i) => {
        const ref = full.tracks[i];
        expect(tr.name).toBe(ref.name);
        expect(tr.times[tr.times.length - 1]).toBeCloseTo(ref.times[ref.times.length - 1], 5);
        const n = tr.getValueSize();
        const a = (tr as any).createInterpolant();
        for (let k = 0; k < ref.times.length; k++) {
          const got = a.evaluate(ref.times[k]);
          if (n === 4) {
            let dot = 0;
            for (let s = 0; s < 4; s++) dot += got[s] * ref.values[k * 4 + s];
            // within a fifth of a degree of the frame it replaces
            expect(1 - Math.abs(dot), `${name}: ${tr.name} at ${ref.times[k]}`).toBeLessThan(2e-6);
          } else {
            for (let s = 0; s < n; s++) expect(Math.abs(got[s] - ref.values[k * n + s])).toBeLessThan(0.002);
          }
        }
      });
    }
  });

  it('sends hands where a clip reaches for them', () => {
    for (const body of [BODIES.default, BODIES.chibi]) {
      const f = new Flexoid({ body });
      const at = (bone: 'LeftHand' | 'RightHand' | 'LeftLowerLeg' | 'Head') => f.bones[bone].getWorldPosition(f.bones.Root.position.clone());
      const h = f.getBody().height;
      // clapping: the wrists meet and part
      f.play('Clap', { fade: 0 });
      let near = Infinity;
      let far = 0;
      for (let i = 0; i < 24; i++) {
        f.update(1 / 30);
        f.object.updateMatrixWorld(true);
        const d = at('LeftHand').distanceTo(at('RightHand')) / h;
        near = Math.min(near, d);
        far = Math.max(far, d);
      }
      expect(near).toBeLessThan(0.06);
      expect(far).toBeGreaterThan(0.14);
      // kneeling: a hand rests on the raised knee
      f.play('Kneel', { fade: 0 });
      f.update(0.5);
      f.object.updateMatrixWorld(true);
      expect(at('LeftHand').distanceTo(at('LeftLowerLeg')) / h).toBeLessThan(0.12);
      // saluting: the hand comes up beside the head
      f.play('Salute', { fade: 0 });
      f.update(0.9);
      f.object.updateMatrixWorld(true);
      expect(at('RightHand').distanceTo(at('Head')) / h).toBeLessThan(0.2);
      expect(at('RightHand').y).toBeGreaterThan(at('Head').y - 0.05 * h);
    }
  });

  it('plays and keeps feet on the floor', () => {
    const f = new Flexoid(PRESETS.Adventurer);
    f.play('Walk', { fade: 0 });
    for (let i = 0; i < 40; i++) {
      f.update(1 / 30);
      f.object.updateMatrixWorld(true);
      for (const side of ['Left', 'Right'] as const) {
        const y = f.bones[`${side}Foot`].getWorldPosition(f.bones.Root.position.clone()).y;
        expect(y).toBeGreaterThan(0.03);
        expect(y).toBeLessThan(0.45);
      }
    }
  });
});

describe('things in hands', () => {
  /** A grip point's place and axes in the character's space, at a moment of a clip. */
  const gripAt = (f: Flexoid, hand: 'L' | 'R', clip?: ClipName, t = 0) => {
    if (clip) {
      f.play(clip, { fade: 0 });
      f.mixer.setTime(t);
    } else f.stop();
    f.object.updateMatrixWorld(true);
    const m = f.grips[hand].matrixWorld;
    const axis = (i: number) => new Vector3().setFromMatrixColumn(m, i).normalize();
    return { at: new Vector3().setFromMatrixPosition(m), x: axis(0), y: axis(1), z: axis(2) };
  };

  it('has a grip point in each fist, a thing facing the same way in either', () => {
    for (const [name, body] of Object.entries(BODIES)) {
      const f = new Flexoid({ body });
      const L = gripAt(f, 'L');
      const R = gripAt(f, 'R');
      for (const hand of ['L', 'R'] as const) {
        const grip = f.grips[hand];
        expect(grip.name).toBe(GRIP_NAMES[hand]);
        expect(grip.parent, name).toBe(f.bones[hand === 'L' ? 'LeftHand' : 'RightHand']);
        // inside the hand: nearer the wrist than the fingertips are
        expect(grip.position.length(), name).toBeLessThan(f.rig.dims.handLen * f.rig.K);
        expect(grip.position.y, `${name}: on the palm side`).toBeLessThan(0);
        expect(Object.keys(grip.userData.closed), name).toEqual(fingerBones(hand));
      }
      // in the T-pose the handle runs out past the thumb, which is forward, and the thing faces along the fingers
      for (const g of [L, R]) expect(g.y.z, name).toBeGreaterThan(0.9);
      expect(L.z.x, name).toBeGreaterThan(0.9);
      expect(R.z.x, name).toBeLessThan(-0.9);
      // one is the mirror image of the other
      expect(R.at.x, name).toBeCloseTo(-L.at.x, 5);
      expect(R.at.y, name).toBeCloseTo(L.at.y, 5);
      expect(R.y.x, name).toBeCloseTo(-L.y.x, 5);
      expect(R.y.z, name).toBeCloseTo(L.y.z, 5);
      f.dispose();
    }
    // forearms level and thumbs on top, both hands hold a thing the way the character itself stands: up, ahead, left
    const f = new Flexoid();
    for (const hand of ['L', 'R'] as const) {
      const g = gripAt(f, hand, 'AimPistol', 0.5);
      if (hand === 'R') {
        expect(g.y.y).toBeGreaterThan(0.99);
        expect(g.z.z).toBeGreaterThan(0.99);
        expect(g.x.x).toBeGreaterThan(0.99);
      }
    }
  });

  it('holds a thing with the fingers closed round it whatever plays, and lets it go', () => {
    const f = new Flexoid(PRESETS.Smith);
    const plain = new Flexoid(PRESETS.Smith);
    const hammer = new Group();
    const fingers = (g: Flexoid, hand: 'L' | 'R') => fingerBones(hand).map((b) => g.bones[b].quaternion.toArray().map((v) => +v.toFixed(4)));
    f.play('Walk', { fade: 0 });
    plain.play('Walk', { fade: 0 });
    f.update(0.2);
    plain.update(0.2);
    expect(fingers(f, 'R')).toEqual(fingers(plain, 'R'));
    expect(f.hold(hammer, 'R')).toBe(f);
    expect(hammer.parent).toBe(f.grips.R);
    expect(f.holding('R')).toBe(hammer);
    expect(f.holding('L')).toBe(null);
    const closed = fingerBones('R').map((b) => (f.grips.R.userData.closed[b] as number[]).map((v) => +v.toFixed(4)));
    for (let i = 0; i < 12; i++) {
      f.update(1 / 30);
      plain.update(1 / 30);
      expect(fingers(f, 'R'), 'the hand that holds stays closed').toEqual(closed);
      expect(fingers(f, 'L'), 'the other hand is left to the clip').toEqual(fingers(plain, 'L'));
    }
    expect(fingers(f, 'R')).not.toEqual(fingers(plain, 'R'));
    // other proportions: it is still held, in a hand of another size
    const reach = f.grips.R.position.length();
    f.setBody({ hands: 1.3 });
    plain.setBody({ hands: 1.3 });
    expect(hammer.parent).toBe(f.grips.R);
    expect(f.grips.R.position.length()).toBeGreaterThan(reach * 1.2);
    // moved to the other hand, then put down: the fingers go back to what the clip does
    f.hold(hammer, 'L');
    expect(f.holding('R')).toBe(null);
    expect(hammer.parent).toBe(f.grips.L);
    expect(f.release('L')).toBe(hammer);
    expect(hammer.parent).toBe(null);
    expect(f.release('L')).toBe(null);
    f.update(1 / 30);
    plain.update(1 / 30);
    for (const hand of ['L', 'R'] as const) expect(fingers(f, hand), hand).toEqual(fingers(plain, hand));
    // an open hand on request: a thing lying on the palm
    f.hold(hammer, 'R', { fingers: false });
    f.update(1 / 30);
    plain.update(1 / 30);
    expect(fingers(f, 'R')).toEqual(fingers(plain, 'R'));
  });

  it('says what the hands have hold of, clip by clip', () => {
    const GRIPS = ['handle', 'item', 'support', 'fixed'];
    let n = 0;
    for (const name of Flexoid.animations) {
      const hands = CLIP_INFO[name].hands;
      if (!hands) continue;
      n++;
      for (const use of Object.values(hands)) {
        expect(GRIPS, name).toContain(use.grip);
        expect(use.thing.length, name).toBeGreaterThan(2);
        expect(use.from ?? 0, name).toBeLessThan(use.to ?? CLIP_INFO[name].duration);
        expect(use.to ?? 0, name).toBeLessThanOrEqual(CLIP_INFO[name].duration);
      }
    }
    expect(n).toBeGreaterThan(25);
    for (const name of ['Chop', 'Mine', 'Dig', 'Hammer', 'Attack', 'Slash', 'AimPistol', 'AimRifle', 'Drink'] as const) expect(CLIP_INFO[name].hands?.R?.grip, name).toBe('handle');
    expect(CLIP_INFO.Shoot.hands?.L?.grip).toBe('handle');
    expect(CLIP_INFO.Idle.hands).toBeUndefined();
    // the same travels with the baked clip
    const f = new Flexoid();
    expect(f.getClip('Chop').userData.hands).toEqual(CLIP_INFO.Chop.hands);
    expect(f.getClip('Walk').userData).toMatchObject({ loop: true, speed: CLIP_INFO.Walk.speed, group: 'Move' });
  });

  it('points a held tool where the work is, without moving a bone for it', () => {
    for (const [bodyName, body] of [['default', BODIES.default], ['chibi', BODIES.chibi]] as const) {
      const f = new Flexoid({ body });
      // only clips drawn for a tool turn the grip; the rest leave it as the hand holds a thing by itself
      const turned = Flexoid.animations.filter((n) => f.getClip(n).tracks.some((t) => t.name.includes('Grip')));
      for (const name of ['Attack', 'Slash', 'Stab', 'Smash', 'Chop', 'Mine', 'Dig', 'AimPistol', 'AimRifle', 'Reload', 'Drink', 'Water', 'Fish'] as const) expect(turned, name).toContain(name);
      for (const name of ['Idle', 'Walk', 'Run', 'Hammer', 'Punch', 'Wave'] as const) expect(turned, name).not.toContain(name);
      for (const name of turned) {
        const clip = f.getClip(name);
        expect(clip.tracks.filter((t) => !t.name.includes('Grip')).length, `${name}: one track a bone and the hips' place, as before`).toBe(BONE_NAMES.length);
        for (const t of clip.tracks.filter((t) => t.name.includes('Grip'))) expect(t.name).toMatch(/^(Left|Right)Grip\.quaternion$/);
      }
      const what = (clip: string) => `${bodyName}: ${clip}`;
      // a thrust: the point at the target; a pistol: level and straight ahead
      expect(gripAt(f, 'R', 'Stab', 0.4).y.z, what('Stab')).toBeGreaterThan(0.97);
      const pistol = gripAt(f, 'R', 'AimPistol', 1);
      expect(pistol.z.z, what('AimPistol')).toBeGreaterThan(0.99);
      expect(pistol.y.y, what('AimPistol')).toBeGreaterThan(0.99);
      expect(gripAt(f, 'R', 'FirePistol', 0.05).z.y, what('FirePistol kicks up')).toBeGreaterThan(0.2);
      // a long gun lies in both hands
      for (const [clip, t] of [['AimRifle', 1], ['FireRifle', 0.05]] as const) {
        const R = gripAt(f, 'R', clip, t);
        const L = gripAt(f, 'L', clip, t);
        const to = L.at.clone().sub(R.at);
        expect(to.clone().normalize().dot(R.z), what(clip)).toBeGreaterThan(0.999);
        expect(R.y.y, what(clip)).toBeGreaterThan(0.9);
      }
      // a pick: behind the head at the top of the swing, in the face ahead at the bottom
      const up = gripAt(f, 'R', 'Mine', 0.55);
      expect(up.y.z, what('Mine, wound up')).toBeLessThan(-0.5);
      expect(up.at.clone().addScaledVector(up.y, 0.7 * f.rig.K).z, what('Mine, wound up')).toBeLessThan(up.at.z);
      const down = gripAt(f, 'R', 'Mine', 0.8);
      expect(down.y.z, what('Mine, struck')).toBeGreaterThan(0.8);
      expect(down.y.y, what('Mine, struck')).toBeLessThan(0);
      // a maul ends in the ground ahead, a spade starts with its blade there, a cup stays upright until it is tipped
      const smash = gripAt(f, 'R', 'Smash', 0.76);
      expect(smash.at.y + smash.y.y * 0.8 * f.rig.K, what('Smash')).toBeLessThan(0.25 * f.rig.K);
      expect(gripAt(f, 'R', 'Dig', 0).y.y, what('Dig')).toBeGreaterThan(0.9);
      expect(gripAt(f, 'R', 'Drink', 0).y.y, what('Drink')).toBeGreaterThan(0.99);
      expect(gripAt(f, 'R', 'Drink', 1.3).y.z, what('Drink')).toBeLessThan(-0.5);
      // and back to rest when a clip that does not turn it takes over
      const rest = new Quaternion().copy(f.grips.R.quaternion);
      f.stop();
      f.play('Idle', { fade: 0 });
      f.update(0.1);
      expect(f.grips.R.quaternion.angleTo(new Flexoid({ body }).grips.R.quaternion), what('rest')).toBeLessThan(1e-4);
      expect(rest.angleTo(f.grips.R.quaternion), what('was turned')).toBeGreaterThan(0.1);
      f.dispose();
    }
  });

  it('writes the grip points, the closed hand and the tool tracks into the exported file', async () => {
    const f = new Flexoid(PRESETS.Farmer);
    const glb = await exportGLB(f, { animations: ['Idle', 'Chop'] });
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
    const index = (name: string) => json.nodes.findIndex((n: { name: string }) => n.name === name);
    for (const hand of ['L', 'R'] as const) {
      const grip = json.nodes[index(GRIP_NAMES[hand])];
      expect(grip, GRIP_NAMES[hand]).toBeDefined();
      expect(json.nodes[index(hand === 'L' ? 'LeftHand' : 'RightHand')].children).toContain(index(GRIP_NAMES[hand]));
      expect(grip.rotation.length).toBe(4);
      expect(Object.keys(grip.extras.closed)).toEqual(fingerBones(hand));
      for (const skin of json.skins) expect(skin.joints, 'a grip point is no bone').not.toContain(index(GRIP_NAMES[hand]));
    }
    const [idle, chop] = json.animations;
    const targets = (a: { channels: { target: { node: number } }[] }) => a.channels.map((c) => c.target.node);
    expect(targets(chop)).toContain(index('RightGrip'));
    expect(targets(idle)).not.toContain(index('RightGrip'));
    expect(chop.extras.hands).toEqual(CLIP_INFO.Chop.hands);
    expect(idle.extras.loop).toBe(true);
    // a loaded character is a plain tree of named nodes: the same helper closes its hand
    const root = new Object3D();
    const hand = new Object3D();
    const grip = new Object3D();
    grip.name = 'RightGrip';
    grip.userData.closed = json.nodes[index('RightGrip')].extras.closed;
    const bones = fingerBones('R').map((name) => Object.assign(new Object3D(), { name }));
    hand.add(grip, ...bones);
    root.add(hand);
    const held = new HandGrip(root, 'R');
    held.apply();
    bones.forEach((b) => expect(b.quaternion.toArray().map((v) => +v.toFixed(4)), b.name).toEqual((grip.userData.closed[b.name] as number[]).map((v) => +v.toFixed(4))));
    held.release();
    bones.forEach((b) => expect(b.quaternion.w, b.name).toBe(1));
  });
});

describe('export', () => {
  it('writes a GLB with one skeleton, skinned meshes and all animations', async () => {
    const f = new Flexoid(PRESETS.Knight);
    f.play('Run', { fade: 0 });
    f.update(0.2);
    const before = f.bones.LeftUpperLeg.quaternion.clone();
    const glb = await exportGLB(f);
    expect(f.bones.LeftUpperLeg.quaternion.equals(before), 'pose restored after export').toBe(true);
    const view = new DataView(glb);
    expect(view.getUint32(0, true)).toBe(0x46546c67); // "glTF"
    const jsonLen = view.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, jsonLen)));
    expect(json.animations.length).toBe(Flexoid.animations.length - 1);
    expect(json.skins.length).toBeGreaterThan(0);
    for (const skin of json.skins) expect(skin.joints.length).toBe(BONE_NAMES.length);
    const joints = new Set<number>(json.skins.flatMap((s: { joints: number[] }) => s.joints));
    expect(joints.size, 'all meshes share one set of joints').toBe(BONE_NAMES.length);
    const names = json.nodes.map((n: { name: string }) => n.name);
    for (const bone of ['Hips', 'Head', 'LeftHand', 'RightFoot']) expect(names).toContain(bone);
    expect(json.meshes.length).toBeGreaterThan(5);
  });

  it('writes only the animations asked for', async () => {
    const f = new Flexoid(PRESETS.Adventurer);
    const read = (glb: ArrayBuffer) => JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, new DataView(glb).getUint32(12, true))));
    const some = await exportGLB(f, { animations: ['Idle', 'Walk', 'AimRifle'] });
    expect(read(some).animations.map((a: { name: string }) => a.name)).toEqual(['Idle', 'Walk', 'AimRifle']);
    const none = await exportGLB(f, { animations: 'none' });
    expect(read(none).animations ?? []).toEqual([]);
    expect(none.byteLength).toBeLessThan(some.byteLength);
  });
});
