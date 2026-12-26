import '../src/node';
import { type Mesh, MeshStandardMaterial, Ray, type SkinnedMesh, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { exportGLB, Flexoid, type FlexoidConfig, type GameArrays, type GameData, type GameOptions, makeProp, packGame, PRESETS, PROP_IDS, propPackData, randomConfig, STYLES, unpackGame } from '../src';
import { chance, cut } from '../src/facet/cut';
import { facetLit, greyed, ungreyed } from '../src/facet/light';

const faceted = (c: string | FlexoidConfig): FlexoidConfig => ({ ...(typeof c === 'string' ? PRESETS[c] : c), style: 'faceted' });
const bake = (who: string | FlexoidConfig, how: GameOptions = {}): GameData => Flexoid.gameData(faceted(who), how, undefined, 'all');
const LOOK: FlexoidConfig = { parts: { hair: 'bun', top: 'crossrobe', bottom: 'briefs', boots: 'shoes' } };
const small = { faceResolution: 64 };
/** The three corners of each triangle, as places. */
const sides = (a: GameArrays): Vector3[][] => Array.from({ length: a.index.length / 3 }, (_, t) => [0, 1, 2].map((k) => new Vector3().fromArray(a.position, a.index[t * 3 + k] * 3)));
/** How long the edges of a triangle usually are, for one that a point of the surface is in; or what so much of the surface stays under. */
function usual(list: Vector3[][], of = 0.5): number {
  const all = list.map(([a, b, c]) => [(a.distanceTo(b) + b.distanceTo(c) + c.distanceTo(a)) / 3, new Triangle(a, b, c).getArea()]).sort((x, y) => x[0] - y[0]);
  let left = all.reduce((sum, x) => sum + x[1], 0) * of;
  return all.find((x) => (left -= x[1]) <= 0)![0];
}
/** What a build of this look has to be, whatever is worn. */
function sound(a: GameArrays, what: string): void {
  const said = new Set<number>(), n = new Vector3(), t = new Triangle(), l = new Vector3(), at = new Map<string, string>(), size = a.color!.length / (a.position.length / 3);
  expect(a.position.every(Number.isFinite), what).toBe(true);
  sides(a).forEach(([x, y, z], i) => {
    // a triangle says what it is at a corner that says nothing else: its own normal, and a colour
    const first = a.index[i * 3];
    expect(said.has(first), `${what}: corner ${first}`).toBe(false);
    said.add(first), t.set(x, y, z).getNormal(l), n.fromArray(a.normal, first * 3);
    if (t.getArea() > 1e-9) expect(l.dot(n), `${what}: triangle ${i}`).toBeGreaterThan(0.99);
    expect(a.color![first * size] + a.color![first * size + 1] + a.color![first * size + 2], what).toBeGreaterThan(0);
  });
  // corners in one place hang on the same bones, so no joint tears there
  if (a.skinIndex?.length) for (const v of new Set(a.index)) {
    const place = [0, 1, 2].map((q) => a.position[v * 3 + q]).join(), on = [0, 1, 2, 3].filter((k) => a.skinWeight[v * 4 + k]).map((k) => `${a.skinIndex[v * 4 + k]}:${a.skinWeight[v * 4 + k]}`).sort().join();
    if (!at.has(place)) at.set(place, on);
    else if (what.startsWith('one skin')) expect(on, what).toBe(at.get(place));
  }
}

describe('the faceted look', () => {
  it('cuts a round form down to triangles of the size asked for, none facing away from it, and holds what is to hold', () => {
    const N = 40, M = 80, pos: number[] = [], idx: number[] = [], r = 0.2;
    for (let i = 0; i <= N; i++) for (let j = 0; j < M; j++) { const a = (i / N) * Math.PI, b = (j / M) * 2 * Math.PI; pos.push(r * Math.sin(a) * Math.cos(b), r * Math.cos(a), r * Math.sin(a) * Math.sin(b)); }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + ((j + 1) % M); idx.push(a, b, a + M, b, b + M, a + M); }
    const nv = pos.length / 3, pin = new Uint8Array(nv), nor = pos.map((x) => x / r), was = [...idx];
    pin[20 * M + 7] = 1;
    const of = (size: number, steps: number[] = []) => cut({ pos, idx, nor, size: new Float32Array(nv).fill(size), give: new Float32Array(nv).fill(0.01), pin, region: new Uint8Array(idx.length / 3), seen: new Uint8Array(nv).fill(1), steps });
    const got = of(0.07), far = of(0.07, [1.6]), V = (v: number) => new Vector3().fromArray(pos, v * 3), list = (f: typeof got) => Array.from({ length: f.tri.length / 3 }, (_, t) => [V(f.tri[t * 3]), V(f.tri[t * 3 + 1]), V(f.tri[t * 3 + 2])]);
    expect(idx).toEqual(was);
    expect(usual(list(got))).toBeGreaterThan(0.06), expect(usual(list(got))).toBeLessThan(0.12);
    for (const [a, b, c] of list(got)) expect(new Triangle(a, b, c).getNormal(new Vector3()).dot(a.clone().add(b).add(c).normalize())).toBeGreaterThan(0.3);
    expect(got.tri).toContain(got.same[20 * M + 7]);
    // further off it is the same cut, carried on: fewer, and of the corners that were there
    expect(far.tri.length).toBeLessThan(0.65 * got.tri.length);
    expect(far.tri.every((v) => got.tri.includes(v))).toBe(true);
    expect(chance(0.1, 0.2, 0.3, 4)).toBe(chance(0.1, 0.2, 0.3, 4));
    greyed(...ungreyed(0.4, 0.2, 0.1)).forEach((x, q) => expect(x).toBeCloseTo([0.4, 0.2, 0.1][q], 9));
  });

  it('draws a person in triangles one sees: 6 to 10 cm on the clothes, 2 to 3 on the face, with no picture, no line and no gloss', () => {
    const f = new Flexoid(faceted(LOOK), small), mesh = (n: string) => f.object.getObjectByName(n) as SkinnedMesh;
    const of = (n: string) => { const g = mesh(n).geometry, p = g.getAttribute('position').array, i = g.index!.array; return Array.from({ length: i.length / 3 }, (_, t) => [0, 1, 2].map((k) => new Vector3().fromArray(p, i[t * 3 + k] * 3))); };
    expect(usual(of('top_main'))).toBeGreaterThan(0.055), expect(usual(of('top_main'))).toBeLessThan(0.08), expect(usual(of('top_main'), 0.9)).toBeLessThan(0.107);
    const head = of('body_head').filter(([a]) => a.z > 0.04);
    expect(usual(head)).toBeGreaterThan(0.012), expect(usual(head)).toBeLessThan(0.03);
    f.object.traverse((o) => {
      const m = (o as Mesh).isMesh ? ((o as Mesh).material as { map?: unknown; normalMap?: unknown; roughness?: number; flatShading?: boolean }) : null;
      if (m) expect([m.map ?? null, m.normalMap ?? null, m.roughness, m.flatShading], o.name).toEqual([null, null, 1, true]);
    });
    f.dispose();
  });

  it('holds back what lamps give, and not the sun: the place for it in three\'s own shader is there', () => {
    const s = { vertexShader: '', fragmentShader: '#include <lights_fragment_begin>', uniforms: {} }, at = (what: string) => s.fragmentShader.indexOf(what);
    (facetLit(new MeshStandardMaterial()).onBeforeCompile as (s: object) => void)(s);
    expect(at('float much')).toBeGreaterThan(Math.max(at('spotLights[ i ]'), at('pointLights[ i ]'), 0));
    for (const sun of ['sunLights[ i ]', 'directionalLights[ i ]']) if (at(sun) >= 0) expect(at('float much')).toBeLessThan(at(sun));
    expect(at('directionalLights[ i ]')).toBeGreaterThan(0);
  });

  it('opens its mouth: the lips, which touch when it is closed, are not sewn together', () => {
    const a = bake({ parts: {} }, { lod: 0, face: true }).face!, open = a.shapes!.mouthOpen, V = (v: number, k: number) => new Vector3(...([0, 1, 2].map((q) => a.position[v * 3 + q] + k * open[v * 3 + q]) as [number, number, number]));
    /** How far in one sees between two places that stand further out, going up the face from the chin to the nose. */
    const depth = (x: number, k: number): number => {
      const tris = Array.from({ length: a.index.length / 3 }, (_, t) => new Triangle(...([0, 1, 2].map((c) => V(a.index[t * 3 + c], k)) as [Vector3, Vector3, Vector3]))).filter((t) => Math.min(t.a.x, t.b.x, t.c.x) <= x && Math.max(t.a.x, t.b.x, t.c.x) >= x);
      const seen = Array.from({ length: 60 }, (_, i) => Math.max(...tris.map((t) => new Ray(new Vector3(x, 1.5 + i * 0.002, 1), new Vector3(0, 0, -1)).intersectTriangle(t.a, t.b, t.c, true, new Vector3())?.z ?? -1)));
      return Math.max(...seen.map((z, i) => (z < 0 ? 0 : Math.min(Math.max(...seen.slice(0, i), -1), Math.max(...seen.slice(i + 1), -1)) - z)));
    };
    for (const x of [-0.008, -0.004, 0.0007, 0.004, 0.008]) expect([depth(x, 1) > 0.02, depth(x, 0) < 0.012], `at ${x}: ${depth(x, 1)}, ${depth(x, 0)}`).toEqual([true, true]);
  });
  it('gives a game a build of about one corner to a triangle, each level a part of the one before', () => {
    const all = ([0, 1, 2, 3] as const).map((lod) => bake('Knight', { lod, face: lod < 2 })), n = all.map((d) => d.stats.triangles);
    for (const [lod, d] of all.entries()) {
      expect([d.faceted, d.side, d.opaque.inkId]).toEqual([true, 4, null]);
      for (const a of [d.opaque, d.face, d.glass]) if (a) sound(a, `Knight at ${lod}`);
      expect(d.opaque.position.length / 3).toBeLessThan(1.12 * (d.opaque.index.length / 3));
    }
    // (no more of them at a level than any other look has, but in the crowd, where fewer would leave this one without a helmet)
    [22000, 8000, 5000, 3500].forEach((most, lod) => expect(n[lod]).toBeLessThanOrEqual(most));
    for (let i = 1; i < 4; i++) expect(n[i] / n[i - 1]).toBeLessThan(0.85);
    const again = unpackGame(packGame(all[2]));
    expect(again.faceted).toBe(true);
    expect(again.opaque).toEqual(all[2].opaque);
    expect(packGame(bake('Knight', { lod: 2, face: false }))).toEqual(packGame(all[2]));
  });

  it('has everything that is worn in it, for people drawn by chance', () => {
    for (const seed of [3, 14, 159]) {
      const d = bake(randomConfig(seed), { lod: (seed % 4) as 0 | 1 | 2 | 3 });
      sound(d.opaque, `seed ${seed}`);
      if (d.glass) sound(d.glass, `seed ${seed}, glass`);
    }
  });

  it('gives the arms alone, things for the hands and a pack of them, and a mesh a file can hold', async () => {
    const arms = bake('Outlaw', { only: 'arms' });
    expect(arms.opaque.index.length).toBeGreaterThan(600);
    expect(arms.opaque.position.every(Number.isFinite)).toBe(true);
    const ids = PROP_IDS.filter((_, i) => i % 40 === 0), pack = propPackData(ids, { lod: 1 }, STYLES.faceted);
    expect(pack.game.faceted).toBe(true);
    for (const t of pack.game.things!) sound(t.arrays, t.id);
    let sees = 0;
    makeProp('sword', { surface: STYLES.faceted }).traverse((o) => { if ((o as Mesh).isMesh) sees += (o as Mesh).geometry.index!.count / 3; });
    expect(sees).toBeGreaterThan(20), expect(sees).toBeLessThan(400);
    const f = new Flexoid(faceted(LOOK), small), glb = new Uint8Array((await exportGLB(f, { animations: 'none' })) as ArrayBuffer), json = JSON.parse(new TextDecoder().decode(glb.slice(20, 20 + new DataView(glb.buffer).getUint32(12, true))));
    expect(json.images ?? []).toEqual([]);
    for (const m of json.meshes) for (const p of m.primitives) expect(json.accessors[p.attributes.POSITION].count, m.name).toBe(json.accessors[p.indices].count);
    f.dispose();
  }, 60_000);

  it('moves its face and takes a new colour, a new style and the old one back', async () => {
    const f = new Flexoid(faceted(LOOK), small), head = () => f.object.getObjectByName('body_head') as SkinnedMesh, tones = () => (head().geometry.getAttribute('color').array as Uint8Array).slice();
    f.expression.face = 'laugh', await f.ready;
    for (let i = 0; i < 60; i++) f.update(1 / 60);
    expect(head().morphTargetInfluences!.some((x) => x > 0.3)).toBe(true);
    const was = tones(), form = head().geometry.getAttribute('position').array.slice();
    f.setColor('skin', '#566f83');
    expect(head().geometry.getAttribute('position').array).toEqual(form);
    f.play('Walk', { fade: 0 }), f.update(0.4);
    const now = tones();
    f.update(0.4);
    expect(tones()).toEqual(now), expect(now.length).toBe(was.length);
    f.setStyle('inked');
    const inked = new Flexoid(LOOK, small), arrays = (x: Flexoid) => x.object.children.filter((o) => (o as SkinnedMesh).isSkinnedMesh).map((o) => [o.name, (o as SkinnedMesh).geometry.getAttribute('position').count, (o as SkinnedMesh).geometry.index!.count]).sort();
    expect(arrays(f)).toEqual(arrays(inked));
    f.dispose(), inked.dispose();
  });
});
