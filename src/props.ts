import { BufferGeometry, ExtrudeGeometry, Group, Matrix3, Matrix4, Mesh, MeshStandardMaterial, Path, Shape, Vector2, Vector3 } from 'three';
import { Skin } from './core/bones';
import { addGeometry, MeshBuilder, rigid, Sink, sweep } from './core/builder';
import { clamp, DEG, TAU } from './core/math';
import { ball, box, cyl, lathe, xf } from './core/prims';
import { Condition, CONDITIONS } from './config';
import { makeMaterial } from './materials';
import type { ChannelDef } from './parts/types';

/**
 * Things for the hands that nothing on the body keeps: the broom a floor is swept with, the pen a note is written
 * with. Each is made the way a held thing should be (`hold.ts`): its origin where the hand takes it, +Y along the
 * handle and out of the fist past the thumb, +Z the way it faces, +X its own left, in metres. A clip that was drawn
 * for one names it (`CLIP_INFO[name].hands[hand].prop`), and `Flexoid.propsFor(name)` makes the things of a clip for
 * the body that plays it.
 *
 * A prop has its own size, whoever holds it: the clips are drawn for a broom of this length and a pot of this
 * height. Only what the hand closes round (a stick, a cup) goes a little with the size of the hand (`hand`).
 */
export type PropId = 'broom' | 'spoon' | 'knife' | 'cloth' | 'pen' | 'board' | 'book' | 'sheet' | 'key' | 'keys' | 'wrench' | 'cup' | 'slate' | 'hammer' | 'spade' | 'prybar' | 'kettle' | 'shears';

/** What a prop is drawn with: a sink a colour channel, and how big the hand is that will hold it (1: an adult's). */
export interface PropDraw {
  m(channel: string): Sink;
  sk: Skin;
  hand: number;
  /** How worn: 0 pristine to 3 torn, as a part's `condition`. */
  worn: number;
}

export interface PropDef {
  id: PropId;
  label: string;
  /** What it is, in a line, for a catalogue. */
  about: string;
  channels: Record<string, ChannelDef>;
  /** 'handle': the fist closes round it. 'item': it lies in the fingers or on the palm as the clip has them. */
  grip: 'handle' | 'item';
  /** A small thing between thumb and forefinger (`Flexoid.hold` with `fingers: 'pinch'`). */
  pinch?: true;
  /** Wider than a fist closes on: the hand is left to the clip that holds it (`fingers: false`), which has the fingers round it. */
  wide?: true;
  build(d: PropDraw): void;
}

export interface PropOptions {
  /** The size of the hand it is for, against an adult's of 1.75 m (`Flexoid.prop` gives its own). */
  hand?: number;
  /** A colour a channel, over the prop's own. */
  colors?: Record<string, string>;
  condition?: Condition;
  /** The other way round, left for right: for the other hand, as a left-hander has it (a board with the hand under its other half). */
  mirror?: boolean;
}

/** How `Flexoid.hold` takes a prop: the fist closed on a handle, two fingers on a small thing, or the hand left to the clip. */
export const propFingers = (def: PropDef): boolean | 'pinch' => (def.pinch ? 'pinch' : def.grip === 'handle' && !def.wide);

/** How far under its grip point the palm of an open hand is (an adult's): what lies on a hand has its underside there. */
export const PALM = 0.018;

const DEFS = new Map<PropId, PropDef>();
const reg = (def: PropDef) => void DEFS.set(def.id, def);
export const getProp = (id: string): PropDef | undefined => DEFS.get(id as PropId);
export const listProps = (): PropDef[] => [...DEFS.values()];

/** A rod along +Y from y0 to y1. */
function rod(sink: Sink, sk: Skin, r: number, y0: number, y1: number, o: { x?: number; z?: number; r1?: number; segs?: number; flat?: number } = {}): void {
  cyl(sink, xf([o.x ?? 0, (y0 + y1) / 2, o.z ?? 0], [0, 0, 0], [1, 1, o.flat ?? 1]), o.r1 ?? r, r, y1 - y0, sk, o.segs ?? 8);
}

/** Along the prop's own axes: the outline's x and y as given, its thickness along z. */
const FLAT = new Matrix4();
/** Edge on: the outline's x along the prop's z, its y along y, its thickness along x (a blade). */
const EDGE = new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(0, 1, 0), new Vector3(1, 0, 0));

/** A flat piece cut from sheet: an outline (and holes in it), `d` thick, its middle at `z` on the axis it is thick along. */
function cut(sink: Sink, sk: Skin, pts: [number, number][], d: number, o: { z?: number; holes?: [number, number][][]; m?: Matrix4 } = {}): void {
  const shape = new Shape(pts.map(([x, y]) => new Vector2(x, y)));
  for (const h of o.holes ?? []) shape.holes.push(new Path(h.map(([x, y]) => new Vector2(x, y))));
  const m = (o.m ?? FLAT).clone().multiply(new Matrix4().makeTranslation(0, 0, (o.z ?? 0) - d / 2));
  addGeometry(sink, new ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, curveSegments: 1 }), m, sk);
}

const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (a0 + ((a1 - a0) * i) / n) * DEG;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as [number, number];
  });
const circle = (cx: number, cy: number, r: number, n = 10) => arc(cx, cy, r, 0, 360 - 360 / n, n - 1);
const ring = (y: number, r: number, n = 12) => Array.from({ length: n }, (_, i) => new Vector3(r * Math.cos((i / n) * TAU), y, r * Math.sin((i / n) * TAU)));

/** A key: held by its bow at the origin, the bit `len` out along +Y and turned to +X. */
function keyShape(sink: Sink, sk: Skin, len: number, m: Matrix4 = FLAT, z = 0): void {
  const w = 0.0028, bow = 0.011, a = Math.asin(w / bow) / DEG;
  const pts: [number, number][] = [
    ...arc(0, 0, bow, 90 + a, 450 - a, 10),
    [w, len - 0.014], [0.011, len - 0.014], [0.011, len - 0.009], [0.007, len - 0.009], [0.007, len - 0.005], [0.011, len - 0.005], [0.011, len], [-w, len],
  ];
  cut(sink, sk, pts, 0.0026, { z, m, holes: [circle(0, -0.001, 0.0055, 8)] });
}

reg({
  id: 'broom',
  label: 'Broom',
  about: 'A long-handled broom: `Sweep` holds it near the top of its stick, the bristles 1.17 m down from the fist.',
  channels: { handle: { label: 'Stick', color: '#b98b4e', kind: 'plastic' }, head: { label: 'Head', color: '#7a4f2c', kind: 'plastic' }, bristle: { label: 'Bristles', color: '#c9a45a', kind: 'straw' }, band: { label: 'Binding', color: '#4a3524', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.013 * hand;
    rod(m('handle'), sk, r, -1.055, 0.1);
    ball(m('handle'), xf([0, 0.1, 0], [0, 0, 0], [r, r * 0.8, r]), sk, { rows: 4, cols: 8 });
    box(m('head'), xf([0, -1.075, 0]), [0.3, 0.045, 0.055], sk);
    // bristles in bundles, splayed a little; a worn broom has lost the ends of some
    for (let i = 0; i < 6; i++) {
      const x = -0.125 + i * 0.05, short = worn >= 2 && i % 3 === 1 ? 0.03 : 0;
      cyl(m('bristle'), xf([x, -1.146 + short / 2, 0], [0, 0, (i - 2.5) * 0.03], [1, 1, 0.8]), 0.021, 0.028, 0.1 - short, sk, 6);
    }
    box(m('band'), xf([0, -1.108, 0]), [0.304, 0.012, 0.05], sk);
  },
});

reg({
  id: 'spoon',
  label: 'Wooden spoon',
  about: 'A long cooking spoon: `Stir` has its bowl 23 cm from the fist, down in the pot.',
  channels: { main: { label: 'Wood', color: '#b98b4e', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    rod(m('main'), sk, 0.0085 * hand, -0.07, 0.205, { r1: 0.0065, flat: 0.8 });
    ball(m('main'), xf([0, 0.232, 0.003], [0, 0, 0], [0.023, 0.031, 0.009]), sk, { rows: 6, cols: 10, warp: (q) => q.z > 0 && (q.z *= 0.35) });
  },
});

reg({
  id: 'knife',
  label: 'Kitchen knife',
  about: 'A cook\'s knife, its edge to +Z: `Slice` brings it down on the board.',
  channels: { handle: { label: 'Handle', color: '#2e2a26', kind: 'plastic' }, blade: { label: 'Blade', color: '#b9c0c6', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    rod(m('handle'), sk, 0.0105 * hand, -0.07, 0.05, { flat: 1.5, segs: 8 });
    for (const y of [-0.035, 0.015]) ball(m('blade'), xf([0, y, 0], [0, 0, 0], [0.0125 * hand, 0.004, 0.004]), sk, { rows: 3, cols: 6 });
    // the spine runs straight to the point, the edge curves up to it
    cut(m('blade'), sk, [[-0.008, 0.05], [0.032, 0.05], [0.032, 0.165], [0.027, 0.205], [0.014, 0.236], [-0.008, 0.25]], 0.003, { m: EDGE });
  },
});

reg({
  id: 'cloth',
  label: 'Cloth',
  about: 'A rag or a dishcloth, flat under the palm: `Wipe` takes it over the table.',
  channels: { main: { label: 'Cloth', color: '#d8cfb4' }, stripe: { label: 'Stripes', color: '#b2452f' } },
  grip: 'item',
  build({ m, sk, worn }) {
    // a soft square with a ripple in it, lying in the plane the palm presses on
    const lay = (ch: string, y: number, hy: number, t: number) =>
      ball(m(ch), xf([0.0125, y, 0.03], [0, 0, 0], [t, hy, 0.088]), sk, {
        rows: 6,
        cols: 12,
        warp(q) {
          q.y = Math.sign(q.y) * Math.pow(Math.abs(q.y), 0.55);
          q.z = Math.sign(q.z) * Math.pow(Math.abs(q.z), 0.55);
          q.x += 0.25 * Math.sin((q.y * hy + y) * 60) * Math.sin(q.z * 4);
          if (worn >= 2 && q.y > 0.6 && q.z > 0.6) (q.y -= 0.25), (q.z -= 0.2);
        },
      });
    lay('main', 0, 0.068, 0.009);
    for (const y of [-0.04, 0.04]) lay('stripe', y, 0.007, 0.0097);
  },
});

reg({
  id: 'pen',
  label: 'Pen',
  about: 'A pen or a pencil in the fingertips, point down: `Write` and `TakeNotes`.',
  channels: { main: { label: 'Barrel', color: '#27425e', kind: 'plastic' }, tip: { label: 'Point & clip', color: '#c9a94e', kind: 'metal' } },
  grip: 'item',
  pinch: true,
  build({ m, sk }) {
    rod(m('main'), sk, 0.0042, -0.024, 0.108, { segs: 6 });
    ball(m('main'), xf([0, 0.108, 0], [0, 0, 0], [0.0042, 0.003, 0.0042]), sk, { rows: 3, cols: 6 });
    rod(m('tip'), sk, 0.0008, -0.035, -0.024, { r1: 0.0042, segs: 6 });
    box(m('tip'), xf([0, 0.09, 0.0048]), [0.002, 0.034, 0.0016], sk);
  },
});

/** Lines of writing down a page: `n` of them from `top`, `gap` apart, on the face at `z`. */
function written(sink: Sink, sk: Skin, x: number, top: number, w: number, n: number, gap: number, z: number): void {
  for (let i = 0; i < n; i++) box(sink, xf([x - (i % 3 === 2 ? w * 0.15 : 0), top - i * gap, z]), [w * (i % 3 === 2 ? 0.7 : 1), 0.0035, 0.0006], sk);
}

reg({
  id: 'board',
  label: 'Clipboard',
  about: 'A clipboard, a pad or a slate lying on the open left hand: its back on the palm, its face to +Z and its top to +Y. `TakeNotes`.',
  channels: { main: { label: 'Board', color: '#7a5433', kind: 'plastic' }, paper: { label: 'Paper', color: '#ebe5d2' }, clip: { label: 'Clip', color: '#aeb6bd', kind: 'metal' }, lines: { label: 'Writing', color: '#3b3f4a', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, hand }) {
    // its back on the palm, the hand under its left half
    const z = -PALM * hand;
    box(m('main'), xf([0.05, 0.02, z + 0.003]), [0.22, 0.31, 0.006], sk);
    box(m('paper'), xf([0.05, 0.008, z + 0.0072]), [0.19, 0.262, 0.0024], sk);
    box(m('clip'), xf([0.05, 0.158, z + 0.0095]), [0.085, 0.024, 0.007], sk);
    cyl(m('clip'), xf([0.05, 0.168, z + 0.0135], [0, 0, 90 * DEG]), 0.0045, 0.0045, 0.06, sk, 6);
    written(m('lines'), sk, 0.045, 0.105, 0.15, 6, 0.036, z + 0.0086);
  },
});

reg({
  id: 'book',
  label: 'Book',
  about: 'A ledger or a logbook, open on the left hand: its spine on the palm, its pages to +Z and their tops to +Y. `Read`.',
  channels: { main: { label: 'Cover', color: '#6b2f2a', kind: 'leather' }, paper: { label: 'Pages', color: '#ebe5d2' }, lines: { label: 'Writing', color: '#3b3f4a', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, hand }) {
    // open: two halves leaning up from the spine, a block of pages on each; the hand is under the spine, a little below its middle
    const y = 0.03, z = -PALM * hand;
    for (const s of [-1, 1]) {
      const half = xf([s * 0.002, y, z], [0, s * -8 * DEG, 0]);
      box(m('main'), half.clone().multiply(xf([s * 0.071, 0, 0.0025])), [0.142, 0.212, 0.005], sk);
      box(m('paper'), half.clone().multiply(xf([s * 0.067, 0, 0.0105])), [0.132, 0.198, 0.011], sk);
      const page = half.clone().multiply(xf([s * 0.067, 0.07, 0.0164]));
      for (let i = 0; i < 6; i++) box(m('lines'), page.clone().multiply(xf([i === 5 ? -0.012 : 0, -i * 0.027, 0])), [i === 5 ? 0.08 : 0.104, 0.0035, 0.0006], sk);
    }
    box(m('main'), xf([0, y, z + 0.003]), [0.012, 0.212, 0.006], sk);
  },
});

reg({
  id: 'sheet',
  label: 'Sheet of paper',
  about: 'A loose sheet, a letter or a slip, lying along the fingers of the open hand with its writing away from the palm: handed over with `Give` and `Take`.',
  channels: { paper: { label: 'Paper', color: '#ebe5d2' }, lines: { label: 'Writing', color: '#3b3f4a', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, hand }) {
    // (as a phone out of a pocket lies: flat to the palm, its length along the fingers, over the tips of fingers that are a little curled)
    const lie = new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)).setPosition(0.003, 0, 0.03);
    box(m('paper'), lie, [0.15, 0.21, 0.0014], sk);
    // (written through: whichever hand it is passed to, the side that shows has its lines)
    for (let i = 0; i < 6; i++) box(m('lines'), lie.clone().multiply(xf([i === 5 ? -0.016 : 0, 0.075 - i * 0.028, 0])), [i === 5 ? 0.078 : 0.11, 0.0035, 0.002], sk);
  },
});

reg({
  id: 'key',
  label: 'Key',
  about: 'One key, held by its bow between thumb and forefinger, the bit out past the thumb.',
  channels: { main: { label: 'Metal', color: '#b08d57', kind: 'metal' } },
  grip: 'item',
  pinch: true,
  build({ m, sk }) {
    keyShape(m('main'), sk, 0.056);
  },
});

reg({
  id: 'keys',
  label: 'Ring of keys',
  about: 'A ring of keys held by the ring, the keys hanging from it.',
  channels: { main: { label: 'Keys', color: '#b08d57', kind: 'metal' }, ring: { label: 'Ring', color: '#8d949b', kind: 'metal' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    const R = 0.017;
    sweep(m('ring'), ring(0, R, 12).map((p) => new Vector3(p.x, p.z - R, 0)), 0.0013, sk, { closed: true, cols: 5 });
    // three keys of different lengths, fanned out under the ring (a ragged bunch has lost one)
    [[-24, 0.05, -0.003], [4, 0.058, 0], [27, 0.046, 0.003]].forEach(([a, len, z], i) => {
      if (worn >= 2 && i === 2) return;
      const at = new Matrix4().makeTranslation(0, -R, 0).multiply(new Matrix4().makeRotationZ((180 + a) * DEG)).multiply(new Matrix4().makeTranslation(0, R + 0.008, 0));
      keyShape(m('main'), sk, len, at, z);
    });
  },
});

reg({
  id: 'wrench',
  label: 'Wrench',
  about: 'A spanner, open jaw up and a ring at the other end: `Repair`, and a blow with `Attack`.',
  channels: { main: { label: 'Steel', color: '#9aa3ad', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const w = 0.0105 * hand, cy = 0.17, r = 0.027, jaw = 0.0095, a = Math.acos(jaw / r) / DEG;
    cut(m('main'), sk, [[-w, -0.062], [w, -0.062], [w * 0.9, cy - r * 0.8], [-w * 0.9, cy - r * 0.8]], 0.007);
    // the open jaw, set at a slant as a spanner's is
    const head = new Matrix4().makeTranslation(0, cy, 0).multiply(new Matrix4().makeRotationZ(-15 * DEG));
    cut(m('main'), sk, [...arc(0, 0, r, 180 - a, 360 + a, 12), [jaw, 0.004], [-jaw, 0.004]], 0.0105, { m: head });
    cut(m('main'), sk, circle(0, -0.078, 0.019, 12), 0.0105, { holes: [circle(0, -0.078, 0.0095, 8)] });
  },
});

reg({
  id: 'cup',
  label: 'Cup',
  about: 'A tin cup or a mug without an ear, held round, its mouth up: `Drink`.',
  channels: { main: { label: 'Cup', color: '#d9d4c4', kind: 'metal' }, rim: { label: 'Rim', color: '#2f4a6b', kind: 'metal' }, drink: { label: 'Drink', color: '#6b4a2b', kind: 'plastic' } },
  grip: 'handle',
  wide: true,
  build({ m, sk, hand, worn }) {
    const k = clamp(hand, 0.88, 1.1);
    const at = xf([0, 0, 0], [0, 0, 0], [k, 1, k]);
    lathe(m('main'), [[0, -0.045], [0.029, -0.045], [0.033, -0.038], [0.0355, 0.056], [0.033, 0.056], [0.031, -0.034], [0, -0.036]], at, sk, { cols: 12, warp: worn >= 3 ? (q, a) => void (q.x *= 1 - 0.12 * Math.max(0, Math.cos(a - 1)) * (q.y > 0 ? 1 : 0.3)) : undefined });
    sweep(m('rim'), ring(0.057, 0.0345 * k, 12), 0.0026, sk, { closed: true, cols: 5 });
    lathe(m('drink'), [[0.0318, 0.034], [0, 0.034]], at, sk, { cols: 12 });
  },
});

reg({
  id: 'slate',
  label: 'Slate',
  about: 'A writing slate in a wooden frame, chalked with a tally: it lies on the open left hand as the clipboard does, for `TakeNotes` where there is no paper.',
  channels: { main: { label: 'Frame', color: '#8a6a45', kind: 'plastic' }, face: { label: 'Slate', color: '#3a4046', kind: 'plastic' }, lines: { label: 'Chalk', color: '#e6e2d4', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    // where the clipboard is, and its face as far under the grip point as the board's paper: the pen of `TakeNotes` writes on either
    const z = -PALM * hand, f = z + 0.0084;
    box(m('face'), xf([0.05, 0.02, z + 0.0042]), [0.186, 0.256, 0.0084], sk);
    for (const s of [-1, 1]) {
      box(m('main'), xf([0.05 + s * 0.093, 0.02, z + 0.006]), [0.026, 0.282, 0.012], sk);
      box(m('main'), xf([0.05, 0.02 + s * 0.128, z + 0.006]), [0.16, 0.026, 0.012], sk);
    }
    // a tally in fives, a stroke across each four, and a line of writing under it (a worn slate has been wiped over half of it)
    const stroke = (x: number, y: number, len: number, turn = 0) => box(m('lines'), xf([x, y, f + 0.0003], [0, 0, turn]), [0.004, len, 0.0006], sk);
    for (let row = 0; row < 3; row++) {
      for (let g = 0; g < (row === 2 ? 1 : 2); g++) {
        if (worn >= 2 && row === 1 && g === 1) continue;
        const x = -0.012 + g * 0.068, y = 0.092 - row * 0.05;
        for (let i = 0; i < 4; i++) stroke(x + i * 0.011, y, 0.03);
        stroke(x + 0.0165, y, 0.052, -58 * DEG);
      }
    }
    written(m('lines'), sk, 0.05, -0.062, 0.13, 2, 0.022, f + 0.0003);
  },
});

reg({
  id: 'hammer',
  label: 'Hammer',
  about: 'A hammer, its face to +Z and a wedge behind it: `Hammer`, and a blow with `Attack`.',
  channels: { handle: { label: 'Handle', color: '#a57a45', kind: 'plastic' }, head: { label: 'Head', color: '#6f767d', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    rod(m('handle'), sk, 0.0125 * hand, -0.085, 0.222, { r1: 0.0105, flat: 1.3 });
    const y = 0.205;
    box(m('head'), xf([0, y, 0.004]), [0.032, 0.04, 0.05], sk);
    cyl(m('head'), xf([0, y, 0.042], [90 * DEG, 0, 0]), 0.0215, 0.019, 0.028, sk, 8);
    // the wedge of a cross peen, thinning to an edge that lies across the handle
    cut(m('head'), sk, [[-0.021, y - 0.02], [-0.021, y + 0.02], [-0.066, y + 0.006], [-0.066, y - 0.006]], 0.032, { m: EDGE });
  },
});

reg({
  id: 'spade',
  label: 'Spade',
  about: 'A spade of a metre, held by the crossbar at its top: the bar lies in the fist (along Y), the shaft goes out along the knuckles (+Z) to the blade, whose face, the side the earth lies on, is to -X. `Dig`.',
  channels: { handle: { label: 'Shaft', color: '#a57a45', kind: 'plastic' }, blade: { label: 'Blade', color: '#7d858c', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0135 * hand;
    // standing on its point as it is drawn here: up the shaft is -Z, the blade's width along Y
    const up = new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, -1), new Vector3(-1, 0, 0));
    rod(m('handle'), sk, r * 1.1, -0.07, 0.07);
    for (const y of [-0.07, 0.07]) ball(m('handle'), xf([0, y, 0], [0, 0, 0], [r * 1.25, r * 0.9, r * 1.25]), sk, { rows: 4, cols: 8 });
    cyl(m('handle'), up.clone().multiply(xf([0, -0.37, 0])), r * 1.15, r, 0.74, sk, 8);
    // the socket the shaft goes into, and a blade with a step at each shoulder for the foot
    cyl(m('blade'), up.clone().multiply(xf([0, -0.745, 0])), r * 1.3, r * 1.6, 0.1, sk, 8);
    const chip: [number, number][] = worn >= 2 ? [[0.03, -0.98], [0.012, -0.966]] : [];
    cut(m('blade'), sk, [[-0.095, -0.75], [0.095, -0.75], [0.1, -0.89], [0.062, -0.972], ...chip, [0, -1], [-0.062, -0.972], [-0.1, -0.89]], 0.006, { m: up, z: 0.004 });
    box(m('blade'), up.clone().multiply(xf([0, -0.85, 0.0085])), [0.016, 0.2, 0.005], sk);
  },
});

reg({
  id: 'prybar',
  label: 'Pry bar',
  about: 'An iron bar with a hooked claw at its far end, 72 cm out past the thumb and turned to -X (the back of a right hand laid on the bar), and a chisel end by the fist: `Lever` sets the claw under a thing and bears down on the bar; a blow with `Attack`.',
  channels: { main: { label: 'Iron', color: '#4f565e', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const r = 0.0105 * hand;
    rod(m('main'), sk, r, -0.085, 0.62, { segs: 6 });
    // the gooseneck: round the bend it flattens and widens to a claw
    const neck = [[0.62, 0], [0.655, 0.004], [0.688, 0.018], [0.712, 0.042], [0.722, 0.07], [0.724, 0.098]].map(([y, x]) => new Vector3(-x, y, 0));
    sweep(m('main'), neck, (f) => [r * (1 + 0.9 * f), r * (1 - 0.72 * f)], sk, { cols: 6, caps: true, up: new Vector3(0, 0, 1) });
    box(m('main'), xf([0.007, -0.118, 0], [0, 0, -12 * DEG]), [0.0075, 0.075, 0.027], sk);
  },
});

/** A thing made standing up (a lathe's axis, a height) in the frame a hung thing has: what was up is -Z, and it stands `drop` under the fist. */
const hung = (drop: number) => xf([0, 0, drop], [-90 * DEG, 0, 0]);

reg({
  id: 'kettle',
  label: 'Kettle',
  about: 'A kettle hung from the fist by the handle over its top: it hangs to +Z (down the forearm of an arm that hangs), its spout to +Y, the tip of the spout 16.5 cm ahead of the fist and 11 cm under it. `Pour`.',
  channels: { main: { label: 'Kettle', color: '#3f464d', kind: 'metal' }, handle: { label: 'Handle & knob', color: '#7a4a2a', kind: 'plastic' }, trim: { label: 'Rim & spout tip', color: '#b9863f', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    const DROP = 0.235, at = hung(DROP);
    const dent = worn >= 3 ? (q: Vector3, a: number) => void (q.x *= 1 - 0.14 * Math.max(0, Math.cos(a - 2.2)) * (q.y < 0.09 ? 1 : 0)) : undefined;
    lathe(m('main'), [[0, 0], [0.068, 0], [0.088, 0.012], [0.095, 0.046], [0.087, 0.086], [0.062, 0.112], [0.045, 0.118]], at, sk, { cols: 14, warp: dent });
    lathe(m('main'), [[0.047, 0.118], [0.044, 0.127], [0.014, 0.138], [0, 0.138]], at, sk, { cols: 14 });
    lathe(m('trim'), [[0.044, 0.116], [0.049, 0.116], [0.049, 0.122], [0.044, 0.122]], at, sk, { cols: 14 });
    ball(m('handle'), xf([0, 0, DROP - 0.148], [0, 0, 0], [0.013, 0.013, 0.012]), sk, { rows: 5, cols: 8 });
    // the handle: up from a lug at the front and one at the back, flat along the top where the fist has it
    const bail = Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * Math.PI, c = Math.cos(a), s = Math.sin(a);
      return new Vector3(0, 0.076 * Math.sign(c) * Math.pow(Math.abs(c), 0.7), DROP - 0.1 - 0.135 * Math.pow(s, 0.55));
    });
    sweep(m('handle'), bail, (f) => 0.0062 + 0.003 * Math.pow(Math.sin(f * Math.PI), 4), sk, { cols: 6 });
    for (const s of [-1, 1]) box(m('main'), xf([0, s * 0.074, DROP - 0.1]), [0.016, 0.012, 0.022], sk);
    // the spout, out of the body's front and up to the height of the lid
    const spout = [[0.082, 0.04], [0.112, 0.056], [0.136, 0.084], [0.153, 0.11], [0.165, 0.125]].map(([y, h]) => new Vector3(0, y, DROP - h));
    sweep(m('main'), spout.slice(0, 4), (f) => 0.02 - 0.009 * f, sk, { cols: 8 });
    sweep(m('trim'), spout.slice(3), 0.0105, sk, { cols: 8 });
  },
});

reg({
  id: 'shears',
  label: 'Pruning shears',
  about: 'One-hand pruning shears, both handles in the fist and the blades out past the thumb, a little open: what is cut goes between them 8 cm from the fist, across the plane they lie in (the grip\'s Z). `Prune`.',
  channels: { blade: { label: 'Blades', color: '#aab2b8', kind: 'metal' }, handle: { label: 'Handles', color: '#a83a2c', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const r = 0.0062 * hand;
    // one handle against the palm (-X), the other under the fingers, bowed; each goes on past the bolt as the blade of the other side
    const haft = (pts: [number, number][]) => sweep(m('handle'), pts.map(([x, y]) => new Vector3(x, y, 0)), (f) => r * (0.8 + 0.3 * Math.sin(f * Math.PI)), sk, { cols: 6, caps: true, up: new Vector3(0, 0, 1) });
    haft([[-0.005, 0.038], [-0.011, 0.015], [-0.0125, -0.03], [-0.012, -0.075]]);
    haft([[0.005, 0.038], [0.013, 0.012], [0.0155, -0.03], [0.012, -0.075]]);
    cyl(m('blade'), xf([0, 0.045, 0], [90 * DEG, 0, 0]), 0.0058, 0.0058, 0.011, sk, 8);
    cyl(m('blade'), xf([0.0005, 0.022, 0], [0, 0, 90 * DEG]), 0.0024, 0.0024, 0.018, sk, 6);
    // the cutting blade, broad with a curved back, and the hook it closes past
    cut(m('blade'), sk, [[-0.007, 0.038], [0.009, 0.04], [0.017, 0.058], [0.0175, 0.08], [0.011, 0.104], [0.006, 0.106], [0.006, 0.085], [0.003, 0.062], [-0.003, 0.052]], 0.0028, { z: 0.0015 });
    cut(m('blade'), sk, [[0.007, 0.038], [-0.009, 0.041], [-0.016, 0.058], [-0.017, 0.08], [-0.012, 0.1], [-0.007, 0.101], [-0.009, 0.082], [-0.006, 0.064], [0.002, 0.052]], 0.0028, { z: -0.0015 });
  },
});

export const PROP_IDS = [...DEFS.keys()];

/** The props as plain JSON, for a tool or a model that picks one without seeing it: what each is, how a hand has it, and its colours. `clipsOf(id)` says which clips were drawn with it. */
export const describeProps = (): { id: PropId; label: string; about: string; grip: PropDef['grip']; fingers: boolean | 'pinch'; channels: Record<string, { label: string; color: string; kind: string }> }[] =>
  listProps().map((p) => ({ id: p.id, label: p.label, about: p.about, grip: p.grip, fingers: propFingers(p), channels: Object.fromEntries(Object.entries(p.channels).map(([k, c]) => [k, { label: c.label, color: c.color, kind: c.kind ?? 'cloth' }])) }));

/** A geometry the other way round, left for right, its faces still outward. */
function flip(g: BufferGeometry): void {
  g.scale(-1, 1, 1);
  const i = g.getIndex();
  if (i) for (let k = 0; k < i.count; k += 3) (([a, b]) => (i.setX(k + 1, b), i.setX(k + 2, a)))([i.getX(k + 1), i.getX(k + 2)]);
}

/**
 * Draw a prop where a part keeps it (the wrench in its loop, the keys on their hook): its pieces put through `at`,
 * the matrix `c.keep` hands the drawer, stiff on `sk`, each channel into the sink `to` gives for it. What is taken
 * out of the part is then the same thing a hand gets from `makeProp`.
 */
export function drawProp(id: PropId, at: Matrix4, sk: Skin, to: (channel: string) => Sink, o: { hand?: number; worn?: number } = {}): void {
  const def = DEFS.get(id);
  if (!def) throw new Error(`no such prop: ${id}`);
  const own = new Map<string, Sink>();
  def.build({ m: (ch) => own.get(ch) ?? (own.set(ch, new Sink()), own.get(ch)!), sk, hand: clamp(o.hand ?? 1, 0.8, 1.2), worn: o.worn ?? 1 });
  const turn = new Matrix3().getNormalMatrix(at), v = new Vector3();
  for (const [ch, s] of own) {
    const t = to(ch), first = t.count;
    for (let i = 0; i < s.pos.length; i += 3) {
      v.set(s.pos[i], s.pos[i + 1], s.pos[i + 2]).applyMatrix4(at);
      t.pos.push(v.x, v.y, v.z);
      v.set(s.nor[i], s.nor[i + 1], s.nor[i + 2]).applyMatrix3(turn).normalize();
      t.nor.push(v.x, v.y, v.z);
    }
    t.uv.push(...s.uv);
    t.si.push(...s.si);
    t.sw.push(...s.sw);
    for (const i of s.idx) t.idx.push(i + first);
    for (let i = 0; i < s.grids.length; i += 3) t.grids.push(s.grids[i] + first, s.grids[i + 1], s.grids[i + 2]);
  }
}

/**
 * Make a prop: a group named for it, a mesh a colour channel (`<id>_<channel>`, `userData.channel`), ready for
 * `Flexoid.hold`. A small one says so itself (`userData.pinch`). The meshes and materials are the caller's to dispose of.
 */
export function makeProp(id: PropId, o: PropOptions = {}): Group {
  const def = DEFS.get(id);
  if (!def) throw new Error(`no such prop: ${id}`);
  const b = new MeshBuilder();
  const worn = Math.max(0, CONDITIONS.indexOf(o.condition ?? 'worn'));
  def.build({ m: (ch) => b.sink(ch), sk: rigid('RightHand'), hand: clamp(o.hand ?? 1, 0.8, 1.2), worn });
  const mats = new Map<string, MeshStandardMaterial>();
  const mat = (ch: string) => {
    let mm = mats.get(ch);
    const cd = def.channels[ch];
    if (!mm) mats.set(ch, (mm = makeMaterial(`${id}_${ch}`, cd.kind ?? 'cloth', o.colors?.[ch] ?? cd.color, { opacity: cd.opacity ?? 1, wear: worn })));
    return mm;
  };
  const g = new Group();
  g.name = id;
  g.userData.prop = id;
  if (def.pinch) g.userData.pinch = true;
  if (o.mirror) g.userData.mirrored = true;
  for (const { channel, geometry } of b.build(1, (ch) => mat(ch).userData.uvRepeat ?? 1, (ch) => mat(ch).userData.paint ?? 0)) {
    geometry.deleteAttribute('skinIndex');
    geometry.deleteAttribute('skinWeight');
    if (o.mirror) flip(geometry);
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, mat(channel));
    mesh.name = `${id}_${channel}`;
    mesh.userData.channel = channel;
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}
