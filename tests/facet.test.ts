import '../src/node';
import { BufferAttribute, BufferGeometry, type Mesh, MeshStandardMaterial, Ray, type SkinnedMesh, Triangle, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { exportGLB, Flexoid, type FlexoidConfig, type GameArrays, type GameData, type GameOptions, makeProp, packGame, PRESETS, PROP_IDS, propPackData, randomConfig, STYLES, unpackGame } from '../src';
import { chance } from '../src/core/math';
import { Cutter } from '../src/facet/cut';
import { facetLit, greyed, ungreyed } from '../src/facet/light';
import { CELL, EDGE, HIGH, netPicture, WIDE } from '../src/facet/net';
import { MUCH, PAINT_FRAGMENT, PAINT_VERTEX, shaped, told } from '../src/facet/paint';
import { split } from '../src/facet/split';
import { CLOSE, foldAt, folds, FULL } from '../src/parts/folds';

const faceted = (c: string | FlexoidConfig): FlexoidConfig => ({ ...(typeof c === 'string' ? PRESETS[c] : c), style: 'faceted' });
const bake = (who: string | FlexoidConfig, how: GameOptions = {}): GameData => Flexoid.gameData(faceted(who), how, undefined, 'all');
const LOOK: FlexoidConfig = { parts: { hair: 'bun', top: 'crossrobe', bottom: 'briefs', boots: 'shoes' } };
const small = { faceResolution: 64 };
/** The three corners of each triangle, as places. */
const sides = (a: GameArrays): Vector3[][] => Array.from({ length: a.index.length / 3 }, (_, t) => [0, 1, 2].map((k) => new Vector3().fromArray(a.position, a.index[t * 3 + k] * 3)));
/** The same of a mesh by its name. */
const faces = (o: { getObjectByName(n: string): unknown }, n: string): Vector3[][] => { const g = (o.getObjectByName(n) as Mesh).geometry, p = g.getAttribute('position').array, i = g.index!.array; return Array.from({ length: i.length / 3 }, (_, t) => [0, 1, 2].map((k) => new Vector3().fromArray(p, i[t * 3 + k] * 3))); };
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
    // a triangle says what it is at a corner that says nothing else: a normal between its own and the smooth form's, on cloth and leather turned a little by chance (`TILT`), and a colour
    const first = a.index[i * 3];
    expect(said.has(first), `${what}: corner ${first}`).toBe(false);
    said.add(first), t.set(x, y, z).getNormal(l), n.fromArray(a.normal, first * 3);
    if (t.getArea() > 1e-9) expect(l.dot(n), `${what}: triangle ${i}`).toBeGreaterThan(0.8);
    expect(n.length(), what).toBeCloseTo(1, 2);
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
    const cutter = () => new Cutter({ pos, idx, nor, region: new Uint8Array(idx.length / 3) }), one = cutter();
    const of = (size: number, steps: number[] = [], by = one) => by.to({ size: new Float32Array(nv).fill(size), give: new Float32Array(nv).fill(0.01), pin, seen: new Uint8Array(nv).fill(1), steps });
    const got = of(0.07), far = of(0.07, [1.6]), V = (v: number) => new Vector3().fromArray(pos, v * 3), list = (f: typeof got) => Array.from({ length: f.tri.length / 3 }, (_, t) => [V(f.tri[t * 3]), V(f.tri[t * 3 + 1]), V(f.tri[t * 3 + 2])]);
    expect(idx).toEqual(was);
    expect(usual(list(got))).toBeGreaterThan(0.06), expect(usual(list(got))).toBeLessThan(0.12);
    for (const [a, b, c] of list(got)) expect(new Triangle(a, b, c).getNormal(new Vector3()).dot(a.clone().add(b).add(c).normalize())).toBeGreaterThan(0.3);
    expect(got.tri).toContain(one.same[20 * M + 7]);
    // further off it is the same cut, carried on: fewer, and of the corners that were there
    expect(far.tri.length).toBeLessThan(0.65 * got.tri.length);
    expect(far.tri.every((v) => got.tri.includes(v))).toBe(true);
    // what goes on from what was cut before is what is cut from the whole, whatever was asked for in between
    of(0.05), of(0.07, [1.6, 1.3]);
    for (const steps of [[1.6], [], [1.6, 1.2], [1.3, 1.6]]) expect(of(0.07, steps).tri).toEqual(of(0.07, steps, cutter()).tri);
    expect(chance(0.1, 0.2, 0.3, 4)).toBe(chance(0.1, 0.2, 0.3, 4));
    greyed(...ungreyed(0.4, 0.2, 0.1)).forEach((x, q) => expect(x).toBeCloseTo([0.4, 0.2, 0.1][q], 9));
  });

  it('parts a mesh of long triangles until its edges are short, and every new corner has its bones and its shapes from the two ends', () => {
    const g = new BufferGeometry(), set = (name: string, of: number[], per: number, Kind: new (a: number[]) => Float32Array = Float32Array as never) => g.setAttribute(name, new BufferAttribute(new Kind(of), per));
    // a strip as a skirt has it: a hand broad, a metre long, hung on one bone above and on two others below; its sides lie on each other, as at a seam
    set('position', [0, 1, 0, 0.1, 1, 0, 0, 0, 0, 0.1, 0, 0], 3), set('normal', [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3), set('skinWeight', [1, 0, 0, 0, 1, 0, 0, 0, 0.5, 0.5, 0, 0, 0.5, 0.5, 0, 0], 4);
    set('skinIndex', [4, 0, 0, 0, 4, 0, 0, 0, 7, 9, 0, 0, 7, 9, 0, 0], 4, Uint16Array as never);
    g.morphAttributes.position = [Object.assign(new BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1]), 3), { name: 'blown' })];
    g.setIndex([0, 2, 1, 1, 2, 3]);
    const { geometry: to, from } = split(g, 0.04), p = to.getAttribute('position'), ix = to.index!.array, V = (v: number) => new Vector3().fromBufferAttribute(p as BufferAttribute, v), sw = to.getAttribute('skinWeight').array, si = to.getAttribute('skinIndex').array;
    let area = 0;
    for (let t = 0; t < ix.length; t += 3) {
      const [a, b, c] = [V(ix[t]), V(ix[t + 1]), V(ix[t + 2])];
      expect(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a))).toBeLessThan(0.0401);
      expect(new Triangle(a, b, c).getNormal(new Vector3()).z).toBeCloseTo(1, 4), (area += new Triangle(a, b, c).getArea());
    }
    expect(area).toBeCloseTo(0.1, 5), expect(p.count).toBe(4 + from.length), expect(from.every((v) => v < 4)).toBe(true);
    for (let v = 0; v < p.count; v++) {
      const on = [0, 1, 2, 3].map((k) => [si[v * 4 + k], sw[v * 4 + k]]).filter((x) => x[1]), of = (bone: number) => on.find((x) => x[0] === bone)?.[1] ?? 0;
      expect(of(4)).toBeCloseTo(p.getY(v), 5), expect(of(7)).toBeCloseTo((1 - p.getY(v)) / 2, 5);
      expect(to.morphAttributes.position![0].getZ(v)).toBeCloseTo(1 - p.getY(v), 5);
    }
    // what is short enough stays what it is
    expect(split(g, 2).geometry).toBe(g);
  });

  it('puts corners in the middle of their neighbours where that is flat, and none off a fold', () => {
    const N = 24, pos: number[] = [], idx: number[] = [], nor: number[] = [], fold = N / 2;
    // two flat sheets that meet at a right angle, of corners that lie anyhow
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const inner = i % fold && j % N ? 0.35 : 0, u = (i - fold + inner * (2 * chance(i, j, 1, 0) - 1)) * 0.02, w = (j + inner * (2 * chance(i, j, 2, 0) - 1)) * 0.02;
      pos.push(u > 0 ? u : 0, w, u > 0 ? 0 : u), nor.push(...(i > fold ? [0, 0, 1] : i < fold ? [-1, 0, 0] : [-Math.SQRT1_2, 0, Math.SQRT1_2]));
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const a = i * (N + 1) + j; idx.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
    const nv = pos.length / 3, of = (even: boolean) => new Cutter({ pos, idx, nor, region: new Uint8Array(idx.length / 3), even: even ? new Uint8Array(nv).fill(1) : null }).to({ size: new Float32Array(nv).fill(0.06), give: new Float32Array(nv).fill(0.004), pin: new Uint8Array(nv), seen: new Uint8Array(nv).fill(1) });
    const thin = (f: ReturnType<typeof of>) => { let all = 0, slim = 0; for (let t = 0; t < f.tri.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromArray(f.pos, f.tri[t + k] * 3)), l = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)].sort((x, y) => x - y), s = new Triangle(a, b, c).getArea(); all += s; if (l[2] > 2 * l[0]) slim += s; } return slim / all; };
    const as = of(false), even = of(true);
    expect(as.pos).toBe(pos), expect(even.pos).not.toBe(pos);
    expect(thin(even)).toBeLessThan(0.08), expect(thin(even)).toBeLessThan(thin(as));
    for (const v of even.tri) expect(Math.min(Math.abs(even.pos[v * 3]), Math.abs(even.pos[v * 3 + 2])), `corner ${v}`).toBeLessThan(0.0075);
  });

  it('says in one number how a triangle is painted: how much, how big, and which way its first side lies', () => {
    const p = [0, 0, 0, 0.05, 0, 0, 0.02, 0.05, 0], read = (x: number) => { const w = Math.round(Math.fround(x) * 65535); return [w >> 14, (w >> 9) & 31, w & 511]; };
    expect(told(p, 0, 1, 2, 0, 0, 1, 0)).toBe(0);
    for (const much of [1, 2, 3]) expect(read(told(p, 0, 1, 2, 0, 0, 1, much))[0]).toBe(much);
    const [, size, turn] = read(told(p, 0, 1, 2, 0, 0, 1, 3)), mean = [[0, 1], [1, 2], [2, 0]].reduce((s, [a, b]) => s + new Vector3().fromArray(p, a * 3).distanceTo(new Vector3().fromArray(p, b * 3)) / 3, 0);
    expect(0.004 * 1.17 ** (size + 0.5) / mean).toBeGreaterThan(0.91), expect(0.004 * 1.17 ** (size + 0.5) / mean).toBeLessThan(1.1);
    // (level towards +X is no turn; the next side goes round from it by as much as it lies)
    expect(turn).toBe(0), expect(read(told(p, 1, 2, 0, 0, 0, 1, 3))[2]).toBe(Math.round((Math.atan2(0.05, -0.03) / (2 * Math.PI)) * 512));
    // it goes with the triangle: twice as far off, or turned about, its number is one of the same size
    expect(read(told(p.map((x, i) => (i % 3 === 1 ? x + 1 : x)), 0, 1, 2, 0, 0, 1, 3))).toEqual([3, size, turn]);
    expect(told(p.map((x) => 100 * x), 0, 1, 2, 0, 0, 1, 3)).toBeLessThanOrEqual(1);
    const f = new Flexoid(faceted(LOOK), small), uv = (n: string) => { const a = (f.object.getObjectByName(n) as SkinnedMesh).geometry.getAttribute('uv').array; return [read(a[1])[0], new Set(Array.from({ length: a.length / 6 }, (_, t) => a[t * 6 + 1])).size / (a.length / 6)]; };
    expect(uv('body_eye')[0]).toBe(0), expect(uv('body_head')[0]).toBe(1), expect(uv('top_main')[0]).toBe(3), expect(uv('top_main')[1]).toBeGreaterThan(0.6);
    f.dispose();
  });

  it('says in a second number how a triangle of cloth is shaped, for a net of smaller ones to lie on it corner on corner', () => {
    const tri = [[0, 0, 0], [0.07, 0, 0], [0.02, 0.06, 0]], flat = tri.flat(), own = (much: number) => told(flat, 0, 1, 2, 0, 0, 1, much);
    const form = Math.round(shaped(flat, 0, 1, 2, 0, 0, 1, own(3)) * 65535), size = 0.004 * 1.17 ** (((Math.round(own(3) * 65535) >> 9) & 31) + 0.5);
    // (as the shader reads it)
    expect(((form >> 11) * 1.8 * size) / 31).toBeCloseTo(0.07, 2), expect((((form >> 5) & 63) * 2.8 / 63 - 1) * size).toBeCloseTo(0.02, 2), expect(((form & 31) * 1.55 * size) / 31).toBeCloseTo(0.06, 2);
    // none on skin and metal, none on what is as small as those of a net are, and none on one that stands on edge
    for (const much of [1, 2]) expect(shaped(flat, 0, 1, 2, 0, 0, 1, own(much))).toBe(0);
    const less = flat.map((x) => x * 0.4), thin = flat.map((x, i) => (i === 7 ? 0.004 : x));
    expect(shaped(less, 0, 1, 2, 0, 0, 1, told(less, 0, 1, 2, 0, 0, 1, 3))).toBe(0), expect(shaped(thin, 0, 1, 2, 0, 0, 1, told(thin, 0, 1, 2, 0, 0, 1, 3))).toBe(0);
    const f = new Flexoid(faceted(LOOK), small), netted = (n: string) => { const uv = (f.object.getObjectByName(n) as SkinnedMesh).geometry.getAttribute('uv').array; let on = 0; for (let v = 0; v < uv.length; v += 6) on += uv[v] > 0 ? 1 : 0; return on / (uv.length / 6); };
    expect(netted('top_main')).toBeGreaterThan(0.6), expect(netted('body_head')).toBe(0);
    f.dispose();
  });

  it('has one small picture for its paint: uneven nets, as light on the whole as none, and dabs', () => {
    const d = netPicture(), at = (x: number, y: number, k: number) => d[(y * WIDE + x) * 4 + k] / 127.5 - 1;
    expect(d.length).toBe(WIDE * HIGH * 4);
    for (let kind = 0; kind < 4; kind++) for (let which = 0; which < 4; which++) {
      let sum = 0, off = 0, n = 0, steps = 0;
      for (let j = EDGE; j < CELL - EDGE; j++) for (let i = EDGE; i + j < CELL; i++) {
        const v = at((which & 1) * CELL + i, (which >> 1) * CELL + j, kind);
        sum += v, off += v * v, n++, steps += Math.abs(at((which & 1) * CELL + i + 1, (which >> 1) * CELL + j, kind) - v) > 0.15 ? 1 : 0;
      }
      expect(Math.abs(sum / n), `net ${kind} ${which}`).toBeLessThan(0.08), expect(Math.sqrt(off / n), `net ${kind} ${which}`).toBeGreaterThan(0.15);
      expect(steps / n, `net ${kind} ${which}`).toBeGreaterThan(0.01), expect(steps / n, `net ${kind} ${which}`).toBeLessThan(0.2);
    }
  });

  it('is painted alike by three.js and by Vulkan: the same sums with the same numbers', () => {
    // (names as three.js has them, numbers as short as they are written, and what is worked out from numbers alone worked out)
    const plain = (s: string) => s.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '').replace(/\b\d+\.\d+\b/g, (x) => String(Number(x))).replace(/\s+/g, '').replace(/\b(?:in|out|v)(?=(?:On|Along|Across|Brush|Slope|Net|Laid)\b)/g, '').replaceAll('uNet', 'net').replace(/pow\(1\.17/g, 'pow(1.17');
    const glsl = plain(readFileSync('native/vulkan/glsl/paint.glsl', 'utf8')), corner = plain(PAINT_VERTEX), pixel = plain(PAINT_FRAGMENT), lines = (s: string, from: string) => s.slice(s.indexOf(from)).split(/[;{}]/);
    const same = (three: string[], but: RegExp) => { const has = new Set(glsl.split(/[;{},]|(?<=\))=|(?<=[a-zA-Z])=/)); return three.flatMap((l) => l.split(/[,]|(?<=\))=|(?<=[a-zA-Z])=/)).filter((l) => l && !but.test(l) && !has.has(l)); };
    // a pixel's half but for the light of its colour, which Vulkan takes at the corner; a corner's but for the constants of the picture, which are looked at below
    expect(same(lines(pixel, 'floatpaint('), /^floatpaint|^vec2q$|DARK|sqrt|0\.2126|0\.7152|0\.0722|^much\*?$|0\.42|0\.21/)).toEqual([]);
    for (const [name, value] of [['1.8/31', 1.8 / 31], ['2.8/63', 2.8 / 63], ['1.55/31', 1.55 / 31]] as const) expect(glsl, `${name}: ${value}`).toContain(name);
    for (const said of [`*${CELL - 2 * EDGE}`, `*${CELL}+${EDGE}`, 'size<0.049?0:size<0.064?1:size<0.085?2:3', 'max(0.0017,size*0.025)', '*0.44', '*0.7)', 'r.z<0.4?1:r.z<0.62?-1:0', '(0.6+0.8*r.z)', `vec2(${WIDE},${HIGH})`, `${2 * CELL + CELL * 0.8}+${CELL * 0.4}*r.y`, `${CELL * 0.8}+${CELL * 0.4}*r.z`]) expect(glsl, said).toContain(said);
    for (const said of ['size<0.049?0:size<0.064?1:size<0.085?2:3', 'max(0.0017,size*0.025)', '*0.44', '*0.7)', 'r.z<0.4?1:r.z<0.62?-1:0', '(0.6+0.8*r.z)', `*${CELL - 2 * EDGE}`]) expect(corner, said).toContain(said);
    // (a `discard` in a shader's text loses the early depth test on some cards, reached or not: nothing here has holes, but for what is made only where a game's own surface text has them)
    const usual_ = (s: string) => s.replace(/#ifdef SURFACE_HOLES\n[^#]*#endif\n/g, '');
    for (const file of ['paint.glsl', 'facet.frag', 'facet.vert']) expect(plain(usual_(readFileSync(`native/vulkan/glsl/${file}`, 'utf8').replaceAll('\r\n', '\n'))), file).not.toMatch(/discard|demote|gl_FragDepth/);
    expect(MUCH).toEqual([0, 0.5, 0.75, 1]), expect(PAINT_VERTEX).toContain('painted(');
  });

  it('draws a person in triangles one sees: about 5 cm on the clothes, whether they hang or not, 2 to 3 on the face, with no picture of its own, no line and no gloss', () => {
    const f = new Flexoid(faceted(LOOK), small), mesh = (n: string) => f.object.getObjectByName(n) as SkinnedMesh;
    const of = (n: string) => { const g = mesh(n).geometry, p = g.getAttribute('position').array, i = g.index!.array; return Array.from({ length: i.length / 3 }, (_, t) => [0, 1, 2].map((k) => new Vector3().fromArray(p, i[t * 3 + k] * 3))); };
    expect(usual(of('top_main'))).toBeGreaterThan(0.045), expect(usual(of('top_main'))).toBeLessThan(0.065), expect(usual(of('top_main'), 0.9)).toBeLessThan(0.085);
    // (a sash is of many as well, though it is made two columns broad: longer ones where its ends hang)
    expect(usual(of('top_sash'))).toBeGreaterThan(0.028), expect(usual(of('top_sash'), 0.9)).toBeLessThan(0.065);
    const head = of('body_head').filter(([a]) => a.z > 0.04);
    expect(usual(head)).toBeGreaterThan(0.012), expect(usual(head)).toBeLessThan(0.03);
    f.object.traverse((o) => {
      const m = (o as Mesh).isMesh ? ((o as Mesh).material as { map?: unknown; normalMap?: unknown; roughness?: number; flatShading?: boolean }) : null;
      if (m) expect([m.map ?? null, m.normalMap ?? null, m.roughness, m.flatShading], o.name).toEqual([null, null, 1, true]);
    });
    f.dispose();
  });

  it('has its folds in the tones of even triangles: each begins somewhere, widens and ends, and none is as long as the cloth', () => {
    for (const n of [CLOSE, FULL]) {
      const f = folds(n), long: number[] = [], columns = Array.from({ length: n * 8 }, (_, i) => Array.from({ length: 41 }, (_, j) => foldAt(f, i / 8, j / 40)));
      for (const c of columns) { let run = 0, most = 0, way = 0; for (const x of c) (run = Math.abs(x) > 0.25 && Math.sign(x) === way ? run + 1 : Math.abs(x) > 0.25 ? 1 : 0), (way = Math.sign(x)), (most = Math.max(most, run)); long.push(most / 41); }
      // (a place on the cloth keeps to one side of a fold for a part of the way)
      expect(Math.max(...long)).toBeLessThan(0.9), expect(long.filter((x) => x > 0.7).length / long.length).toBeLessThan(0.15), expect(long.reduce((a, b) => a + b) / long.length).toBeLessThan(0.5);
      const some = (j: number) => columns.filter((c) => Math.abs(c[j]) > 0.25).length / columns.length;
      expect(some(0)).toBe(0), expect(some(20)).toBeGreaterThan(0.45), expect(some(20)).toBeGreaterThan(1.5 * some(6)), expect(foldAt(f, 0.3, 0.5)).toBeCloseTo(foldAt(f, n + 0.3, 0.5), 9);
    }
    const f = new Flexoid(faceted({ parts: { ...LOOK.parts, cape: 'classic' } }), small), n = new Vector3(), mid = new Vector3();
    // by its surface: how much longer its triangles are down than across, and how light the lighter and the darker third are
    const hung = (name: string, below: number) => {
      const g = (f.object.getObjectByName(name) as SkinnedMesh).geometry, c = g.getAttribute('color').array, tones: number[] = [];
      let down = 0, across = 0;
      faces(f.object, name).forEach(([a, b, d], t) => {
        if (Math.max(a.y, b.y, d.y) > below) return;
        const area = new Triangle(a, b, d).getArea(), ys = [a.y, b.y, d.y], q = [a, b, d].map((p) => p.clone().sub(new Triangle(a, b, d).getMidpoint(mid)).setY(0));
        down += area * (Math.max(...ys) - Math.min(...ys)), across += area * Math.max(q[0].distanceTo(q[1]), q[1].distanceTo(q[2]), q[2].distanceTo(q[0]));
        tones.push(c[g.index!.array[t * 3] * 3 + 1]);
      });
      tones.sort((x, y) => x - y);
      return { long: down / across, step: tones[Math.floor(tones.length * 0.85)] / tones[Math.floor(tones.length * 0.15)] };
    };
    for (const [name, below] of [['top_main', 0.75], ['cape_main', 1]] as const) {
      const { long, step } = hung(name, below);
      expect(long, name).toBeGreaterThan(0.7), expect(long, name).toBeLessThan(1.5), expect(step, name).toBeGreaterThan(1.7);
    }
    const main = faces(f.object, 'cape_main');
    let lined = 0;
    for (const [a, b, c] of faces(f.object, 'cape_lining')) {
      const o = new Triangle(a, b, c).getMidpoint(new Vector3());
      if (o.y > 1.2 || Math.abs(o.x) > 0.2) continue;
      lined++;
      expect(main.some(([p, q, r]) => new Ray(o, new Vector3(0, 0, -1)).intersectTriangle(p, q, r, false, n)), `the lining at ${o.toArray().map((x) => x.toFixed(2))}`).toBe(true);
    }
    expect(lined).toBeGreaterThan(100);
    f.dispose();
  });

  it('grinds a blade in a few long flat sides, bright, grey and dark, between two thin light ones', () => {
    for (const id of ['greatsword', 'sabre', 'sword'] as const) {
      const g = makeProp(id, { surface: STYLES.faceted }), all = faces(g, `${id}_blade`), m = (g.getObjectByName(`${id}_blade`) as Mesh).geometry, c = m.getAttribute('color').array;
      expect(all.length, id).toBeLessThan(180);
      // of one side, by how light they are: narrow light ones, and broader ones from bright to dark; and each longer than it is broad
      const seen = all.map((t, i) => ({ t, n: new Triangle(...(t as [Vector3, Vector3, Vector3])).getNormal(new Vector3()), light: c[m.index!.array[i * 3] * 3 + 1] })), up = new Set(seen.map((x) => Math.round(x.light / 12)));
      expect(up.size, id).toBeGreaterThan(5);
      const slim = seen.map((x) => { const y = x.t.map((p) => p.y), e = Math.max(...y) - Math.min(...y), area = new Triangle(...(x.t as [Vector3, Vector3, Vector3])).getArea(); return { e, w: (2 * area) / Math.max(e, 1e-6), area }; });
      const total = slim.reduce((s, x) => s + x.area, 0);
      expect(slim.filter((x) => x.e > 3 * x.w).reduce((s, x) => s + x.area, 0) / total, id).toBeGreaterThan(0.75);
      // (each is one tone: no paint on it, and none that glows)
      expect(Array.from(m.getAttribute('uv').array).every((x) => x === 0), id).toBe(true);
      // (a bright side leans to the ground's colour and a dark one to the sky's)
      const by = all.map((_, i) => m.index!.array[i * 3] * 3).sort((a, b) => c[a + 1] - c[b + 1]), warm = (k: number) => c[k] / c[k + 2];
      expect(warm(by[by.length - 1]) / warm(by[0]), id).toBeGreaterThan(1.25);
    }
    // (only what is long, thin and of metal: a quill is none, and today's looks have none)
    expect((makeProp('greatsword').getObjectByName('greatsword_blade') as Mesh).geometry.index!.count).toBeLessThan(100);
  });

  it('winds a sash of small triangles, dark where a turn goes in under the next, with an end that hangs from a knot', () => {
    const f = new Flexoid(faceted(LOOK), small), m = (f.object.getObjectByName('top_sash') as SkinnedMesh).geometry, all = faces(f.object, 'top_sash'), c = m.getAttribute('color').array, i = m.index!.array;
    expect(usual(all)).toBeLessThan(0.05);
    const light = all.map((_, t) => c[i[t * 3 + 2] * 3]).sort((a, b) => a - b), y = all.flat().map((p) => p.y);
    expect(light[Math.floor(0.95 * light.length)] / light[Math.floor(0.05 * light.length)]).toBeGreaterThan(2.2);
    // (from the waist to the knee, and on the left, where the knot is)
    expect(Math.max(...y) - Math.min(...y)).toBeGreaterThan(0.5);
    const low = all.flat().filter((p) => p.y < Math.min(...y) + 0.3);
    expect(low.reduce((s, p) => s + p.x, 0) / low.length).toBeGreaterThan(0.03);
    f.dispose();
  });

  it('lets long hair hang from the skull to the back without a hollow at the neck, and has no triangle of cloth that is black among light ones', () => {
    const f = new Flexoid(faceted({ frame: 'feminine', parts: { hair: 'long', top: 'robe', bottom: 'breeches' } }), small), hair = faces(f.object, 'hair_main'), high = Math.max(...hair.flat().map((p) => p.y)), hit = new Vector3();
    // (how far back it stands, from a hand's breadth under the crown down over the collar: never further in than higher up)
    for (const x of [-0.05, 0, 0.05]) {
      let far = 0;
      for (let y = high - 0.06; y > high - 0.36; y -= 0.025) {
        const ray = new Ray(new Vector3(x, y, -1), new Vector3(0, 0, 1)), back = Math.max(...hair.map(([a, b, c]) => (ray.intersectTriangle(a, b, c, false, hit) ? -hit.z : -9)));
        expect(back, `at ${x}, ${(high - y).toFixed(3)} under the crown`).toBeGreaterThan(far - 0.012);
        far = Math.max(far, back);
      }
    }
    const all = faces(f.object, 'top_main'), m = (f.object.getObjectByName('top_main') as SkinnedMesh).geometry, c = m.getAttribute('color').array, light = all.map((_, t) => c[m.index!.array[t * 3 + 2] * 3]), at = new Map<string, number[]>(), key = (p: Vector3) => p.toArray().map((x) => x.toFixed(5)).join();
    all.forEach((t, k) => t.forEach((p) => at.set(key(p), [...(at.get(key(p)) ?? []), k])));
    const beside = all.map((t, k) => { const near = [...new Set(t.flatMap((p) => at.get(key(p))!))].filter((x) => x !== k); return near.length > 4 ? (light[k] * near.length) / near.reduce((sum, x) => sum + light[x], 0) : 1; }).sort((x, y) => x - y);
    expect(beside[Math.floor(0.01 * beside.length)]).toBeGreaterThan(0.52);
    // (and it is not flat for that)
    expect(beside[Math.floor(0.95 * beside.length)] / beside[Math.floor(0.05 * beside.length)]).toBeGreaterThan(1.9);
    f.dispose();
  });

  it('has plates over the whole of a finger, its tip as well, and the glove under them in no more than the joints', () => {
    for (const [id, under] of [['gauntlets', 'leather'], ['cyberhand', 'under']]) {
      const f = new Flexoid(faceted({ parts: { gloves: id } }), small), plates = faces(f.object, 'gloves_main'), glove = faces(f.object, `gloves_${under}`), tip = (l: Vector3[][]) => Math.max(...l.flat().map((p) => p.x));
      expect(tip(plates) - tip(glove), id).toBeGreaterThan(0.002);
      const fingers = (l: Vector3[][]) => l.reduce((sum, [a, b, c]) => sum + (Math.min(a.x, b.x, c.x) > tip(plates) - 0.055 ? new Triangle(a, b, c).getArea() : 0), 0);
      expect(fingers(glove) / fingers(plates), id).toBeLessThan(0.3);
      f.dispose();
    }
  });

  it('leaves out the lines drawn on a garment, whatever their colour, and not the eyes or the slits that are as black', () => {
    const has = (parts: FlexoidConfig['parts']) => { const f = new Flexoid(faceted({ parts }), small), on = ['top_ink', 'bottom_ink', 'mask_ink', 'hat_ink'].filter((n) => f.object.getObjectByName(n)); f.object.traverse((o) => { const c = (o as Mesh).isMesh && (o as Mesh).geometry.getAttribute('color'); if (c) for (let v = 0; v < c.count; v += 3) if (!(c.getX(v) + c.getY(v) + c.getZ(v) > 0)) throw new Error(`${o.name}: triangle ${v / 3} has no colour`); }); f.dispose(); return on; };
    // (its sleeves hang in folds and have their edges turned in: those have a tone as well)
    expect(has({ top: 'pleatedgown', mask: 'jackalmask' })).toEqual(['mask_ink']);
    expect(has({ top: 'shelltop', bottom: 'shellpants', hat: 'greathelm' })).toEqual(['hat_ink']);
  });

  it('leaves what is small as it is, and lets no shirt through the apron over it', () => {
    const area = (f: Flexoid, n: string) => { const g = (f.object.getObjectByName(n) as SkinnedMesh).geometry, p = g.getAttribute('position').array, i = g.index!.array; let s = 0; for (let t = 0; t < i.length; t += 3) s += new Triangle(...([0, 1, 2].map((k) => new Vector3().fromArray(p, i[t + k] * 3)) as [Vector3, Vector3, Vector3])).getArea(); return s; };
    // a dog sewn on a skirt, its lead, a buckle, the plaques of a belt: cut, they are nearly as big as they were made
    const wear: FlexoidConfig = { frame: 'feminine', parts: { top: 'blouse', bottom: 'circleskirt', belt: 'plaquebelt' } }, f = new Flexoid(faceted(wear), small), made = new Flexoid({ ...wear, style: { shape: 2, surface: 1, lines: 1, motion: 0 } }, small);
    for (const n of ['bottom_dog', 'bottom_lead', 'bottom_buckle', 'belt_stone']) expect(area(f, n) / area(made, n), n).toBeGreaterThan(0.75);
    f.dispose(), made.dispose();
    // the strip a shirt is buttoned by comes a hair through the bib as they are made: in front of the bib nothing of it is left
    const g = new Flexoid(faceted({ frame: 'feminine', build: 'heavy', body: { waist: 1.25, hips: 1.15, belly: 0.06, chest: 1.1 }, parts: { top: 'shirt', bottom: 'briefs', harness: 'smithapron' } }), small), at = (n: string) => { const m = (g.object.getObjectByName(n) as SkinnedMesh).geometry, p = m.getAttribute('position').array, i = m.index!.array; return Array.from({ length: i.length / 3 }, (_, t) => new Triangle(...([0, 1, 2].map((k) => new Vector3().fromArray(p, i[t * 3 + k] * 3)) as [Vector3, Vector3, Vector3]))); };
    // (its outer face: a strip that ends inside the turned hem has the lining behind it, and is not seen)
    const ahead = (t: Triangle) => t.getNormal(new Vector3()).z, bib = at('harness_main').filter((t) => ahead(t) > 0), mid = (t: Triangle) => t.getMidpoint(new Vector3());
    for (const t of at('top_trim')) { const o = mid(t); if (o.z > 0.05 && ahead(t) > 0.5) expect(bib.some((b) => new Ray(new Vector3(o.x, o.y, o.z - 0.03), new Vector3(0, 0, 1)).intersectTriangle(b.a, b.b, b.c, false, new Vector3())?.z! < o.z), `the strip at ${o.y.toFixed(2)}`).toBe(false); }
    g.dispose();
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
  // (a knight takes seconds to build: each is built once for the three tests below. The runner may give the third a program
  // of its own, where it has to build all four itself: hence its longer time)
  const knights: GameData[] = [], knight = (lod: 0 | 1 | 2 | 3): GameData => (knights[lod] ??= bake('Knight', { lod, face: lod < 2 }));
  for (const lods of [[0, 1], [2, 3]] as const) it(`gives a game a build of about one corner to a triangle, at levels ${lods.join(' and ')}`, () => {
    for (const lod of lods) {
      const d = knight(lod);
      expect([d.faceted, d.side, d.opaque.inkId]).toEqual([true, 4, null]);
      for (const a of [d.opaque, d.face, d.glass]) if (a) sound(a, `Knight at ${lod}`);
      expect(d.opaque.position.length / 3).toBeLessThan(1.12 * (d.opaque.index.length / 3));
    }
  });
  it('gives a game each level as a part of the one before, the same each time and whole when it is unpacked', () => {
    const n = ([0, 1, 2, 3] as const).map((lod) => knight(lod).stats.triangles), far = knight(2);
    // (no more of them at a level than any other look has, but in the crowd, where fewer would leave this one without a helmet)
    [25000, 8000, 5000, 3500].forEach((most, lod) => expect(n[lod]).toBeLessThanOrEqual(most));
    for (let i = 1; i < 4; i++) expect(n[i] / n[i - 1]).toBeLessThan(0.85);
    const again = unpackGame(packGame(far));
    expect(again.faceted).toBe(true);
    expect(again.opaque).toEqual(far.opaque);
    expect(packGame(bake('Knight', { lod: 2, face: false }))).toEqual(packGame(far));
  }, 240_000);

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
    expect(sees).toBeGreaterThan(20), expect(sees).toBeLessThan(800);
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
