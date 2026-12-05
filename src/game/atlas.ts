/**
 * The atlas of a sharp game build: every inked tile at the size the full build
 * shows it, the painted face at its own, and beside the picture two small
 * textures that say what each spot is made of.
 *
 * A tile repeats over a surface; in an atlas it cannot. So each tile gets a
 * block a little larger than one repeat, drawn on past its edge, and every
 * triangle is moved into the block by whole repeats: the block has to be as
 * much larger than the tile as the longest triangle is. Surfaces with no tile
 * share a plain white patch per kind of material.
 */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Look {
  rough: number;
  metal: number;
}
export interface AtlasInput {
  /** `extU`, `extV`: the longest triangle on the tile, in repeats. */
  tiles: ({ key: string; data: Uint8Array; size: number; extU: number; extV: number } & Look)[];
  /** Painted textures that are used once, whole: the face, the eye. */
  squares: ({ key: string; data: Uint8Array; size: number; side: number } & Look)[];
  plains: ({ key: string; glow: [number, number, number] | null } & Look)[];
}
export interface SharpAtlas {
  px: Uint8Array;
  /** Roughness in green and metalness in blue, as glTF reads them; `side` pixels square. */
  made: Uint8Array;
  /** What glows, in its colour, or null when nothing does. */
  glow: Uint8Array | null;
  side: number;
  /** Pixels one repeat of a tile takes. */
  r: number;
  tile: Map<string, Rect>;
  square: Map<string, Rect>;
  plain: Map<string, Rect>;
}

/** The companion textures are an eighth of the atlas, so everything is laid out on a grid of 8 pixels. */
const STEP = 8;
const PLAIN = 16;
const up = (n: number) => Math.ceil(n / STEP) * STEP;

export function sharpAtlas(input: AtlasInput, A: number): SharpAtlas {
  const G = STEP;
  // every rectangle with its gutter, tallest first, laid in shelves; tiles shrink until all of it fits
  const pack = (r: number): Map<string, Rect> | null => {
    const want: { key: string; w: number; h: number }[] = [];
    for (const t of input.tiles) want.push({ key: 't:' + t.key, w: up((1 + t.extU) * r), h: up((1 + t.extV) * r) });
    for (const s of input.squares) want.push({ key: 's:' + s.key, w: up(s.side), h: up(s.side) });
    for (const p of input.plains) want.push({ key: 'p:' + p.key, w: PLAIN, h: PLAIN });
    want.sort((a, b) => b.h - a.h || b.w - a.w || (a.key < b.key ? -1 : 1));
    const out = new Map<string, Rect>();
    // each goes on the first shelf with room for it; a new shelf is as tall as the one that opens it
    const shelves: { y: number; h: number; x: number }[] = [];
    let y = 0;
    for (const q of want) {
      const w = q.w + 2 * G, h = q.h + 2 * G;
      if (w > A) return null;
      let on = shelves.find((f) => f.h >= h && f.x + w <= A);
      if (!on) {
        if (y + h > A) return null;
        shelves.push((on = { y, h, x: 0 }));
        y += h;
      }
      out.set(q.key, { x: on.x + G, y: on.y + G, w: q.w, h: q.h });
      on.x += w;
    }
    return out;
  };
  const native = input.tiles.reduce((m, t) => Math.max(m, t.size), 64);
  let r = native, placed = pack(r);
  while (!placed && r > 16) placed = pack((r = Math.round(r * 0.94)));
  if (!placed) throw new Error(`An atlas of ${A} px is too small for this character`);

  const px = new Uint8Array(A * A * 4);
  // unused ground in a mid tone, so coarse mips do not pull the blocks towards white or black
  for (let i = 0; i < px.length; i += 4) {
    px[i] = px[i + 1] = px[i + 2] = 200;
    px[i + 3] = 255;
  }
  const side = A / STEP;
  const made = new Uint8Array(side * side * 4).fill(255);
  const anyGlow = input.plains.some((p) => p.glow);
  const glow = anyGlow ? new Uint8Array(side * side * 4) : null;
  if (glow) for (let i = 3; i < glow.length; i += 4) glow[i] = 255;
  const mark = (q: Rect, look: Look, lit: [number, number, number] | null) => {
    for (let j = (q.y - G) / STEP; j < (q.y + q.h + G) / STEP; j++)
      for (let i = (q.x - G) / STEP; i < (q.x + q.w + G) / STEP; i++) {
        const o = (j * side + i) * 4;
        made[o + 1] = Math.round(look.rough * 255);
        made[o + 2] = Math.round(look.metal * 255);
        if (glow && lit) for (let c = 0; c < 3; c++) glow[o + c] = Math.round(Math.min(1, Math.max(0, lit[c])) * 255);
      }
  };

  const tile = new Map<string, Rect>(), square = new Map<string, Rect>(), plain = new Map<string, Rect>();
  for (const t of input.tiles) {
    const q = placed.get('t:' + t.key)!;
    tile.set(t.key, q);
    mark(q, t, null);
    // one repeat at the atlas's scale; pen lines are kept from washing out when the tile shrinks
    const m = r, f = t.size / m;
    let small = t.data;
    if (m !== t.size) {
      small = new Uint8Array(m * m * 4);
      for (let j = 0; j < m; j++)
        for (let i = 0; i < m; i++) {
          const x0 = Math.floor(i * f), x1 = Math.max(x0 + 1, Math.floor((i + 1) * f));
          const y0 = Math.floor(j * f), y1 = Math.max(y0 + 1, Math.floor((j + 1) * f));
          for (let c = 0; c < 3; c++) {
            let sum = 0, lowest = 255, n = 0;
            for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
              const v = t.data[((yy % t.size) * t.size + (xx % t.size)) * 4 + c];
              sum += v;
              if (v < lowest) lowest = v;
              n++;
            }
            small[(j * m + i) * 4 + c] = Math.round(0.8 * (sum / n) + 0.2 * lowest);
          }
        }
    }
    for (let j = -G; j < q.h + G; j++) {
      const sy = ((j % m) + m) % m;
      for (let i = -G; i < q.w + G; i++) {
        const o = ((q.y + j) * A + q.x + i) * 4, s = (sy * m + (((i % m) + m) % m)) * 4;
        px[o] = small[s];
        px[o + 1] = small[s + 1];
        px[o + 2] = small[s + 2];
      }
    }
  }
  for (const s of input.squares) {
    const q = placed.get('s:' + s.key)!;
    square.set(s.key, q);
    mark(q, s, null);
    // edges smeared into the gutter
    const f = s.size / s.side;
    for (let j = -G; j < q.h + G; j++)
      for (let i = -G; i < q.w + G; i++) {
        const cj = Math.min(s.side - 1, Math.max(0, j)), ci = Math.min(s.side - 1, Math.max(0, i));
        const x0 = Math.floor(ci * f), x1 = Math.max(x0 + 1, Math.floor((ci + 1) * f));
        const y0 = Math.floor(cj * f), y1 = Math.max(y0 + 1, Math.floor((cj + 1) * f));
        const o = ((q.y + j) * A + q.x + i) * 4;
        for (let c = 0; c < 3; c++) {
          let sum = 0, n = 0;
          for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
            sum += s.data[(yy * s.size + xx) * 4 + c];
            n++;
          }
          px[o + c] = Math.round(sum / n);
        }
      }
  }
  for (const p of input.plains) {
    const q = placed.get('p:' + p.key)!;
    plain.set(p.key, q);
    mark(q, p, p.glow);
    for (let j = -G; j < q.h + G; j++) for (let i = -G; i < q.w + G; i++) {
      const o = ((q.y + j) * A + q.x + i) * 4;
      px[o] = px[o + 1] = px[o + 2] = 255;
    }
  }
  return { px, made, glow, side, r, tile, square, plain };
}
