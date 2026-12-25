// (native/src/tight.cpp, over the TypeScript) A mesh of a game build as the Vulkan renderer draws it (docs/NATIVE.md, "What there is to draw"): 32 bytes a vertex where
// the arrays have 47, in two runs. The first is all that a shadow wants: where a vertex is and which bones it hangs on. The
// second is how it looks. What is made is the build's own arrays (`src/game`); here they are only written down smaller.
import type { GameArrays } from '../../src/game/data';

/** What the shapes of a face do to its vertices. */
export interface Shapes {
  /** Which shapes these are: their numbers in the list `faceShapes` gives, which is also the order of `Pose.face`. */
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
  /** For a face. */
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

/** The arrays of a mesh, packed. `names`: every shape a face can have, in the order they are numbered by. */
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
  const out: Piece = { kind, vertices, min, step, max, at, look, atlasMin: [u0, v0], atlasStep: [us, vs], index: Uint32Array.from(a.index) };
  if (a.shapes) {
    const d = offsets(a.shapes, names, vertices), t = offsets(a.turns ?? {}, names, vertices), c = offsets(a.tints ?? {}, names, vertices);
    out.shapes = { of: d.of, at: d.at, step: d.step, turns: t.of, turn: t.at, turnStep: t.step, tints: c.of, tint: c.at, tintStep: c.step };
  }
  return out;
}
