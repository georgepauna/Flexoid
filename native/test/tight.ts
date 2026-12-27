// (native/src/tight.cpp, over the TypeScript) A mesh of a game build as the Vulkan renderer draws it (docs/NATIVE.md, "What there is to draw"): 32 bytes a vertex where
// the arrays have 47, in two runs. The first is all that a shadow wants: where a vertex is and which bones it hangs on. The
// second is how it looks. What is made is the build's own arrays (`src/game`); here they are only written down smaller.
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import { cordBones } from '../../src/cord';
import { hyp } from '../../src/core/math';
import type { GameArrays } from '../../src/game/data';
import type { PropCord } from '../../src/props/base';

/** What the shapes of a face do to its vertices, or those that bend a prop. */
export interface Shapes {
  /** Which shapes these are: their numbers in the list `faceShapes` gives, which is also the order of `Pose.face`; of a prop, their places in `Placed.shapes`. */
  of: number[];
  /** Three numbers a vertex and one that is nothing, one shape after another: times `step` they are metres. */
  at: Int16Array;
  step: number;
  /** The same for the normals and for the colours of the skin, for the shapes in `turns` and `tints`: at levels 0 and 1 alone. */
  turns: number[];
  turn: Int16Array;
  turnStep: number;
  tints: number[];
  tint: Int16Array;
  tintStep: number;
}
/** A mesh, which is one draw. */
export interface Piece {
  /** What it is: the figure itself, its face where that moves, what of it is glass, or a thing that is kept on it. */
  kind: 'body' | 'face' | 'glass' | 'thing';
  vertices: number;
  /** A vertex is at `min + at * step` metres, in the figure's own space as it was made; a thing's in the thing's own. */
  min: [number, number, number];
  step: number;
  /** The other corner of the box round it. */
  max: [number, number, number];
  /** Eight numbers a vertex: where it is, one that is nothing, its four bones (a byte each) and how much it hangs on each (a byte each, of 255). */
  at: Uint16Array;
  /** Eight a vertex: its normal folded onto a square, its place in the atlas, its colour as light, and the number of its surface for the lines, or for glass how much of it is there (of 65,535). */
  look: Uint16Array;
  /** A place in the atlas is `atlasMin + uv * atlasStep`, where 1 is the whole of a side. */
  atlasMin: [number, number];
  atlasStep: [number, number];
  index: Uint32Array;
  /** The vertices of what a head has on, wherever it hangs down to: runs, the first and how many. */
  crown?: number[];
  /** For a face, and for a prop that is bent. */
  shapes?: Shapes;
}

const whole = (x: number): number => Math.max(0, Math.min(65535, Math.round(x)));
const FOLD = 65535;

/** Offsets by name as whole numbers of 16 bits: those that do anything, how large a step is, and which they are. */
function offsets(by: Record<string, Float32Array>, names: readonly string[], vertices: number): { of: number[]; at: Int16Array; step: number } {
  const of: number[] = [], from: Float32Array[] = [];
  let most = 0;
  for (let i = 0; i < names.length; i++) {
    const d: Float32Array | undefined = by[names[i]];
    if (!d) continue;
    let far = 0;
    for (let k = 0; k < d.length; k++) far = Math.max(far, Math.abs(d[k]));
    if (far === 0) continue;
    of.push(i), from.push(d), (most = Math.max(most, far));
  }
  const at = new Int16Array(of.length * vertices * 4), step = (most || 1) / 32767;
  for (let s = 0; s < from.length; s++) {
    const d = from[s];
    for (let v = 0, o = s * vertices * 4; v < vertices; v++, o += 4) for (let k = 0; k < 3; k++) at[o + k] = Math.round(d[v * 3 + k] / step);
  }
  return { of, at, step };
}

/** The shape a rope's mesh has when what is at its end has opened (`PropCord.opens`). */
export const OPEN = 'open';
/** A rope's mesh as it is baked, straight, with the bones it is bent by (`cordBones`): two a vertex, or the last alone for what is past its end. And its `OPEN` shape, where that is one of the same mesh. */
export function roped(a: GameArrays, def: PropCord, spread: boolean): GameArrays {
  const { position: p, normal } = a, n = p.length / 3, last = cordBones(def).length, L = def.length, skinIndex = new Uint8Array(n * 4), skinWeight = new Uint8Array(n * 4);
  for (let v = 0; v < n; v++) {
    const z = p[v * 3 + 2];
    if (z >= L && (def.tip || def.opens)) { (skinIndex[v * 4] = last), (skinWeight[v * 4] = 255); continue; }
    const u = Math.min(Math.max(z / L, 0), 1) * (last - 1), i = Math.min(Math.floor(u), last - 2), k = Math.round((u - i) * 255);
    (skinIndex[v * 4] = i), (skinIndex[v * 4 + 1] = i + 1), (skinWeight[v * 4] = 255 - k), (skinWeight[v * 4 + 1] = k);
  }
  const out: GameArrays = { ...a, skinIndex, skinWeight };
  if (!def.opens?.to || spread) return out;
  const g = new BufferGeometry(), to = new Vector3(), from = new Vector3(), far = new Float32Array(p.length), turn = new Float32Array(p.length);
  g.setAttribute('position', new BufferAttribute(Float32Array.from(p), 3)), g.setIndex(new BufferAttribute(a.index, 1));
  const at = g.getAttribute('position');
  for (let v = 0; v < n; v++) if (p[v * 3 + 2] >= L) def.opens.to(from.set(p[v * 3], p[v * 3 + 1], p[v * 3 + 2] - L), to.copy(from)), at.setXYZ(v, to.x, to.y, to.z + L);
  g.computeVertexNormals();
  const N = g.getAttribute('normal');
  for (let v = 0; v < n; v++) if (p[v * 3 + 2] >= L) for (let d = 0; d < 3; d++) (far[v * 3 + d] = at.getComponent(v, d) - p[v * 3 + d]), (turn[v * 3 + d] = N.getComponent(v, d) - normal[v * 3 + d]);
  return { ...out, shapes: { [OPEN]: far }, turns: { [OPEN]: turn }, tints: null };
}

/** The arrays again, from a mesh of a level: for what is laid on it (`src/patch.ts`). Of flat triangles the number of the surface says which are skin (1). */
export function loosen(p: Piece, names: readonly string[]): GameArrays {
  const n = p.at.length / 8, position = new Float32Array(n * 3), normal = new Float32Array(n * 3), color = new Uint16Array(n * 3), uv = new Float32Array(n * 2), inkId = new Uint8Array(n), skinIndex = new Uint8Array(n * 4), skinWeight = new Uint8Array(n * 4);
  for (let v = 0, o = 0; v < n; v++, o += 8) {
    for (let k = 0; k < 3; k++) (position[v * 3 + k] = p.min[k] + p.at[o + k] * p.step), (color[v * 3 + k] = p.look[o + 4 + k]);
    for (let k = 0; k < 2; k++) {
      (skinIndex[v * 4 + k * 2] = p.at[o + 4 + k] & 255), (skinIndex[v * 4 + k * 2 + 1] = p.at[o + 4 + k] >> 8);
      (skinWeight[v * 4 + k * 2] = p.at[o + 6 + k] & 255), (skinWeight[v * 4 + k * 2 + 1] = p.at[o + 6 + k] >> 8);
      uv[v * 2 + k] = p.atlasMin[k] + p.look[o + 2 + k] * p.atlasStep[k];
    }
    let x = (p.look[o] / FOLD) * 2 - 1, y = (p.look[o + 1] / FOLD) * 2 - 1;
    const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) { const g = (1 - Math.abs(y)) * (x >= 0 ? 1 : -1); (y = (1 - Math.abs(x)) * (y >= 0 ? 1 : -1)), (x = g); }
    const l = hyp(x, y, z) || 1;
    (normal[v * 3] = x / l), (normal[v * 3 + 1] = y / l), (normal[v * 3 + 2] = z / l);
    inkId[v] = p.look[o + 7];
  }
  const s = p.shapes, by = (of: number[], at: Int16Array, step: number) => Object.fromEntries(of.map((id, i) => {
    const d = new Float32Array(n * 3);
    for (let v = 0, o = i * n * 4; v < n; v++, o += 4) for (let k = 0; k < 3; k++) d[v * 3 + k] = at[o + k] * step;
    return [names[id], d];
  }));
  return { position, normal, color, uv, inkId, skinIndex, skinWeight, index: p.index, shapes: s ? by(s.of, s.at, s.step) : null, turns: s ? by(s.turns, s.turn, s.turnStep) : null, tints: s ? by(s.tints, s.tint, s.tintStep) : null };
}

/** The arrays of a mesh, packed. `names`: every shape it can have, in the order they are numbered by: those of a face, or of a prop. */
export function tight(a: GameArrays, kind: Piece['kind'], names: readonly string[]): Piece {
  const { position: p, normal: n, uv, color, inkId, skinIndex: si, skinWeight: sw } = a, vertices = p.length / 3, per = vertices ? color.length / vertices : 3;
  const min: Piece['min'] = [Infinity, Infinity, Infinity], max: Piece['max'] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) (min[k] = Math.min(min[k], p[i + k])), (max[k] = Math.max(max[k], p[i + k]));
  if (!vertices) for (let k = 0; k < 3; k++) min[k] = max[k] = 0;
  const step = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2], 1e-3) / 65535;
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  if (uv && vertices) for (let i = 0; i < uv.length; i += 2) (u0 = Math.min(u0, uv[i])), (u1 = Math.max(u1, uv[i])), (v0 = Math.min(v0, uv[i + 1])), (v1 = Math.max(v1, uv[i + 1]));
  else u0 = u1 = v0 = v1 = 0;
  const us = Math.max(u1 - u0, 1e-6) / 65535, vs = Math.max(v1 - v0, 1e-6) / 65535;
  const at = new Uint16Array(vertices * 8), look = new Uint16Array(vertices * 8);
  for (let v = 0, o = 0; v < vertices; v++, o += 8) {
    for (let k = 0; k < 3; k++) at[o + k] = whole((p[v * 3 + k] - min[k]) / step);
    if (si.length) for (let k = 0; k < 2; k++) (at[o + 4 + k] = si[v * 4 + k * 2] | (si[v * 4 + k * 2 + 1] << 8)), (at[o + 6 + k] = sw[v * 4 + k * 2] | (sw[v * 4 + k * 2 + 1] << 8));
    else at[o + 6] = 255;
    // (folded as `flexFold` of the shared shaders does it, over the plane z = 0)
    const x = n[v * 3], y = n[v * 3 + 1], z = n[v * 3 + 2], s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
    let e = x / s, f = y / s;
    if (z < 0) { const g = (1 - Math.abs(f)) * (e >= 0 ? 1 : -1); (f = (1 - Math.abs(e)) * (f >= 0 ? 1 : -1)), (e = g); }
    look[o] = whole((e * 0.5 + 0.5) * FOLD), look[o + 1] = whole((f * 0.5 + 0.5) * FOLD);
    if (uv) (look[o + 2] = whole((uv[v * 2] - u0) / us)), (look[o + 3] = whole((uv[v * 2 + 1] - v0) / vs));
    for (let k = 0; k < 3; k++) look[o + 4 + k] = color[v * per + k];
    look[o + 7] = per > 3 ? color[v * per + 3] : inkId ? inkId[v] : 0;
  }
  // (flat triangles have no surfaces to tell apart by lines: the number says which of them are skin)
  for (let k = 0; a.bare && k < a.bare.length; k += 2) for (let v = a.bare[k]; v < a.bare[k] + a.bare[k + 1]; v++) look[v * 8 + 7] = 1;
  const out: Piece = { kind, vertices, min, step, max, at, look, atlasMin: [u0, v0], atlasStep: [us, vs], index: Uint32Array.from(a.index) };
  if (a.shapes) {
    const d = offsets(a.shapes, names, vertices), t = offsets(a.turns ?? {}, names, vertices), c = offsets(a.tints ?? {}, names, vertices);
    out.shapes = { of: d.of, at: d.at, step: d.step, turns: t.of, turn: t.at, turnStep: t.step, tints: c.of, tint: c.at, tintStep: c.step };
  }
  return out;
}
