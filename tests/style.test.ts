import '../src/node';
import { describe, expect, it } from 'vitest';
import { DataTexture, MeshStandardMaterial, SkinnedMesh } from 'three';
import { exportGLB, Flexoid, FlexoidConfig, packGame, resolveStyle, STYLE_NAMES, STYLES, styledBody, styleScene, unpackGame, validateConfig } from '../src';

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
    expect(resolveStyle()).toEqual({ shape: 0.7, surface: 0.7, lines: 0.7 });
    expect(resolveStyle('realistic')).toEqual(resolveStyle(0));
    expect(resolveStyle({ surface: 0 })).toEqual({ shape: 0.7, surface: 0, lines: 0.7 });
    expect(resolveStyle('nonsense' as never)).toEqual(resolveStyle('inked'));
    expect(STYLE_NAMES.map((n) => STYLES[n])).toEqual([0, 0.35, 0.7]);
    const { config, changes } = validateConfig({ style: 1.4, parts: { bottom: 'jeans' } });
    expect(config.style).toBe(1);
    expect(changes.map((c) => c.path)).toEqual(['style']);
    expect(validateConfig({ style: 'realistic', parts: { bottom: 'jeans' } }).changes).toEqual([]);
    expect(validateConfig({ style: { surface: 0.2, gloss: 1 } }).config.style).toEqual({ surface: 0.2 });
  });

  it('leaves a body as it is in the house style, and gives it a person’s proportions towards 0', () => {
    const f = new Flexoid(LOOK, small), body = f.getBody();
    expect(styledBody(body, 0.7)).toBe(body);
    const real = styledBody(body, 0), half = styledBody(body, 0.35);
    for (const k of ['eyeSize', 'hands', 'feet', 'shoulders'] as const) expect(real[k], k).toBeLessThan(body[k]);
    expect(half.hands).toBeCloseTo((real.hands + body.hands) / 2, 6);
    // the sliders a game reads are the ones it set, whatever the style makes of them
    f.setStyle('realistic');
    expect(f.getBody()).toEqual(body);
    f.dispose();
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
    const { materials } = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, head)));
    for (const name of ['body_head', 'top_main']) {
      const m = materials.find((x: { name: string }) => x.name === name);
      expect(m.normalTexture, name).toBeTruthy();
      expect(m.pbrMetallicRoughness.metallicRoughnessTexture, name).toBeTruthy();
    }
    f.dispose();
  }, 60000);

  it('says how its scene is lit', () => {
    const ink = { enabled: true };
    expect(styleScene('inked')).toMatchObject({ key: 1.15, sky: 1.05, ink: true });
    expect(styleScene('realistic', { ink }).key).toBeGreaterThan(2);
    expect(ink.enabled).toBe(false);
  });
});
