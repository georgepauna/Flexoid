import '../src/node';
import { describe, expect, it } from 'vitest';
import { Vector3, DataTexture, MeshStandardMaterial, SkinnedMesh } from 'three';
import { BoneName, ClipName, weightFaults, exportGLB, Flexoid, FlexoidConfig, packGame, resolveStyle, STYLE_NAMES, STYLES, styledBody, styleScene, unpackGame, validateConfig } from '../src';

const LOOK: FlexoidConfig = { build: 'average', parts: { hair: 'short', top: 'shirt', bottom: 'jeans', boots: 'sneakers' } };
const small = { faceResolution: 64 };
const mats = (f: Flexoid) => new Map(f.object.children.filter((o) => (o as SkinnedMesh).isSkinnedMesh).map((o) => [o.name, (o as SkinnedMesh).material as MeshStandardMaterial]));
const sound = (f: Flexoid) => {
  for (const o of f.object.children) {
    const g = (o as SkinnedMesh).geometry;
    if (g) for (const k of ['position', 'normal', 'uv']) if (g.getAttribute(k)) expect((g.getAttribute(k).array as Float32Array).every(Number.isFinite), `${o.name} ${k}`).toBe(true);
  }
};

describe('the style of a character', () => {
  it('is said by name, by number or part by part, and is the inked one where nothing is said', () => {
    expect(resolveStyle()).toEqual({ shape: 0.7, surface: 0.7, lines: 0.7, motion: 0.7 });
    expect(resolveStyle('realistic')).toEqual(resolveStyle(0));
    expect(resolveStyle({ surface: 0 })).toEqual({ shape: 0.7, surface: 0, lines: 0.7, motion: 0.7 });
    expect(resolveStyle('nonsense' as never)).toEqual(resolveStyle('inked'));
    expect(STYLE_NAMES.map((n) => STYLES[n])).toEqual([0, 0.35, 0.7, 1, 2]);
    // (the faceted look is a stop beside the dial, for any part of it)
    expect(resolveStyle({ surface: 2 })).toEqual({ shape: 0.7, surface: 2, lines: 0.7, motion: 0.7 });
    const { config, changes } = validateConfig({ style: 1.4, parts: { bottom: 'jeans' } });
    expect(config.style).toBe(1);
    expect(changes.map((c) => c.path)).toEqual(['style']);
    expect(validateConfig({ style: 'realistic', parts: { bottom: 'jeans' } }).changes).toEqual([]);
    expect(validateConfig({ style: { surface: 0.2, gloss: 1 } }).config.style).toEqual({ surface: 0.2 });
  });

  it('leaves a body as it is in the house style, and gives it a person’s proportions towards 0', () => {
    const f = new Flexoid(LOOK, small), body = f.getBody();
    expect(styledBody(body, 0.7)).toBe(body);
    const real = styledBody(body, 0), story = styledBody(body, 0.35), toon = styledBody(body, 1);
    for (const k of ['eyeSize', 'hands', 'feet', 'shoulders'] as const) expect(real[k], k).toBeLessThan(body[k]);
    // every stop has proportions of its own, and between two of them they are on the way from the one to the other
    for (const k of ['headSize', 'eyeSize'] as const) expect(real[k] < body[k] && body[k] < Math.min(story[k], toon[k]), k).toBe(true);
    expect(toon.headSize).toBeGreaterThan(story.headSize);
    expect(toon.legLength).toBeLessThan(story.legLength);
    expect(styledBody(body, 0.175).headSize).toBeCloseTo((real.headSize + story.headSize) / 2, 6);
    expect(styledBody(body, 0.85).headSize).toBeCloseTo((body.headSize + toon.headSize) / 2, 6);
    // the sliders a game reads are the ones it set, whatever the style makes of them
    f.setStyle('realistic');
    expect(f.getBody()).toEqual(body);
    f.dispose();
  });

  it('moves as a person does towards 0: closer and straighter, the arms hanging, in the same time and to the same place', () => {
    const f = new Flexoid({}, small);
    const at = (clip: ClipName, bone: BoneName, t = 1) => {
      f.play(clip, { fade: 0 }).time = t;
      f.update(0);
      f.object.updateMatrixWorld(true);
      return f.getBone(bone).getWorldPosition(new Vector3());
    };
    const wide = (clip: ClipName, bone: 'Foot' | 'Hand') => at(clip, `Left${bone}`).x - at(clip, `Right${bone}`).x;
    const was = { feet: wide('Idle', 'Foot'), hands: wide('Idle', 'Hand'), hips: at('Idle', 'Hips').y, seat: at('Sit', 'Hips').y, walk: f.getClip('Walk') };
    f.setStyle({ motion: 0 });
    expect(wide('Idle', 'Foot')).toBeLessThan(was.feet - 0.03);
    expect(wide('Idle', 'Hand')).toBeLessThan(was.hands - 0.04);
    expect(at('Idle', 'Hips').y).toBeGreaterThan(was.hips + 0.003);
    // who sits, sits where the chair is, and a gait goes as fast as it went
    expect(at('Sit', 'Hips').y).toBeCloseTo(was.seat, 5);
    const walk = f.getClip('Walk');
    expect([walk.duration, walk.userData.speed]).toEqual([was.walk.duration, was.walk.userData.speed]);
    for (const clip of ['Idle', 'Cheer', 'Slash', 'Shoot'] as const) expect(weightFaults(f, clip), clip).toEqual([]);
    // clips are lent only to one who moves alike, and what plays is baked again when the style changes
    const other = new Flexoid({}, small).clipsFrom(f);
    expect(other.getClip('Wave').userData.calm).toBeUndefined();
    expect(f.getClip('Wave').userData.calm).toBe(1);
    other.setStyle({ motion: 0 });
    expect(other.getClip('Wave').userData.calm).toBe(1);
    const a = f.play('Idle', { fade: 0 });
    f.setStyle('inked');
    expect(f.renewed(a)).not.toBe(a);
    expect(wide('Idle', 'Foot')).toBeCloseTo(was.feet, 6);
    f.dispose();
    other.dispose();
  });

  it('changes what things are made of, and back again to the very same build', () => {
    const f = new Flexoid(LOOK, small), at = () => [...mats(f)].map(([k, m]) => [k, m.color.getHexString(), m.map?.name, m.roughness, f.object.getObjectByName(k)!.children.length]);
    const was = at(), points = f.stats().vertices;
    expect('style' in f.toJSON()).toBe(false);
    f.setStyle('realistic');
    sound(f);
    expect(f.toJSON().style).toBe(0);
    for (const k of ['top_main', 'bottom_main', 'body_skin', 'hair_main']) {
      const m = mats(f).get(k)!;
      expect(m.normalMap, k).toBeTruthy();
      expect(m.roughnessMap, k).toBeTruthy();
    }
    // no pen: a seam is of its cloth, only darker, and follows it
    const seam = [...mats(f)].find(([k]) => k === 'top_ink' || k === 'top_seam')![1], cloth = () => mats(f).get('top_main')!.color;
    f.setPartColor('top', 'main', '#ff0000');
    expect(seam.color.r).toBeGreaterThan(seam.color.b);
    expect(seam.color.r).toBeLessThan(cloth().r);
    f.setConfig(LOOK);
    expect(at()).toEqual(was);
    expect(f.stats().vertices).toBe(points);
    f.dispose();
  });

  it('goes with a game build: relief and what things are made of beside the atlas, and nothing new in an inked one', () => {
    const real = Flexoid.gameData({ ...LOOK, style: 'realistic' }, { lod: 2 }), inked = Flexoid.gameData(LOOK, { lod: 2 });
    expect('relief' in inked).toBe(false);
    for (const a of [real.relief!, real.stuff!]) expect(a.length).toBe(real.atlas.length);
    expect(new Set(real.relief!.filter((_, i) => i % 4 === 0)).size).toBeGreaterThan(20);
    const f = Flexoid.fromGameData(unpackGame(packGame(real))), m = mats(f).get('game_opaque') ?? [...mats(f).values()][0];
    expect(f.getStyle().surface).toBe(0);
    expect((m.normalMap as DataTexture).image.data).not.toBe((m.map as DataTexture).image.data);
    expect((m.roughnessMap as DataTexture).image.data).not.toBe((m.normalMap as DataTexture).image.data);
    f.dispose();
  });

  it('goes into a file with its relief, and what is rough and what is metal', async () => {
    const f = new Flexoid({ ...LOOK, style: 'realistic', detail: 0.6 }, small);
    const glb = (await exportGLB(f, { animations: 'none' })) as ArrayBuffer, head = new DataView(glb).getUint32(12, true);
    const { materials, meshes } = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, head)));
    // (and nothing that only our own shaders read)
    expect(meshes.flatMap((m: { primitives: { attributes: object }[] }) => m.primitives.flatMap((p) => Object.keys(p.attributes))).filter((k: string) => /shade|flow/i.test(k))).toEqual([]);
    expect(f.object.getObjectByName('hair_main')).toMatchObject({ geometry: { attributes: { flow: expect.anything(), shade: expect.anything() } } });
    for (const name of ['body_head', 'top_main']) {
      const m = materials.find((x: { name: string }) => x.name === name);
      expect(m.normalTexture, name).toBeTruthy();
      expect(m.pbrMetallicRoughness.metallicRoughnessTexture, name).toBeTruthy();
    }
    f.dispose();
  }, 60000);

  it('has brows, lashes, a beard and hair that are hairs, which go where the face goes, and an inked one has none of it', () => {
    const f = new Flexoid({ ...LOOK, parts: { ...LOOK.parts, beard: 'full' }, style: 'realistic', detail: 0.6 }, small);
    sound(f);
    void f.expression;
    const mesh = (name: string) => f.object.getObjectByName(name) as SkinnedMesh;
    for (const name of ['body_brow', 'body_lash']) {
      const g = mesh(name).geometry, shapes = mesh(name).morphTargetDictionary!;
      expect(g.getAttribute('position').count, name).toBeGreaterThan(1000);
      expect(Object.keys(shapes), name).toContain(name === 'body_brow' ? 'browUp' : 'blink');
    }
    for (const name of ['hair_main', 'beard_main', 'body_head', 'body_skin']) {
      const g = mesh(name).geometry, shade = g.getAttribute('shade');
      expect(shade.count, name).toBe(g.getAttribute('position').count);
      expect((g.getAttribute('color').array as Uint8Array).some((v) => v > 0), name).toBe(true);
    }
    // (every hair of a beard has a colour: none is left at nothing)
    const c = mesh('beard_main').geometry.getAttribute('color').array as Uint8Array;
    expect(c.filter((v) => v === 0).length).toBeLessThan(c.length / 100);
    f.setStyle('inked');
    for (const name of ['body_brow', 'body_lash']) expect(mesh(name), name).toBeFalsy();
    expect(mesh('hair_main').geometry.getAttribute('flow')).toBeFalsy();
    expect(mesh('body_head').geometry.getAttribute('shade')).toBeFalsy();
    f.dispose();
  }, 60000);

  it.each(['short', 'spiky', 'afro', 'chignon', 'bob', 'long', 'locs', 'cornrows', 'puffs', 'tousled'])('combs the locks of every kind of style into hair that keeps to the shape of the style: %s', (hair) => {
    const box = (style: string) => {
      const f = new Flexoid({ ...LOOK, parts: { hair, beard: hair === 'long' ? 'long' : 'none', top: 'tee', bottom: 'jeans' }, style } as never, { faceResolution: 32 }), g = (f.object.getObjectByName('hair_main') as SkinnedMesh).geometry;
      const p = g.getAttribute('position').array as Float32Array;
      expect(p.every(Number.isFinite), hair).toBe(true);
      g.computeBoundingBox();
      const out = { min: g.boundingBox!.min.toArray(), max: g.boundingBox!.max.toArray(), tris: g.index!.count / 3 };
      f.dispose();
      return out;
    };
    const ink = box('inked'), real = box('realistic');
    expect(real.tris, hair).toBeGreaterThan(2 * ink.tris);
    expect(real.tris, hair).toBeLessThan(130000);
    // (a person's head is smaller than a comic's: 5 cm for that and for the hairs that have come away)
    for (let k = 0; k < 3; k++) {
      expect(Math.abs(real.min[k] - ink.min[k]), `${hair} ${k}`).toBeLessThan(0.05);
      expect(Math.abs(real.max[k] - ink.max[k]), `${hair} ${k}`).toBeLessThan(0.05);
    }
  });

  it('paints a storybook and a cartoon in ways of their own, and comes back from either to the very same inked build', async () => {
    const f = new Flexoid(LOOK, small), at = () => [...mats(f)].map(([k, m]) => [k, m.color.getHexString(), m.map?.name, m.roughness, m.customProgramCacheKey()]);
    const was = at(), pos = () => Array.from((f.object.getObjectByName('body_head') as SkinnedMesh).geometry.getAttribute('position').array.slice(0, 3000)), head = pos();
    const height = () => f.rig.dims.hh;
    const heads = new Map<string, number>();
    for (const style of ['semirealistic', 'cartoon'] as const) {
      f.setStyle(style);
      sound(f);
      heads.set(style, height());
      const top = mats(f).get('top_main')!;
      expect(top.customProgramCacheKey(), style).toMatch(/cel/);
      // flat colour has no tile on it; paint has its strokes
      expect(!!top.map, style).toBe(style !== 'cartoon');
      expect(mats(f).get('body_brow'), style).toBeUndefined();
      f.expression.face = 'grin';
      f.update(0.1);
    }
    expect(heads.get('cartoon')).toBeGreaterThan(heads.get('semirealistic')!);
    // it goes into a file, and into a game build, as any other does
    const glb = (await exportGLB(f, { animations: 'none' })) as ArrayBuffer;
    expect(glb.byteLength).toBeGreaterThan(100000);
    const g = Flexoid.fromGameData(unpackGame(packGame(Flexoid.gameData({ ...LOOK, style: 'cartoon' }, { lod: 2 }))));
    sound(g);
    expect(g.getStyle().surface).toBe(1);
    expect(mats(g).get('game_opaque')!.customProgramCacheKey()).toMatch(/cel flat/);
    g.dispose();
    f.setStyle('inked');
    expect(at()).toEqual(was);
    expect(pos()).toEqual(head);
    f.dispose();
  }, 60000);

  it('dresses the pen for a style and gives back the one the scene had', () => {
    const pens: unknown[] = [], ink = { enabled: true, dress: (o: unknown) => void pens.push(o) };
    for (const style of ['semirealistic', 'cartoon', 'inked', 'realistic'] as const) styleScene(style, { ink });
    expect(pens[0]).toMatchObject({ thickness: expect.any(Number) });
    expect(pens[1]).not.toEqual(pens[0]);
    expect(pens.slice(2)).toEqual([null, null]);
  });

  it('says how its scene is lit', () => {
    const ink = { enabled: true };
    expect(styleScene('inked')).toMatchObject({ key: 1.15, sky: 1.05, ink: true });
    expect(styleScene('realistic', { ink }).key).toBeGreaterThan(2);
    expect(ink.enabled).toBe(false);
  });
});
