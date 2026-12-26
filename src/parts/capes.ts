import { Vector3 } from 'three';
import { BONE_COUNT, BONE_INDEX, Skin } from '../core/bones';
import { sweep } from '../core/builder';
import { angDiff, clamp, DEG, hash, lerp, noise1, smoothstep, hyp } from '../core/math';
import { ball, facing, lathe, sheet, xf } from '../core/prims';
import { COLS, foldAt, folds as foldsOf, stands } from './folds';
import { Ctx, registerPart } from './types';
import { BACK, FRONT, INK, near, topLayer } from './util';
import { filed } from './worlds';

export const _p = new Vector3();
export const _n = new Vector3();
export const _a = new Vector3();
export const _b = new Vector3();
export const _s = new Float32Array(BONE_COUNT);

/** How far the worn top stands off the torso, so cloaks and packs sit on it, not in it. */
export function topGap(c: Ctx): number {
  return c.wears('top') ? topLayer(c) : 0.004;
}

/**
 * The shoulder joint is a ball that cloth and straps have to stay off however
 * the arm turns: returns a function that pushes a point out of both.
 */
export function shoulderClear(c: Ctx, gap: number): (p: Vector3, extra?: number) => Vector3 {
  const d = c.d;
  const arm = c.t.armL;
  arm.surf(arm.m('shoulder'), 90 * DEG, _p, _n);
  const ballR = Math.max(0.05, _p.y - d.shoulderY) + gap;
  return (p, extra = 0) => {
    const sx = p.x < 0 ? -d.shX : d.shX;
    const dx = p.x - sx;
    const dy = p.y - d.shoulderY;
    const dist = hyp(dx, dy, p.z);
    const R = ballR + extra;
    if (dist < R && dist > 1e-5) p.set(sx + (dx * R) / dist, d.shoulderY + (dy * R) / dist, (p.z * R) / dist);
    return p;
  };
}

/**
 * The line a cloth hangs along behind the body: it touches the shoulder
 * blades and falls straight from there instead of following the waist in. If
 * the seat sticks out further it is drawn taut from the one to the other: a
 * step out over the seat was a sharper bend than the lining, with half the
 * rows of the cloth, could follow, and it came through as a belt.
 * Returns a depth (positive, behind).
 */
export function backLine(c: Ctx): (y: number) => number {
  const torso = c.t.torso;
  const d = c.d;
  const y0 = d.shoulderY + 0.02;
  const y1 = d.hipY - 0.09;
  const N = 24;
  const env: number[] = [], at: number[] = [];
  for (let i = 0; i <= N; i++) {
    const y = lerp(y0, y1, i / N);
    torso.pos(torso.tOf(y), BACK, _p);
    // a little extra room for whatever is worn on the seat
    env.push(-_p.z + (y < d.hipY + 0.1 ? 0.008 : 0));
    // the corners of the taut line so far: one that lies inside the line past it is not touched
    while (at.length > 1) {
      const [h, k] = at.slice(-2);
      if ((env[k] - env[h]) * (i - h) > (env[i] - env[h]) * (k - h)) break;
      at.pop();
    }
    at.push(i);
  }
  for (let j = 1; j < at.length; j++) {
    const h = at[j - 1], k = at[j], a = env[h], b = Math.max(a, env[k]);
    for (let i = h + 1; i <= k; i++) env[i] = lerp(a, b, (i - h) / (k - h));
  }
  return (y) => {
    const f = clamp((y0 - y) / (y0 - y1), 0, 1) * N;
    const i = Math.min(N - 1, Math.floor(f));
    return lerp(env[i], env[i + 1], f - i);
  };
}

/** Blend down the cape chain by height, so the cloth bends as one curve. */
export function capeSkin(c: Ctx): (y: number) => Skin {
  const y1 = c.J('Cape1').y;
  const y2 = c.J('Cape2').y;
  const y3 = c.J('Cape3').y;
  const y4 = c.J('Cape4').y;
  const b = 0.1;
  return (y) => {
    const w1 = smoothstep(y1 + 0.02, y1 - 0.1, y);
    const w2 = smoothstep(y2 + b, y2 - b, y);
    const w3 = smoothstep(y3 + b, y3 - b, y);
    const w4 = smoothstep(y4 + b, y4 - b, y);
    _s.fill(0);
    _s[BONE_INDEX.Chest] = 1 - w1;
    _s[BONE_INDEX.Cape1] = w1 * (1 - w2);
    _s[BONE_INDEX.Cape2] = w1 * w2 * (1 - w3);
    _s[BONE_INDEX.Cape3] = w1 * w2 * w3 * (1 - w4);
    _s[BONE_INDEX.Cape4] = w1 * w2 * w3 * w4;
    return _s;
  };
}

export interface CloakSpec {
  /** Height of the hem above the floor. */
  hemY: number;
  /** Half-width at the hem (the top follows the shoulders). */
  hemW: number;
  folds: number;
  foldDepth: number;
  /** How much the cloth leans away from the body per metre of drop. */
  lean: number;
  /** Per-column length factor (1 = full length): ragged or scalloped hems. */
  hemFn?: (a: number) => number;
  cols?: number;
  /** Channel for the drawn fold lines (none: no lines). */
  ink?: string;
  /** Skip the shoulder yoke (a cowl or collar takes its place). */
  noYoke?: boolean;
  /** Extra stand-off, for a second layer over another cloak. */
  over?: number;
  /** The part of the width that is cloth at all (default [-1, 1]): something slung from one shoulder ends beside the spine. */
  span?: [number, number];
}

export interface Cloak {
  /** Point on the cloth: a = -1 (right edge) … +1 (left edge), v = 0 (yoke) … 1 (hem). */
  point(a: number, v: number, inset: number, out: Vector3): Vector3;
  /** Point on the shoulder yoke, `extra` metres above it. */
  yoke(t: number, theta: number, extra: number, out: Vector3): Vector3;
  /** Lower edge of the yoke around the body. */
  edge(theta: number): number;
  /** Keep a point off the shoulder joints. */
  clear(p: Vector3, extra?: number): Vector3;
  gap: number;
}

/**
 * A cape: a yoke that sits on the shoulders around the neck, and a lined
 * sheet that hangs from its back edge down the cape bones.
 */
export function cloak(c: Ctx, main: string, lining: string, s: CloakSpec): Cloak {
  const torso = c.t.torso;
  const d = c.d;
  const gap = topGap(c) + 0.011 + (s.over ?? 0);
  const back = backLine(c);
  const skinOf = capeSkin(c);

  const clear = shoulderClear(c, gap);
  const yoke = (t: number, theta: number, extra: number, out: Vector3): Vector3 => {
    torso.surf(t, theta, out, _n);
    return clear(out.addScaledVector(_n, gap + extra), extra);
  };
  // the yoke reaches lower on the chest and the back than over the shoulders
  const edge = (theta: number): number => {
    const side = Math.abs(Math.cos(theta));
    const front = near(theta, FRONT, 0.9);
    return torso.tOf(d.shoulderY + 0.014 + 0.034 * smoothstep(0.35, 1, side) - 0.024 * front);
  };
  const tNeck = torso.m('neckBase', 0.012);
  if (!s.noYoke) {
    c.loft(main, 'torso', {
      from: edge,
      to: tNeck,
      steps: 6,
      cols: 30,
      lipStart: 0.007,
      lipEnd: 0.006,
      tear: false,
      warp: (p, k, th, t) => {
        // lies flat on the shoulders, stands a little off the neck
        yoke(t, th, -0.004 * k, p);
      },
    });
  }

  // depth of the clothed back at one spot, so the cloth lies on the shoulder blades
  const bodyZ = (x: number, y: number): number => {
    const t = torso.tOf(y);
    const ax = Math.abs(x);
    let lo = 0;
    let hi = Math.PI / 2;
    for (let i = 0; i < 9; i++) {
      const mid = (lo + hi) / 2;
      torso.surf(t, BACK + mid, _b, _n);
      if (_b.x + _n.x * gap < ax) lo = mid;
      else hi = mid;
    }
    torso.surf(t, BACK + (lo + hi) / 2, _b, _n);
    return _b.z + _n.z * gap;
  };
  // a skirt or coat tail underneath pushes the cloth out
  const flare = c.has('top', 'skirted') || /skirt/.test(c.wears('bottom')?.id ?? '') ? 0.1 : 0;
  const phi = 74 * DEG;
  const top = (a: number, out: Vector3) => yoke(edge(BACK + a * phi), BACK + a * phi, 0.001, out);
  const topW = top(1, _a).x;
  const hemW = Math.max(s.hemW, topW + 0.02);
  const yMid = top(0, _a).y;
  const lenFull = yMid - s.hemY;
  // worn cloaks fray upward from the hem: every column simply hangs shorter, so linings and fold lines follow
  const rag = c.tears.hemRag(main, s.cols ?? 26, 1);
  const ragK = rag ? Math.min(0.5, (rag.depth * 1.5) / lenFull) : 0;
  // (in the faceted look folds are in the tones, as a skirt's are, and the lining hangs further in: each of the two is cut for itself)
  const folds = s.folds, thick = c.facet ? 0.018 : 0.007, hung = c.facet ? foldsOf(2 * folds + 1, false) : null;
  const point = (a: number, v: number, set: number, out: Vector3): Vector3 => {
    top(a, _a);
    const len = (_a.y - s.hemY) * (s.hemFn ? s.hemFn(a) : 1) * (rag ? 1 - ragK * rag.rag((a + 1) * Math.PI) : 1);
    const drop = len * v;
    const y = _a.y - drop;
    const f = clamp(drop / lenFull, 0, 1), inset = set > 0.007 ? lerp(0.007, set, smoothstep(0, 0.15, drop)) : set;
    // gathered at the yoke, the folds open out and deepen towards the hem
    const ph = a * Math.PI * folds + 0.5 * Math.sin(a * 5.3 + 1.1);
    const fold = s.foldDepth * (0.22 + 0.78 * smoothstep(0.0, 0.7, f));
    // folds break in a hard crease where the cloth turns back towards the body
    const wave = hung ? 0.2 * stands(foldAt(hung, ((a + 1) / 2) * hung.n, f)) : lerp(0.5 - 0.5 * Math.cos(ph), Math.abs(Math.sin(ph / 2)), 0.8);
    const w = lerp(topW, hemW, Math.pow(f, 1.35));
    const xh = w * (a - (0.05 / folds) * Math.sin(ph) * (0.3 + 0.7 * f));
    const zh = -(back(y) + gap) - s.lean * drop - fold * wave - 0.012 * f * (1 - a * a) - flare * Math.max(0, d.hipY + 0.12 - y);
    // off the yoke the cloth turns from lying on the shoulders to hanging
    const k = smoothstep(0, 0.14, drop);
    const x = lerp(_a.x, xh, k);
    const z = lerp(_a.z, zh, k);
    out.set(x, y, Math.min(z, y > d.chestY ? bodyZ(x, y) - 0.0005 : 0) + inset);
    if (drop < 0.3) clear(out, inset ? -inset : 0);
    return out;
  };
  const [a0, a1] = s.span ?? [-1, 1];
  const cols = Math.max(c.n(Math.round((rag ? rag.cols : (s.cols ?? 26)) * 1.5 * Math.max(0.5, (a1 - a0) / 2))), hung ? Math.round((hung.n * COLS * (a1 - a0)) / 2) : 0);
  const rows = Math.max(6, Math.round(lenFull * 21 * c.detail));
  const bySkin = (p: Vector3) => skinOf(p.y);
  const hang = (channel: string, R: number, C: number, at: (u: number, v: number, out: Vector3) => void, way: number): void => {
    const sink = c.m(channel), first = sink.count;
    sheet(sink, R, C, at, bySkin, new Vector3(0, 0, way));
    // (what is light without is dark within)
    if (hung) sink.hang(first, hung.n, false, (v) => { const i = (v - first) % (C + 1); return [((lerp(a0, a1, C > cols ? clamp((i - 1) / cols, 0, 1) : i / cols) + 1) / 2) * hung.n, Math.min(1, Math.floor((v - first) / (C + 1)) / (C > cols ? rows : R)), way < 0 ? 1 : -0.7]; });
  };
  // outer face; its border column / row turns in to meet the lining
  hang(
    main,
    rows + 1,
    cols + 2,
    (u, v, out) => {
      const j = Math.round(u * (cols + 2));
      const i = Math.round(v * (rows + 1));
      const lip = j === 0 || j === cols + 2 || i === rows + 1;
      const a = lerp(a0, a1, clamp((j - 1) / cols, 0, 1));
      point(a, Math.min(1, i / rows), lip ? thick : 0, out);
    },
    -1,
  );
  hang(lining, Math.max(4, Math.round(rows * 0.5)), cols, (u, v, out) => point(lerp(a0, a1, u), v, thick, out), 1);
  if (s.ink) {
    // a pen stroke down every crease, heavy below the shoulders and tapering to nothing above the hem
    const phase = (a: number) => a * Math.PI * folds + 0.5 * Math.sin(a * 5.3 + 1.1);
    let n = 0;
    for (let i = 1; i < 400; i++) {
      const b0 = -1 + (2 * (i - 1)) / 400;
      const b1 = -1 + (2 * i) / 400;
      if (Math.floor(phase(b0) / (2 * Math.PI)) === Math.floor(phase(b1) / (2 * Math.PI)) || b1 < a0 + 0.07 || b1 > a1 - 0.07) continue;
      const v0 = 0.16 + 0.07 * (n % 2);
      const v1 = 0.93 - 0.1 * ((n + 1) % 2);
      n++;
      sheet(
        c.m(s.ink),
        Math.max(6, Math.round(rows * 0.6)),
        2,
        (u, v, out) => point(b1 + (u - 0.5) * 0.03 * Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.85 + 0.15)), 0.7), lerp(v0, v1, v), -0.0012, out),
        bySkin,
        new Vector3(0, 0, -1),
      );
    }
  }
  return { point, yoke, edge, clear, gap };
}

/** Brooch at the throat: a domed disc with a raised rim. */
export function clasp(c: Ctx, channel: string, k: Cloak, r = 0.017, theta = FRONT): void {
  const t = c.t.torso;
  k.yoke(k.edge(theta) + 0.012 / t.length, theta, 0.004, _p);
  t.surf(k.edge(theta), theta, _a, _n);
  const m = facing(_p.clone(), _n, 1);
  lathe(c.m(channel), [[0, 0], [r, 0], [r, 0.005], [r * 0.82, 0.006], [r * 0.78, 0.0035], [r * 0.5, 0.006], [0, 0.007]].map(([x, y]) => [x, y] as [number, number]), m.multiply(xf([0, 0, 0], [90 * DEG, 0, 0])), c.rigid('Chest'), { cols: 14 });
}

export const calfHem = (c: Ctx) => c.d.ankleY + c.d.legL * 0.5;

// ---------------------------------------------------------------------------

registerPart({
  id: 'classic',
  slot: 'cape',
  ...filed('ancient medieval-sail'),
  label: 'Classic cape',
  channels: { main: { label: 'Cloth', color: '#a3282e' }, lining: { label: 'Lining', color: '#e9c46a' }, clasp: { label: 'Clasp', color: '#d9b45a', kind: 'metal' } , ink: INK },
  build(c) {
    const k = cloak(c, 'main', 'lining', { hemY: calfHem(c), hemW: 0.27, folds: 3, foldDepth: 0.03, lean: 0.02, ink: 'ink' });
    // a stand collar, lined, open at the throat and flaring away from the neck
    const t = c.t.torso;
    for (const [ch, inset] of [['main', 0], ['lining', 0.004]] as const)
      c.loft(ch, 'torso', {
        from: t.m('neckBase', -0.006),
        to: (th) => t.m('neckBase', 0.036 + 0.014 * near(th, BACK, 1.6)),
        steps: 5,
        cols: 26,
        theta: [FRONT + 0.42, FRONT + 2 * Math.PI - 0.42],
        lipEnd: inset ? 0 : 0.005,
        offset: (kk) => k.gap - 0.006 - inset + 0.016 * kk * kk,
      });
    clasp(c, 'clasp', k, 0.021);
    // a chain from the clasp to a stud on each shoulder
    for (const sgn of [1, -1]) {
      const pts: Vector3[] = [];
      for (let i = 0; i <= 6; i++) {
        const th = FRONT + sgn * (0.1 + 0.9 * (i / 6));
        pts.push(k.yoke(k.edge(th) + (0.014 - 0.02 * Math.sin((Math.PI * i) / 6)) / t.length, th, 0.004, new Vector3()));
      }
      sweep(c.m('clasp'), pts, 0.0028, c.rigid('Chest'), { caps: true, cols: 5 });
      ball(c.m('clasp'), xf([pts[6].x, pts[6].y, pts[6].z], [0, 0, 0], 0.008), c.rigid('Chest'), { rows: 4, cols: 8 });
    }
  },
});

registerPart({
  id: 'highcape',
  slot: 'cape',
  ...filed('horror'),
  label: 'High-collared cape',
  about: 'A long black cape to the ankle, lined the colour of blood, with a great collar standing up behind the head to a point either side of it and a chain across the throat: a count in his own castle, a stage villain, the guest nobody invited.',
  walks: ['gentry', 'performer'],
  channels: { main: { label: 'Cloth', color: '#17151a' }, lining: { label: 'Lining', color: '#8e1f28' }, clasp: { label: 'Chain', color: '#b9b4a8', kind: 'metal' }, ink: INK },
  build(c) {
    const k = cloak(c, 'main', 'lining', { hemY: c.d.ankleY + 0.05, hemW: 0.33, folds: 4, foldDepth: 0.034, lean: 0.025, ink: 'ink', ...(c.ragged ? { hemFn: (a: number) => 1 - 0.06 * Math.abs(Math.sin(a * 11)) } : {}) });
    const t = c.t.torso;
    // the collar: as high as the ears behind, cut away to nothing at the throat; a torn one has lost a point
    for (const [ch, inset] of [['main', 0], ['lining', 0.004]] as const)
      c.loft(ch, 'torso', {
        from: t.m('neckBase', -0.006),
        to: (th) => Math.min(1, t.m('neckBase', 0.03 + 0.085 * Math.pow(near(th, BACK, 1.9), 0.7) + 0.04 * near(th, BACK + 1.05, 0.4) + (c.torn ? 0 : 0.04) * near(th, BACK - 1.05, 0.4))),
        steps: 8,
        cols: 34,
        theta: [FRONT + 0.5, FRONT + 2 * Math.PI - 0.5],
        lipEnd: inset ? 0 : 0.005,
        offset: (kk) => k.gap - 0.006 - inset + 0.05 * kk * kk,
        // (the neck ends where the head begins: the rest of its height is stood on top of that)
        warp: (p, kk, th) => void (p.y += kk * kk * (0.075 * Math.pow(near(th, BACK, 1.9), 0.7) + 0.035 * near(th, BACK + 1.05, 0.4) + (c.torn ? 0 : 0.035) * near(th, BACK - 1.05, 0.4)) * c.d.hs),
      });
    clasp(c, 'clasp', k, 0.017);
    // the chain, from the clasp to a stud on each shoulder
    for (const sgn of [1, -1]) {
      const pts: Vector3[] = [];
      for (let i = 0; i <= 6; i++) {
        const th = FRONT + sgn * (0.1 + 0.9 * (i / 6));
        pts.push(k.yoke(k.edge(th) + (0.014 - 0.024 * Math.sin((Math.PI * i) / 6)) / t.length, th, 0.004, new Vector3()));
      }
      sweep(c.m('clasp'), pts, 0.0024, c.rigid('Chest'), { caps: true, cols: 5 });
      ball(c.m('clasp'), xf([pts[6].x, pts[6].y, pts[6].z], [0, 0, 0], 0.007), c.rigid('Chest'), { rows: 4, cols: 8 });
    }
  },
});

registerPart({
  id: 'capelet',
  slot: 'cape',
  ...filed('ancient medieval-steam'),
  label: 'Capelet',
  channels: { main: { label: 'Cloth', color: '#2f5d50' }, lining: { label: 'Lining', color: '#d8cfa8' }, clasp: { label: 'Toggles', color: '#c9b37a', kind: 'metal' } , ink: INK },
  build(c) {
    const d = c.d;
    const t = c.t.torso;
    const k = cloak(c, 'main', 'lining', { hemY: d.chestY - 0.02, hemW: 0.2, folds: 2, foldDepth: 0.014, lean: 0.07, hemFn: (a) => 1 - 0.1 * a * a, ink: 'ink' });
    // a tall stand-up collar, open at the throat
    const open = 34 * DEG;
    const stand = (kk: number) => k.gap - 0.008 + 0.026 * kk * kk;
    c.loft('main', 'torso', {
      from: t.m('neckBase', 0.004),
      to: t.m('neckMid', 0.02),
      theta: [FRONT + open, FRONT + 360 * DEG - open],
      steps: 6,
      cols: 26,
      offset: stand,
      lipEnd: 0.007,
    });
    c.loft('lining', 'torso', {
      from: t.m('neckBase', 0.012),
      to: t.m('neckMid', 0.018),
      theta: [FRONT + open + 0.03, FRONT + 360 * DEG - open - 0.03],
      steps: 5,
      cols: 26,
      offset: (kk) => stand(lerp(0.15, 1, kk)) - 0.005,
      flip: true,
    });
    // two toggles and a cord across the throat
    for (const sgn of [1, -1]) clasp(c, 'clasp', k, 0.011, FRONT - sgn * 0.42);
    const pts: Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const th = FRONT + (i / 8 - 0.5) * 0.84;
      const sag = 0.02 * Math.sin((i / 8) * Math.PI);
      pts.push(k.yoke(k.edge(th) + (0.012 - sag) / t.length, th, 0.006, new Vector3()));
    }
    sweep(c.m('clasp'), pts, 0.003, c.rigid('Chest'), { cols: 5 });
  },
});

registerPart({
  id: 'tattered',
  slot: 'cape',
  ...filed('prehistoric ancient medieval-machine wasteland'),
  label: 'Tattered cloak',
  channels: { main: { label: 'Cloth', color: '#4b4a44' }, lining: { label: 'Inside', color: '#33322e' }, clasp: { label: 'Cord', color: '#8a7a5c', kind: 'leather' } , ink: INK },
  build(c) {
    const d = c.d;
    // long rags of uneven length, torn into points with deep notches between them
    const rag = (a: number) => {
      const x = (a + 1) * 3.5 + 0.3 * Math.sin(a * 9);
      const i = Math.floor(x);
      const f = x - i;
      const tooth = 1 - Math.abs(f - 0.5) * 2;
      return 1 - 0.04 - 0.16 * hash(i + 7) - 0.14 * (1 - Math.pow(tooth, 0.5)) - 0.02 * noise1(a * 23);
    };
    const k = cloak(c, 'main', 'lining', { hemY: d.ankleY + 0.07, hemW: 0.29, folds: 4, foldDepth: 0.03, lean: 0.02, hemFn: rag, cols: 30, ink: 'ink' });
    // a short second layer over the shoulders, just as torn
    const rag2 = (a: number) => {
      const x = (a + 1) * 2.5 + 0.4 * Math.sin(a * 7 + 2);
      const f = x - Math.floor(x);
      return 1 - 0.2 * hash(Math.floor(x) + 31) - 0.22 * Math.pow(Math.abs(f - 0.5) * 2, 2) - 0.03 * noise1(a * 19);
    };
    cloak(c, 'main', 'lining', { hemY: d.chestY + 0.03, hemW: 0.15, folds: 3, foldDepth: 0.006, lean: 0.03, hemFn: rag2, cols: 18, noYoke: true, over: 0.02 });
    // knotted cord at the throat with two hanging ends
    clasp(c, 'clasp', k, 0.009);
    const t = c.t.torso;
    for (const sgn of [1, -1]) {
      const pts: Vector3[] = [];
      for (let i = 0; i <= 5; i++) {
        const th = FRONT - sgn * (0.03 + i * 0.012);
        t.surf(k.edge(FRONT) - (i * (sgn > 0 ? 0.02 : 0.015)) / t.length, th, _p, _n);
        pts.push(_p.clone().addScaledVector(_n, k.gap + 0.004 - Math.min(0.006, i * 0.002)));
      }
      sweep(c.m('clasp'), pts, 0.0035, c.rigid('Chest'), { caps: true, cols: 5 });
    }
  },
});

registerPart({
  id: 'scrimcloak',
  slot: 'cape',
  ...filed('modern scifi wasteland'),
  label: 'Scrim cloak',
  about: 'A short cloak of camouflage netting hung with strips of torn cloth, three ragged layers one over the other from the shoulders to the thigh, tied at the throat with a cord: it breaks up the line of the shoulders and the back of whoever lies still under it. A marksman on a ridge, a scout at the edge of a wood, a hunter who waits.',
  walks: ['guard', 'rogue', 'traveller'],
  channels: { main: { label: 'Scrim', color: '#5f6e48', kind: 'camo' }, lining: { label: 'Netting', color: '#3a4230' }, clasp: { label: 'Cord', color: '#6b6248', kind: 'leather' }, ink: INK },
  build(c) {
    const d = c.d;
    // strips of uneven length with gaps cut deep between them, narrower the higher the layer
    const strips = (n: number, seed: number, deep: number) => (a: number) => {
      const x = (a + 1) * n + 0.3 * Math.sin(a * 9 + seed);
      const i = Math.floor(x), f = x - i;
      return 1 - 0.03 - deep * hash(i + seed) - 0.2 * Math.pow(Math.abs(f - 0.5) * 2, 3) - 0.02 * noise1(a * 23 + seed);
    };
    const k = cloak(c, 'main', 'lining', { hemY: d.hipY - (c.torn ? 0.02 : 0.14), hemW: 0.33, folds: 6, foldDepth: 0.024, lean: 0.02, hemFn: strips(6.5, 7, 0.2), cols: 34, ink: 'ink' });
    cloak(c, 'main', 'lining', { hemY: d.hipY + 0.12, hemW: 0.28, folds: 5, foldDepth: 0.012, lean: 0.025, hemFn: strips(5.5, 31, 0.24), cols: 26, noYoke: true, over: 0.012 });
    if (!c.torn) cloak(c, 'main', 'lining', { hemY: d.chestY + 0.02, hemW: 0.22, folds: 3, foldDepth: 0.006, lean: 0.03, hemFn: strips(4.5, 53, 0.26), cols: 20, noYoke: true, over: 0.024 });
    clasp(c, 'clasp', k, 0.009);
  },
});

registerPart({
  id: 'royal',
  slot: 'cape',
  ...filed('medieval-sail europe'),
  label: 'Royal mantle',
  channels: {
    main: { label: 'Velvet', color: '#7a1f3d' },
    lining: { label: 'Lining', color: '#efe6d2' },
    fur: { label: 'Ermine', color: '#f6f1e6', kind: 'fur' },
    spots: { label: 'Ermine tails', color: '#2a2422', kind: 'fur' },
    clasp: { label: 'Chain', color: '#e0b84a', kind: 'metal' },
    ink: INK,
  },
  build(c) {
    const t = c.t.torso;
    const k = cloak(c, 'main', 'lining', { hemY: 0.03, hemW: 0.37, folds: 4, foldDepth: 0.034, lean: 0.05, cols: 27, noYoke: true, ink: 'ink' });
    const skinOf = capeSkin(c);
    // ermine trim down both edges and along the hem
    const edge: Vector3[] = [];
    for (let i = 0; i <= 9; i++) edge.push(k.point(1, 0.16 + (i / 9) * 0.84, 0.003, new Vector3()));
    for (let i = 1; i <= 19; i++) edge.push(k.point(1 - (i / 20) * 2, 1, 0.003, new Vector3()));
    for (let i = 0; i <= 9; i++) edge.push(k.point(-1, 1 - (i / 9) * 0.84, 0.003, new Vector3()));
    sweep(c.m('fur'), edge, (f) => 0.021 * (0.35 + 0.65 * smoothstep(0, 0.12, Math.min(f, 1 - f))), (p) => skinOf(p.y), { caps: true, cols: 7 });
    // deep ermine collar over the shoulders, with its black tails
    const pile = (th: number, kk: number) => 0.02 + 0.006 * noise1(th * 7 + kk * 4);
    c.loft('fur', 'torso', {
      from: (th) => k.edge(th) - 0.018 / t.length,
      to: t.m('neckBase', 0.016),
      steps: 6,
      cols: 24,
      warp: (p, kk, th, tt) => {
        k.yoke(tt, th, pile(th, kk) * Math.sqrt(Math.max(0, Math.sin(Math.PI * kk))) - 0.004, p);
      },
    });
    for (let i = 0; i < 11; i++) {
      const th = (i / 11) * 360 * DEG + 0.28;
      const tt = lerp(k.edge(th), t.m('neckBase'), 0.3 + 0.25 * (i % 2));
      k.yoke(tt, th, 0.018, _p);
      t.surf(tt, th, _a, _n);
      ball(c.m('spots'), facing(_p.clone(), _n, [0.0055, 0.012, 0.006]), c.rigid('Chest'), { rows: 4, cols: 6 });
    }
    // chain of office across the chest, with a pendant
    const pts: Vector3[] = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12 - 0.5;
      const th = FRONT + u * 1.7;
      t.surf(k.edge(th) - (0.02 + 0.06 * (1 - 4 * u * u)) / t.length, th, _p, _n);
      pts.push(_p.clone().addScaledVector(_n, k.gap + 0.002));
    }
    sweep(c.m('clasp'), pts, 0.0055, c.rigid('Chest'), { cols: 6 });
    t.surf(k.edge(FRONT) - 0.092 / t.length, FRONT, _p, _n);
    lathe(c.m('clasp'), [[0, 0], [0.024, 0], [0.024, 0.004], [0.021, 0.006], [0.019, 0.003], [0.012, 0.007], [0, 0.008]], facing(_p.clone().addScaledVector(_n, k.gap), _n, 1).multiply(xf([0, 0, 0], [90 * DEG, 0, 0])), c.rigid('Chest'), { cols: 14 });
  },
});

/** The long cloak a hood belongs to, with the roll of cloth round the neck the hood grows out of: the same worn up or down. */
export function hoodedCloak(c: Ctx): Cloak {
  const t = c.t.torso;
  const k = cloak(c, 'main', 'lining', { hemY: c.d.ankleY + 0.1, hemW: 0.31, folds: 3, foldDepth: 0.03, lean: 0.02, cols: 23, ink: 'ink' });
  c.loft('main', 'torso', {
    from: t.m('neckBase', -0.012),
    to: t.m('neckMid', 0.012),
    steps: 7,
    cols: 26,
    // wound in hard folds rather than a smooth roll
    offset: (kk, th) => k.gap - 0.01 + 0.02 * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, kk * 1.1)))) + 0.006 * Math.abs(Math.sin(th * 2.5 + kk * 4)),
  });
  return k;
}

registerPart({
  id: 'woolcloak',
  slot: 'cape',
  ...filed('ancient medieval-steam wasteland'),
  label: 'Wool cloak, hood down',
  channels: { main: { label: 'Wool', color: '#6f6453' }, lining: { label: 'Inside', color: '#3f392f' }, clasp: { label: 'Pin', color: '#9a8560', kind: 'metal' }, ink: INK },
  build(c) {
    const d = c.d;
    const t = c.t.torso;
    const k = hoodedCloak(c);
    clasp(c, 'clasp', k, 0.012);
    // the hood thrown back: an empty bag of cloth lying from the nape onto the shoulder blades, its mouth uppermost
    const phi = 74 * DEG;
    const s0 = 0.4;
    const tNeck = t.m('neckBase', 0.03);
    const vTip = (c.torn ? 0.15 : 0.215) / (k.point(0, 0, 0, _a).y - (d.ankleY + 0.1));
    const half = (s: number) => (s <= s0 ? lerp(0.86, 0.64, s / s0) : 0.64 * Math.pow(1 - Math.pow((s - s0) / (1 - s0), 2.3), 0.62));
    const base = (a: number, s: number, out: Vector3): Vector3 => {
      if (s > s0) return k.point(a, ((s - s0) / (1 - s0)) * vTip, 0, out);
      const th = BACK + a * phi;
      return k.yoke(lerp(tNeck, k.edge(th), s / s0), th, 0.001, out);
    };
    const back = new Vector3(0, 0.3, -1).normalize();
    // slack cloth: it slumps towards the point, and its edges stand as a thick roll
    const lift = (u: number, s: number) => (0.007 + 0.043 * Math.pow(Math.max(0, 1 - u * u), 0.42) * smoothstep(-0.04, 0.2, s) * lerp(1, 0.45, smoothstep(0.6, 1, s)) * (0.8 + 0.2 * Math.sin(Math.PI * Math.min(1, s * 1.15)))) * (c.ragged ? 0.85 : 1);
    const at = (u: number, s: number, extra: number, out: Vector3): Vector3 => base(u * half(s), s, out).addScaledVector(back, lift(u, s) + extra);
    const skinOf = capeSkin(c);
    const bySkin = (p: Vector3) => skinOf(p.y);
    const hint = (p: Vector3) => _n.set(p.x * 0.6, 0.3, -1);
    sheet(c.m('main'), 12, 18, (u, v, out) => {
      // the border row and columns turn in to the cloak it lies on
      const j = Math.round(u * 18);
      const i = Math.round(v * 12);
      const rim = j === 0 || j === 18 || i === 12;
      const uu = clamp((j - 1) / 16, 0, 1) * 2 - 1;
      const ss = Math.min(1, i / 11);
      if (rim) base(uu * half(ss) * 1.04, ss, out).addScaledVector(back, 0.001);
      else at(uu, ss, 0, out);
    }, bySkin, hint);
    // the mouth of the hood: the inside showing in a long oval, a rolled hem round it
    const mouth = (f: number): [number, number] => {
      const ang = f * 2 * Math.PI;
      return [0.6 * Math.sin(ang), 0.36 - 0.27 * Math.cos(ang)];
    };
    sheet(c.m('lining'), 5, 16, (u, v, out) => {
      const [mu, ms] = mouth(u);
      at(mu * v, lerp(0.36, ms, v), 0.0014 - 0.006 * (1 - v), out);
    }, bySkin, hint);
    const rim: Vector3[] = [];
    for (let i = 0; i <= 28; i++) {
      const [mu, ms] = mouth(i / 28);
      rim.push(at(mu, ms, 0.003, new Vector3()));
    }
    sweep(c.m('main'), rim, 0.0075, bySkin, { cols: 6 });
    // the seam from the mouth down to the point, and a fold to each side of it
    const seam: Vector3[] = [];
    for (let i = 0; i <= 6; i++) seam.push(at(0, lerp(0.66, 0.97, i / 6), 0.0012, new Vector3()));
    sweep(c.m('ink'), seam, 0.0022, bySkin, { caps: true, cols: 4 });
    for (const sgn of [1, -1]) {
      const pts: Vector3[] = [];
      for (let i = 0; i <= 6; i++) pts.push(at(sgn * lerp(0.7, 0.3, i / 6), lerp(0.5, 0.86, i / 6), 0.0012, new Vector3()));
      sweep(c.m('ink'), pts, (f: number) => Math.max(0.0005, 0.0028 * Math.min(1, f * 6 + 0.3) * Math.pow(1 - f, 0.75)), bySkin, { caps: true, cols: 4 });
    }
  },
});

registerPart({
  id: 'hooded',
  slot: 'cape',
  ...filed('ancient medieval-sail wasteland'),
  label: 'Hooded cloak',
  tags: ['hood-up'],
  channels: { main: { label: 'Cloth', color: '#3c4a3a' }, lining: { label: 'Lining', color: '#262b25' }, clasp: { label: 'Clasp', color: '#b9a27a', kind: 'metal' } , ink: INK },
  build(c) {
    const d = c.d;
    const t = c.t.torso;
    const head = c.t.head;
    const k = hoodedCloak(c);
    clasp(c, 'clasp', k, 0.016);

    // hood: cloth draped from the crown to the shoulders, open in an arch around the face
    const hs = d.hs / 1.14;
    const off = 0.03 * Math.max(1, hs);
    const tE = head.m('ears');
    const tBrow = head.m('hairline', -0.018);
    const open = 62 * DEG;
    const hE = 0.42; // share of the sheet below the ears
    const tS = t.m('collar', 0.006);
    const headSkin = new Float32Array(BONE_COUNT);
    const yLow = d.shoulderY + 0.04;
    head.pos(tE, 0, _p);
    const yEar = _p.y;
    const skinAt = (p: Vector3): Skin => {
      const w = smoothstep(yLow, yEar, p.y);
      headSkin.fill(0);
      headSkin[BONE_INDEX.Chest] = (1 - w) * (1 - w);
      headSkin[BONE_INDEX.Neck] = 2 * w * (1 - w);
      headSkin[BONE_INDEX.Head] = w * w;
      return headSkin;
    };
    const surface = (th: number, h: number, inset: number, out: Vector3): Vector3 => {
      const backness = near(th, BACK, 1.4);
      if (h >= hE) {
        const tt = lerp(tE, 1, (h - hE) / (1 - hE));
        head.surf(tt, th, out, _n);
        out.addScaledVector(_n, off - inset + 0.012 * hs * backness * smoothstep(tE, 0.9, tt));
        // slack cloth gathers into a soft point behind the crown
        // the slack is cut into a point that hangs behind the crown
        // heavy cloth lies close on the crown
        out.y -= 0.006 * hs * smoothstep(0.7, 1, tt);
      } else {
        const sK = h / hE;
        k.yoke(tS, th, 0.008 - inset, _a);
        head.surf(tE, th, _b, _n);
        _b.addScaledVector(_n, off - inset);
        // falls from the head and spreads onto the shoulders
        const e = 1 - Math.pow(1 - sK, 1.7);
        out.set(lerp(_a.x, _b.x, e), lerp(_a.y, _b.y, sK), lerp(_a.z, _b.z, e));
      }
      // the slack sags in a broad, round bag behind the head and the nape before it settles on the back
      out.z -= 0.06 * hs * backness * Math.pow(Math.sin(Math.PI * Math.pow(h, 1.25)), 0.8);
      // the rim of the opening stands forward to shade the face
      const dth = Math.abs(angDiff(th, FRONT));
      const rimK = smoothstep(open + 0.9, open, dth) * smoothstep(0.0, 0.5, h);
      out.z += 0.04 * hs * rimK;
      // and droops a little over the brow under its own weight
      out.y -= 0.012 * hs * rimK * Math.pow(near(th, FRONT, 0.8), 2);
      return out;
    };
    // lower edge of the sheet per column: the arch of the face opening
    const hTop = hE + (1 - hE) * ((tBrow - tE) / (1 - tE));
    const arch = (th: number): number => {
      const dth = Math.abs(angDiff(th, FRONT));
      if (dth >= open) return 0;
      return hTop * Math.pow(1 - Math.pow(dth / open, 2.6), 1 / 2.6);
    };
    // columns crowd towards the sides of the opening, where the arch is steep
    const nW = 10;
    const nB = c.n(16);
    const cols = nW + nB;
    const thetaOf = (u: number): number => {
      const j = u * cols;
      if (j <= nW) return FRONT + open * Math.sin((Math.PI / 2) * ((j / nW) * 2 - 1));
      return FRONT + open + ((j - nW) / nB) * (360 * DEG - 2 * open);
    };
    const centre = new Vector3(0, d.headY + 0.08, d.headZ);
    const rows = 11;
    const grid = (channel: string, inset: number, rws: number, inward: boolean) =>
      sheet(
        c.m(channel),
        rws,
        cols,
        (u, v, out) => {
          const th = thetaOf(u);
          const h0 = arch(th);
          surface(th, lerp(h0, 1, v), inset, out);
        },
        skinAt,
        (p) => (inward ? _n.set(centre.x - p.x, (centre.y - p.y) * 0.3, centre.z - p.z) : _n.set(p.x - centre.x, (p.y - centre.y) * 0.3, p.z - centre.z)),
        true,
      );
    grid('main', 0, rows, false);
    grid('lining', c.facet ? 0.014 : 0.007, 9, true);
    // rolled hem around the face
    const rim: Vector3[] = [];
    const N = 22;
    for (let i = 0; i <= N; i++) {
      const th = FRONT + open * Math.sin((Math.PI / 2) * ((i / N) * 2 - 1)) * 0.999;
      rim.push(surface(th, arch(th), 0.003, new Vector3()));
    }
    sweep(c.m('main'), rim, 0.0095, (p) => skinAt(p), { caps: true, cols: 6 });
    // the seam over the top, from the brow to the nape, and fold lines falling from the temples
    const seam: Vector3[] = [];
    for (let i = 0; i <= 8; i++) seam.push(surface(FRONT, lerp(arch(FRONT) + 0.02, 1, i / 8), -0.0012, new Vector3()));
    for (let i = 1; i <= 12; i++) seam.push(surface(BACK, lerp(1, 0.12, i / 12), -0.0012, new Vector3()));
    sweep(c.m('ink'), seam, 0.0024, (p) => skinAt(p), { caps: true, cols: 4 });
    for (const sgn of [1, -1])
      for (const [da, h0, h1] of [[0.3, 0.1, 0.5], [0.75, 0.06, 0.36], [1.25, 0.16, 0.62]]) {
        const pts: Vector3[] = [];
        for (let i = 0; i <= 7; i++) pts.push(surface(FRONT + sgn * (open + da + 0.12 * (i / 7)), lerp(h1, h0, i / 7), -0.0012, new Vector3()));
        sweep(c.m('ink'), pts, (f: number) => Math.max(0.0005, 0.003 * Math.min(1, f * 6 + 0.3) * Math.pow(1 - f, 0.75)), (p) => skinAt(p), { caps: true, cols: 4 });
      }
  },
});
