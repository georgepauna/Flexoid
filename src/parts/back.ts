import { Matrix4, Vector3 } from 'three';
import { BONE_COUNT, Skin } from '../core/bones';
import { Sink, sweep } from '../core/builder';
import { clamp, DEG, lerp, smoothstep, spow, TAU, hyp } from '../core/math';
import { ball, box, cyl, lathe, sheet, xf } from '../core/prims';
import { backLine, topGap } from './capes';
import { ITEM } from '../carry';
import { keepAt } from './pockets';
import { Ctx, registerPart } from './types';
import { FRONT, shoulderPoint, topEase } from './util';
import { filed } from './worlds';

export const _p = new Vector3();
export const _n = new Vector3();
export const _t = new Vector3();
export const _s = new Vector3();
export const _h = new Vector3();

/** How far behind the spine things carried on the back sit: on the top, and outside a cape. */
export function stand(c: Ctx): number {
  return backLine(c)(c.d.chestY + 0.06) + topGap(c) + (c.has('cape') ? 0.052 : 0.005);
}

/** Width of the back relative to the reference body, for sizing what hangs on it. */
export function backScale(c: Ctx): number {
  c.t.torso.pos(c.t.torso.m('chest'), 0, _p);
  return clamp(_p.x / 0.176, 0.85, 1.3);
}

export interface Pt {
  p: Vector3;
  n: Vector3;
}

/** A point on the clothed torso, `off` metres above the top; over a shoulder it lies on that as the cloth there does. */
export function onTorso(c: Ctx, theta: number, y: number, off: number): Pt {
  const torso = c.t.torso, over = c.memo('onTorso', () => shoulderPoint(c));
  const t = torso.tOf(y), gap = off + topEase(c)(theta, t);
  const p = new Vector3();
  torso.surf(t, theta, p, _n);
  const out = gap + 0.004 * smoothstep(c.d.shX - 0.06, c.d.shX, Math.abs(p.x));
  over(theta, t, out, p);
  const n = new Vector3();
  over(theta, t, out + 0.01, n);
  return { p, n: n.sub(p).normalize() };
}

/** Smooth a row of keys into a curve (Catmull-Rom), `per` samples per span. */
export function smooth(keys: number[][], per: number): number[][] {
  const out: number[][] = [];
  const n = keys.length;
  for (let i = 0; i < n - 1; i++) {
    const a = keys[Math.max(0, i - 1)];
    const b = keys[i];
    const c2 = keys[i + 1];
    const d = keys[Math.min(n - 1, i + 2)];
    for (let j = 0; j < per; j++) {
      const u = j / per;
      out.push(b.map((_, k) => 0.5 * (2 * b[k] + (c2[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c2[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c2[k] + d[k]) * u * u * u)));
    }
  }
  out.push(keys[n - 1]);
  return out;
}

/** A flat strap lying on a surface: `pts` carry the surface normal it lies against. */
export function ribbon(sink: Sink, pts: Pt[], halfW: number | ((f: number) => number), thick: number | ((f: number) => number), skinAt: Skin | ((p: Vector3) => Skin), closed = false): void {
  const n = pts.length;
  const rows = closed ? n : n - 1;
  const wF = typeof halfW === 'function' ? halfW : () => halfW;
  const tF = typeof thick === 'function' ? thick : () => thick;
  sheet(
    sink,
    rows,
    6,
    (u, v, out) => {
      const r = Math.round(v * rows);
      const i = closed ? r % n : r;
      const a = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
      const b = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
      _t.copy(b.p).sub(a.p).normalize();
      _s.crossVectors(_t, pts[i].n).normalize();
      const ang = u * TAU;
      const f = r / rows;
      out.copy(pts[i].p).addScaledVector(_s, Math.cos(ang) * wF(f)).addScaledVector(pts[i].n, (Math.sin(ang) * 0.5 + 0.5) * tF(f));
      _h.copy(_s).multiplyScalar(Math.cos(ang)).addScaledVector(pts[i].n, Math.sin(ang) * 2.5);
    },
    typeof skinAt === 'function' ? (p) => skinAt(p) : () => skinAt,
    () => _h,
    true,
  );
}

/** A rectangular buckle frame with its bar, lying on a strap. */
export function buckle(sink: Sink, at: Pt, along: Vector3, w: number, h: number, skin: Skin): void {
  const side = new Vector3().crossVectors(along, at.n).normalize();
  const tan = new Vector3().crossVectors(at.n, side).normalize();
  const m = new Matrix4().makeBasis(side, tan, at.n).setPosition(at.p.clone().addScaledVector(at.n, 0.0055));
  const P = (x: number, y: number, z = 0) => new Vector3(x, y, z).applyMatrix4(m);
  sweep(sink, [P(-w, -h), P(w, -h), P(w, h), P(-w, h)], 0.0026, skin, { closed: true, cols: 5 });
  sweep(sink, [P(-w, 0), P(w, 0)], 0.002, skin, { cols: 5 });
  sweep(sink, [P(0, 0, 0.001), P(0, h * 1.05, 0.0025)], 0.0016, skin, { cols: 4, caps: true });
}

/** Skin of the torso at a point's height, so straps stay on a bending body, and on a shoulder that the collar bone lifts. */
export function torsoSkin(c: Ctx): (p: Vector3) => Skin {
  const s = new Float32Array(BONE_COUNT);
  return (p) => c.shoulders.trunk(p, s);
}

/**
 * A strap slung from the right shoulder to the left hip and round the back,
 * with a buckle on the chest: what quivers, scabbards and shields hang from.
 */
export function baldric(c: Ctx, channel: string, metal: string, halfW = 0.015): (th: number) => Pt {
  const d = c.d;
  const gap = topGap(c) + (c.has('cape') ? 0.016 : 0.003);
  const th0 = 172 * DEG;
  const yHi = d.shoulderY + 0.046;
  const yLo = d.spineY + 0.035;
  const yc = (yHi + yLo) / 2;
  const A = (yHi - yLo) / 2;
  const at = (th: number) => onTorso(c, th, yc + A * Math.cos(th - th0), gap);
  const N = c.n(44);
  const pts: Pt[] = [];
  for (let i = 0; i < N; i++) pts.push(at(th0 + (i / N) * TAU));
  ribbon(c.m(channel), pts, halfW, 0.0038, torsoSkin(c), true);
  // buckle on the chest, and the loose end of the strap tucked past it
  const b = at(FRONT + 20 * DEG);
  const along = at(FRONT + 16 * DEG).p.sub(at(FRONT + 24 * DEG).p).normalize();
  buckle(c.m(metal), b, along, halfW + 0.004, 0.011, c.rigid('Chest'));
  const keeper = at(FRONT + 2 * DEG);
  const side = new Vector3().crossVectors(along, keeper.n).normalize();
  sweep(c.m(channel), [keeper.p.clone().addScaledVector(side, halfW + 0.001), keeper.p.clone().addScaledVector(keeper.n, 0.005), keeper.p.clone().addScaledVector(side, -halfW - 0.001)], 0.0028, c.rigid('Chest'), { cols: 5 });
  return at;
}

/** Local frame of something lying diagonally across the back: +Y runs up towards the right shoulder. */
/** How far up the back scabbard is closed, in its own frame (its tip is at -0.49, its mouth at 0.28): the rim of the cup the point sits in. */
const BACK_CUP = -0.14;

export function slung(c: Ctx, depth: number, lift: number, angle: number, x = 0): Matrix4 {
  return xf([x, c.d.chestY + lift, -(stand(c) + depth)], [0, 0, angle]);
}

// ---------------------------------------------------------------------------

registerPart({
  id: 'backpack',
  slot: 'back',
  ...filed('modern scifi wasteland'),
  keeps: { packL: ITEM, packR: ITEM },
  label: 'Backpack',
  channels: {
    main: { label: 'Canvas', color: '#5b6b4a' },
    pocket: { label: 'Pockets', color: '#4c5a3e' },
    strap: { label: 'Straps', color: '#2e2f2b' },
    trim: { label: 'Zips & buckles', color: '#9aa0a6', kind: 'metal' },
    roll: { label: 'Bedroll', color: '#a8815a', kind: 'felt' },
  },
  build(c) {
    const d = c.d;
    const chest = c.rigid('Chest');
    const k = backScale(c);
    const hw = 0.132 * k;
    const hh = 0.19;
    const hd = 0.068;
    const z0 = stand(c);
    const C = new Vector3(0, d.chestY + 0.02, -(z0 + hd * 0.42));
    // a rounded box: flat against the back, fuller towards the bottom
    const shape = (p: Vector3) => {
      p.set(spow(p.x, 0.5), spow(p.y, 0.55), spow(p.z, 0.6));
      p.x *= 1 - 0.1 * Math.max(0, p.y);
      if (p.z > 0) p.z *= 0.4;
      else p.z *= 1 + 0.18 * Math.max(0, -p.y) - 0.12 * Math.max(0, p.y);
    };
    const M = xf([C.x, C.y, C.z], [0, 0, 0], [hw, hh, hd]);
    ball(c.m('main'), M, chest, { rows: 12, cols: 22, warp: shape });
    const on = (x: number, y: number, z: number, lift = 0.004): Vector3 => {
      _p.set(x, y, z).normalize();
      shape(_p);
      _p.applyMatrix4(M);
      _n.copy(_p).sub(C).normalize();
      return _p.clone().addScaledVector(_n, lift);
    };
    // main zip: an arch over the top, with its pull
    const zip: Vector3[] = [];
    for (let i = 0; i <= 18; i++) {
      const a = lerp(-118, 118, i / 18) * DEG;
      zip.push(on(Math.sin(a), Math.cos(a) * 0.9, -0.42, 0.0015));
    }
    sweep(c.m('trim'), zip, 0.0035, chest, { cols: 5 });
    box(c.m('trim'), xf(zip[0].toArray() as [number, number, number], [0, 0, 0.2]), [0.006, 0.02, 0.004], chest);
    // front pocket with its own zip
    const PC = new Vector3(C.x, C.y - hh * 0.36, C.z - hd * 0.92);
    const pocket = (p: Vector3) => {
      p.set(spow(p.x, 0.5), spow(p.y, 0.55), spow(p.z, 0.7));
      if (p.z > 0) p.z *= 0.3;
    };
    const PM = xf([PC.x, PC.y, PC.z], [0, 0, 0], [hw * 0.76, hh * 0.46, 0.036]);
    ball(c.m('pocket'), PM, chest, { rows: 8, cols: 16, warp: pocket });
    const pz: Vector3[] = [];
    for (let i = 0; i <= 10; i++) {
      _p.set(lerp(-0.82, 0.82, i / 10), 0.62, -0.75).normalize();
      pocket(_p);
      pz.push(_p.applyMatrix4(PM).clone().add(new Vector3(0, 0, -0.0015)));
    }
    sweep(c.m('trim'), pz, 0.003, chest, { cols: 5 });
    box(c.m('trim'), xf(pz[10].toArray() as [number, number, number]), [0.005, 0.018, 0.004], chest);
    // bottle pockets on the sides
    for (const sgn of [1, -1]) {
      // a hand comes to one from above and in front, past the ribs
      keepAt(c, { L: 'packL', R: 'packR' }, 'Chest', { p: new Vector3(C.x + sgn * hw * 0.93, C.y - hh * 0.5 + 0.07, C.z - hd * 0.25), n: new Vector3(sgn, 0, 0) }, { deep: -0.01, tilt: 10, lean: [0.2, -0.8] });
      ball(c.m('pocket'), xf([C.x + sgn * hw * 0.93, C.y - hh * 0.5, C.z - hd * 0.25], [0, 0, 0], [0.03, 0.075, 0.05]), chest, {
        rows: 6,
        cols: 10,
        warp: (p) => {
          p.y = spow(p.y, 0.6);
        },
      });
    }
    // grab handle
    const top = C.y + hh * 0.985;
    const hz = C.z + hd * 0.1;
    sweep(c.m('strap'), smooth([[-0.036, top - 0.01, hz], [-0.03, top + 0.026, hz - 0.004], [0, top + 0.036, hz - 0.006], [0.03, top + 0.026, hz - 0.004], [0.036, top - 0.01, hz]], 3).map((q) => new Vector3(q[0], q[1], q[2])), (): [number, number] => [0.009, 0.0045], chest, { cols: 6, up: new Vector3(0, 0, 1) });
    // a bedroll strapped across the top
    const rr = 0.043;
    const RC = new Vector3(C.x, top + rr * 0.72, C.z - hd * 0.3);
    ball(c.m('roll'), xf([RC.x, RC.y, RC.z], [0, 0, 90 * DEG], [rr, hw * 1.12, rr]), chest, {
      rows: 10,
      cols: 14,
      warp: (p) => {
        // a rolled blanket: a drum with flat, slightly dished ends
        const r = hyp(p.x, p.z) || 1e-6;
        const e = Math.min(1, r / 0.5);
        p.x *= e / r;
        p.z *= e / r;
        p.y = Math.sign(p.y) * Math.min(1, Math.abs(p.y) * 1.6) * (1 - 0.06 * (1 - e));
      },
    });
    for (const sgn of [1, -1]) {
      const ring: Vector3[] = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        ring.push(new Vector3(RC.x + sgn * hw * 0.52, RC.y + Math.cos(a) * (rr + 0.002), RC.z + Math.sin(a) * (rr + 0.002)));
      }
      sweep(c.m('strap'), ring, (): [number, number] => [0.0025, 0.008], chest, { closed: true, cols: 6, up: new Vector3(sgn, 0, 0) });
      box(c.m('trim'), xf([RC.x + sgn * hw * 0.52, RC.y + 0.01, RC.z - rr - 0.003], [0.2, 0, 0]), [0.022, 0.018, 0.005], chest);
      // the spiral of the roll, seen end on
      const sp: Vector3[] = [];
      for (let i = 0; i <= 14; i++) {
        const a = (i / 14) * TAU * 1.6;
        const r = rr * (0.2 + 0.62 * (i / 14));
        sp.push(new Vector3(RC.x + sgn * (hw * 1.12 * 0.985 + 0.001), RC.y + Math.cos(a) * r, RC.z + Math.sin(a) * r));
      }
      sweep(c.m('strap'), sp, 0.0022, chest, { cols: 4, caps: true });
    }
    // compression straps across the lower pocket, each with a buckle
    for (const sgn of [1, -1]) {
      const pts: Pt[] = [];
      for (let i = 0; i <= 8; i++) {
        _p.set(sgn * 0.42, lerp(0.75, -0.95, i / 8), -1).normalize();
        pocket(_p);
        _p.applyMatrix4(PM);
        pts.push({ p: _p.clone(), n: new Vector3(0, i === 0 ? 0.6 : i === 8 ? -0.6 : 0, -1).normalize() });
      }
      pts.unshift({ p: pts[0].p.clone().add(new Vector3(0, 0.05, 0.018)), n: new Vector3(0, 0.3, -1).normalize() });
      ribbon(c.m('strap'), pts, 0.009, 0.003, chest);
      buckle(c.m('trim'), pts[3], new Vector3(0, 1, 0), 0.012, 0.009, chest);
    }

    // shoulder straps: padded over the shoulder, webbing back under the arm
    const gap = topGap(c) + (c.has('cape') ? 0.02 : 0.003);
    const sY = d.shoulderY;
    const keys = [[-66, -0.06], [-55, -0.004], [-24, 0.046], [22, 0.05], [52, 0.0], [64, -0.08], [61, -0.16], [42, -0.235], [10, -0.29], [-28, -0.33], [-54, -0.345]];
    const path = smooth(keys, 3);
    const skin = torsoSkin(c);
    for (const sgn of [1, -1]) {
      const pts = path.map(([th, dy]) => onTorso(c, sgn > 0 ? th * DEG : Math.PI - th * DEG, sY + dy, gap));
      // both ends leave the body for the pack
      pts[0].p.z = Math.min(pts[0].p.z, -z0 + 0.004);
      pts[pts.length - 1].p.z = Math.min(pts[pts.length - 1].p.z, -z0 + 0.004);
      const pad = (f: number) => 1 - smoothstep(0.5, 0.58, f);
      ribbon(c.m('strap'), pts, (f) => lerp(0.0105, 0.021, pad(f)), (f) => lerp(0.0035, 0.009, pad(f) * smoothstep(0, 0.08, f)), skin);
      const i = Math.round(pts.length * 0.6);
      buckle(c.m('trim'), pts[i], pts[i + 1].p.clone().sub(pts[i - 1].p).normalize(), 0.014, 0.009, c.rigid('Chest'));
    }
    // sternum strap
    const st: Pt[] = [];
    for (let i = 0; i <= 8; i++) st.push(onTorso(c, lerp(63, 117, i / 8) * DEG, sY - 0.105, gap + 0.008));
    ribbon(c.m('strap'), st, 0.0075, 0.003, c.rigid('Chest'));
    box(c.m('trim'), new Matrix4().makeBasis(new Vector3(1, 0, 0), new Vector3(0, 1, 0), st[4].n).setPosition(st[4].p.clone().addScaledVector(st[4].n, 0.003)), [0.026, 0.02, 0.007], c.rigid('Chest'));
  },
});

registerPart({
  id: 'quiver',
  slot: 'back',
  ...filed('prehistoric ancient medieval renaissance'),
  label: 'Quiver',
  channels: {
    main: { label: 'Leather', color: '#6b4426', kind: 'leather' },
    trim: { label: 'Bands', color: '#4a2d18', kind: 'leather' },
    strap: { label: 'Strap', color: '#3d2716', kind: 'leather' },
    buckle: { label: 'Buckle', color: '#b08d57', kind: 'metal' },
    shaft: { label: 'Shafts', color: '#c9a875' },
    fletching: { label: 'Fletching', color: '#e8e2d2' },
  },
  build(c) {
    const chest = c.rigid('Chest');
    baldric(c, 'strap', 'buckle');
    const M = slung(c, 0.044, 0.05, 38 * DEG, 0.01).multiply(xf([0, 0, 0], [0.06, 0, 0]));
    const flat = M.clone().multiply(xf([0, 0, 0], [0, 0, 0], [1, 1, 0.82]));
    const r = (y: number) => lerp(0.036, 0.047, (y + 0.26) / 0.5);
    // body with a rolled mouth; the profile turns back down inside so it reads as hollow
    lathe(
      c.m('main'),
      [[0, -0.262], [0.026, -0.262], [0.034, -0.254], [r(-0.2), -0.2], [r(0), 0], [r(0.2), 0.2], [0.05, 0.228], [0.052, 0.24], [0.049, 0.25], [0.043, 0.25], [0.041, 0.2], [0.039, 0.1]],
      flat,
      chest,
      { cols: 16 },
    );
    // stitched bands and a toe cap
    for (const y of [0.15, -0.1]) lathe(c.m('trim'), [[r(y) + 0.0005, y - 0.017], [r(y) + 0.0035, y - 0.012], [r(y) + 0.0035, y + 0.012], [r(y) + 0.0005, y + 0.017]], flat, chest, { cols: 16 });
    lathe(c.m('trim'), [[0, -0.268], [0.028, -0.267], [0.037, -0.256], [0.039, -0.225], [0.037, -0.218]], flat, chest, { cols: 16 });
    // seam down the outside
    sweep(c.m('trim'), [-0.21, -0.1, 0.02, 0.13].map((y) => new Vector3(0, y, -(r(y) * 0.82 + 0.001)).applyMatrix4(M)), 0.0028, chest, { cols: 4 });
    // arrows: shaft, nock and three vanes each
    const spots = [[0.012, 0.012, 0.05], [-0.016, 0.006, 0.02], [0.002, -0.016, 0.065], [0.02, -0.01, 0.0], [-0.008, 0.02, 0.085], [-0.022, -0.014, 0.04]];
    spots.forEach(([x, z, up], i) => {
      const lean = xf([x, 0, z], [z * 2.2, 0, -x * 2.2]);
      const A = M.clone().multiply(lean);
      const topY = 0.4 + up;
      cyl(c.m('shaft'), A.clone().multiply(xf([0, topY - 0.19, 0])), 0.0034, 0.0034, 0.38, chest, 6);
      cyl(c.m('fletching'), A.clone().multiply(xf([0, topY + 0.006, 0])), 0.0042, 0.0042, 0.014, chest, 6);
      for (let v = 0; v < 3; v++) {
        // each vane: a swept-back blade standing off the shaft
        const V = A.clone().multiply(xf([0, topY - 0.05, 0], [0, (v / 3) * TAU + i * 0.7, 0]));
        sheet(
          c.m('fletching'),
          3,
          1,
          (u, w, out) => {
            const h = 0.014 * Math.sin(Math.PI * Math.pow(w, 0.7)) * (0.35 + 0.65 * w) * 1.25;
            out.set(0.0034 + u * h, lerp(0.04, -0.04, w), 0).applyMatrix4(V);
          },
          () => chest,
          new Vector3(0, 0, 1).transformDirection(V),
        );
        sheet(
          c.m('fletching'),
          3,
          1,
          (u, w, out) => {
            const h = 0.014 * Math.sin(Math.PI * Math.pow(w, 0.7)) * (0.35 + 0.65 * w) * 1.25;
            out.set(0.0034 + u * h, lerp(0.04, -0.04, w), 0).applyMatrix4(V);
          },
          () => chest,
          new Vector3(0, 0, -1).transformDirection(V),
        );
      }
    });
  },
});

/** One wing: layered rows of feathers hanging from an arched leading edge. */
export function wing(c: Ctx, sgn: number, z0: number, k: number): void {
  const d = c.d;
  const chest = c.rigid('Chest');
  const sY = d.shoulderY;
  // leading edge: out of the shoulder blade, up to the wrist, down along the primaries
  const edge = smooth(
    [
      [0.045, sY - 0.08, -z0],
      [0.15 * k, sY + 0.1, -z0 - 0.055],
      [0.31 * k, sY + 0.2, -z0 - 0.1],
      [0.44 * k, sY + 0.1, -z0 - 0.115],
      [0.51 * k, sY - 0.14, -z0 - 0.105],
      [0.53 * k, sY - 0.4, -z0 - 0.085],
    ],
    6,
  );
  const E = edge.length - 1;
  const lead = (u: number, out: Vector3): Vector3 => {
    const f = clamp(u, 0, 1) * E;
    const i = Math.min(E - 1, Math.floor(f));
    const a = edge[i];
    const b = edge[i + 1];
    return out.set(sgn * lerp(a[0], b[0], f - i), lerp(a[1], b[1], f - i), lerp(a[2], b[2], f - i));
  };
  // feathers hang down and fan a little outwards; the longest grow from the wrist
  const dirX = (u: number) => lerp(-0.08, 0.3, smoothstep(0, 0.55, u)) - 0.16 * smoothstep(0.6, 1, u);
  const length = (u: number) => lerp(0.4, 0.74, smoothstep(0, 0.45, u)) * (1 - 0.55 * smoothstep(0.55, 1, u) ** 1.5);
  const layer = (channel: string, feathers: number, share: number, lift: number, rows: number, per: number, outer: boolean, u0 = 0, u1 = 1): void => {
    sheet(
      c.m(channel),
      rows,
      feathers * per,
      (uu, v, out) => {
        const u = lerp(u0, u1, uu);
        const s = (uu * feathers) % 1;
        const q = 2 * (uu * feathers >= feathers ? 1 : s) - 1;
        const round = Math.sqrt(Math.max(0, 1 - q * q));
        lead(u, out);
        const len = length(u) * share * (1 - 0.16 * (1 - round) * v * v);
        const dx = dirX(u);
        out.x += sgn * dx * len * v;
        out.y -= len * v * Math.sqrt(Math.max(0.2, 1 - dx * dx));
        // the wing is cupped, and every feather is a shallow barrel of its own
        out.z += -lift - 0.03 * Math.sin(Math.PI * v) * share - (outer ? 0.007 * round * (0.3 + 0.7 * v) : -0.004);
        out.z += 0.05 * v * v * smoothstep(0.5, 1, u);
      },
      () => chest,
      new Vector3(0, 0.15, outer ? -1 : 1),
    );
  };
  layer('tips', 12, 1, 0, 5, 4, true);
  layer('main', 9, 0.56, 0.01, 3, 4, true, 0, 0.93);
  layer('main', 7, 0.3, 0.019, 2, 4, true, 0, 0.86);
  layer('tips', 12, 1, 0, 4, 2, false);
  // the arm of the wing along the leading edge
  const arm: Vector3[] = [];
  for (let i = 0; i <= 12; i++) arm.push(lead(i / 12, new Vector3()).add(new Vector3(0, 0.004, -0.004)));
  sweep(c.m('main'), arm, (f) => lerp(0.02, 0.008, f), chest, { caps: true, cols: 7 });
}

registerPart({
  id: 'wings',
  slot: 'back',
  ...filed('medieval-machine fantasy'),
  label: 'Wings',
  channels: { main: { label: 'Coverts', color: '#f3efe6' }, tips: { label: 'Flight feathers', color: '#d9d2c3' } },
  build(c) {
    const z0 = stand(c) - 0.01;
    const k = backScale(c);
    wing(c, 1, z0, k);
    wing(c, -1, z0, k);
  },
});

registerPart({
  id: 'sword',
  slot: 'back',
  ...filed('ancient medieval renaissance wasteland'),
  label: 'Sheathed sword',
  keeps: { backR: 'sword' },
  channels: {
    main: { label: 'Scabbard', color: '#3a2a20', kind: 'leather' },
    trim: { label: 'Fittings', color: '#b9bdc4', kind: 'metal' },
    grip: { label: 'Grip', color: '#2b1c14', kind: 'leather' },
    strap: { label: 'Strap', color: '#3d2716', kind: 'leather' },
  },
  build(c) {
    // the scabbard and its sword are on a bone of their own, which a draw tips over the shoulder; the baldric stays on the body
    const chest = c.rigid('BackGear');
    baldric(c, 'strap', 'trim');
    const M = slung(c, 0.02, 0.05, 36 * DEG, 0.01);
    const blade = M.clone().multiply(xf([0, 0, 0], [0, 0, 0], [1, 1, 0.38]));
    // No arm is long enough to pull a blade this long all the way out behind the shoulder. So only the lower part is a
    // closed scabbard, a cup for the point; above its rim the face away from the back is open, a tray the blade lies in,
    // slides up along and is lifted out of.
    const cup = BACK_CUP, face: [number, number] = [-35 * DEG, 215 * DEG];
    // the cup is as wide where the blade is widest as at its rim, and its tip is one ring: thinned for a game build its wall is a straight line from rim to tip, which must not cut the blade's edge
    lathe(c.m('main'), [[0, -0.47], [0.019, -0.44], [0.0262, -0.3], [0.027, cup], [0.0248, cup], [0, cup - 0.006]], blade, chest, { cols: 12 });
    lathe(c.m('main'), [[0.027, cup], [0.029, 0.275], [0.0265, 0.275], [0.0248, cup]], blade, chest, { cols: 10, arc: face });
    // the tray's two edges, rolled
    for (const a of face) sweep(c.m('main'), [[cup, 0.026], [0.275, 0.0278]].map(([y, r]) => new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(blade)), 0.0026, chest, { cols: 4, caps: true });
    sweep(c.m('main'), [-0.4, -0.3, cup - 0.04].map((y) => new Vector3(0, y, -0.0105).applyMatrix4(M)), 0.002, chest, { cols: 4 });
    // fittings: a band round the cup's rim, and two that clasp the tray from behind (the throat and the one below it), open where the blade leaves; the tip (chape)
    lathe(c.m('trim'), [[0.0266, cup - 0.036], [0.0292, cup - 0.033], [0.0292, cup - 0.004], [0.0276, cup]], blade, chest, { cols: 12 });
    lathe(c.m('trim'), [[0.03, 0.2], [0.0325, 0.204], [0.0325, 0.276], [0.031, 0.282], [0.0285, 0.282], [0.027, 0.277], [0.0265, 0.24]], blade, chest, { cols: 10, arc: face });
    lathe(c.m('trim'), [[0, -0.492], [0.006, -0.49], [0.008, -0.482], [0.0125, -0.474], [0.0215, -0.44], [0.0255, -0.37], [0.0235, -0.366]], blade, chest, { cols: 12 });
    lathe(c.m('trim'), [[0.0285, 0.04], [0.0305, 0.043], [0.0305, 0.067], [0.0285, 0.07]], blade, chest, { cols: 10, arc: face });
    // the baldric's hanger rings
    for (const y of [0.24, 0.055]) {
      const ring: Vector3[] = [];
      for (let i = 0; i < 8; i++) ring.push(new Vector3(0.034 + 0.008 * Math.cos((i / 8) * TAU), y + 0.008 * Math.sin((i / 8) * TAU), 0).applyMatrix4(M));
      sweep(c.m('trim'), ring, 0.0022, chest, { closed: true, cols: 4 });
    }
    // the sword is the thing kept here, its hilt over the right shoulder for the right hand
    const dir = (x: number, y: number) => new Vector3(x, y, 0).transformDirection(M);
    // free once the point is over the cup's rim: from there it is lifted out of the tray
    c.keep('backR', { bone: 'BackGear', at: new Vector3(0, 0.3625, 0).applyMatrix4(M), y: dir(0, -1), z: dir(-1, 0), pull: [0, -(cup + 0.445 + 0.015), 0] }, () => {
      // crossguard: a bar that swells at the centre and droops at the tips
      const guard: Vector3[] = [];
      for (let i = 0; i <= 10; i++) {
        const x = lerp(-0.105, 0.105, i / 10);
        guard.push(new Vector3(x, 0.297 - 0.02 * Math.pow(Math.abs(x) / 0.105, 2.2), 0).applyMatrix4(M));
      }
      sweep(c.m('trim'), guard, (f): [number, number] => [0.0075 + 0.004 * Math.exp(-Math.pow((f - 0.5) * 9, 2)), 0.0065 + 0.004 * Math.exp(-Math.pow((f - 0.5) * 9, 2))], chest, { caps: true, cols: 7 });
      for (const sx of [-1, 1]) ball(c.m('trim'), M.clone().multiply(xf([sx * 0.107, 0.277, 0], [0, 0, 0], [0.0105, 0.0105, 0.0095])), chest, { rows: 5, cols: 8 });
      // grip bound in cord, and a wheel pommel
      const wrap: [number, number][] = [[0.011, 0.305]];
      for (let i = 0; i <= 14; i++) {
        const y = lerp(0.31, 0.415, i / 14);
        const swell = 0.0128 + 0.0022 * Math.sin((Math.PI * i) / 14);
        wrap.push([swell + (i % 2 ? 0.0011 : 0), y]);
      }
      wrap.push([0.0105, 0.42]);
      lathe(c.m('grip'), wrap, M.clone().multiply(xf([0, 0, 0], [0, 0, 0], [1, 1, 0.8])), chest, { cols: 10 });
      lathe(c.m('trim'), [[0.012, 0.416], [0.0135, 0.419], [0.0135, 0.424], [0.011, 0.427]], M, chest, { cols: 10 });
      lathe(
        c.m('trim'),
        [[0, -0.011], [0.008, -0.011], [0.0105, -0.007], [0.019, -0.007], [0.023, -0.004], [0.023, 0.004], [0.019, 0.007], [0.0105, 0.007], [0.008, 0.011], [0, 0.011]],
        M.clone().multiply(xf([0, 0.448, 0], [90 * DEG, 0, 0])),
        chest,
        { cols: 14 },
      );
      ball(c.m('trim'), M.clone().multiply(xf([0, 0.474, 0], [0, 0, 0], [0.005, 0.005, 0.005])), chest, { rows: 4, cols: 6 });
      // the blade lies in the open tray, so it is there whether the sword is worn or in a hand: a diamond section
      const taper = [1, 0.96, 0.86, 0.08];
      sweep(c.m('trim'), [0.292, 0.05, -0.3, -0.445].map((y) => new Vector3(0, y, 0).applyMatrix4(M)), (f): [number, number] => [0.0235 * taper[Math.round(f * 3)], 0.0052 - 0.002 * f], chest, { caps: true, cols: 4, up: dir(1, 0) });
    });
  },
});

registerPart({
  id: 'shield',
  slot: 'back',
  ...filed('ancient | medieval europe norse'),
  label: 'Round shield',
  keeps: { backL: 'shield' },
  channels: {
    main: { label: 'Face', color: '#2f4f7a' },
    accent: { label: 'Quarters', color: '#d9c27a' },
    rim: { label: 'Rim & boss', color: '#9a9da3', kind: 'metal' },
    back: { label: 'Boards', color: '#7a5a3a' },
    strap: { label: 'Straps', color: '#3d2716', kind: 'leather' },
  },
  build(c) {
    baldric(c, 'strap', 'rim', 0.017);
    const R = 0.255 * Math.min(1.15, backScale(c));
    // +Y of the lathe points away from the body; the shield leans with the strap, and stands off the back by the hand that goes to its bar
    const M = xf([0.02, c.d.chestY - 0.07, -(stand(c) + 0.042)], [-90 * DEG, 0, 0]).multiply(xf([0, 0, 0], [0, 12 * DEG, 0]));
    c.keep('backL', { bone: 'BackGear', at: new Vector3(0, -0.028, 0).applyMatrix4(M), y: new Vector3(0, 0, -1).transformDirection(M), z: new Vector3(0, 1, 0).transformDirection(M), pull: [0, 0, 0.09] }, () => {
      const chest = c.rigid('BackGear');
      const face = (r: number) => 0.008 + 0.036 * (1 - (r / R) * (r / R));
      const steps = [0.2, 0.38, 0.56, 0.72, 0.86, 0.94];
      // boards behind, painted face in front
      lathe(c.m('back'), [[0, face(0) - 0.012] as [number, number], ...steps.map((f) => [f * R, face(f * R) - 0.012] as [number, number])], M, chest, { cols: 28 });
      lathe(c.m('main'), [...steps.slice().reverse().map((f) => [f * R, face(f * R)] as [number, number]), [0.05, face(0.05)] as [number, number]], M, chest, { cols: 28 });
      for (const a of [0, 180]) {
        lathe(c.m('accent'), [[0.925 * R, face(0.925 * R) + 0.0012], ...[0.72, 0.5, 0.3].map((f) => [f * R, face(f * R) + 0.0012] as [number, number]), [0.062, face(0.062) + 0.0012]], M, chest, { cols: 8, arc: [a * DEG, (a + 90) * DEG] });
      }
      // iron rim, riveted through
      const yo = face(0.93 * R);
      lathe(c.m('rim'), [[0.92 * R, yo - 0.0135], [0.97 * R, yo - 0.016], [R + 0.004, yo - 0.011], [R + 0.005, yo - 0.004], [R + 0.002, yo + 0.002], [0.97 * R, yo + 0.004], [0.925 * R, yo + 0.0035], [0.925 * R, yo]], M, chest, { cols: 28 });
      for (let i = 0; i < 12; i++) {
        const a = ((i + 0.5) / 12) * TAU;
        ball(c.m('rim'), M.clone().multiply(xf([Math.cos(a) * 0.958 * R, yo + 0.004, Math.sin(a) * 0.958 * R], [0, 0, 0], [0.006, 0.0035, 0.006])), chest, { rows: 4, cols: 6 });
      }
      // boss: a flanged dome over the grip
      const y0 = face(0.06);
      lathe(c.m('rim'), [[0.072, y0 - 0.002], [0.074, y0 + 0.004], [0.058, y0 + 0.006], [0.054, y0 + 0.012], [0.05, y0 + 0.03], [0.038, y0 + 0.046], [0.02, y0 + 0.055], [0, y0 + 0.058]], M, chest, { cols: 16 });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + 0.6;
        ball(c.m('rim'), M.clone().multiply(xf([Math.cos(a) * 0.066, y0 + 0.006, Math.sin(a) * 0.066], [0, 0, 0], [0.0045, 0.003, 0.0045])), chest, { rows: 4, cols: 6 });
      }
      // arm straps on the inside
      for (const x of [-0.07, 0.085]) {
        const pts: Vector3[] = [];
        for (let i = 0; i <= 6; i++) {
          const u = i / 6;
          const z = lerp(-0.075, 0.075, u);
          pts.push(new Vector3(x, face(hyp(x, z)) - 0.013 - 0.012 * Math.sin(Math.PI * u), z).applyMatrix4(M));
        }
        sweep(c.m('strap'), pts, (): [number, number] => [0.012, 0.0028], chest, { cols: 6, caps: true, up: new Vector3(1, 0, 0) });
      }
      // and the bar behind the boss, which the fist goes round
      sweep(c.m('back'), [[face(0.1) - 0.014, 0.1], [-0.026, 0.062], [-0.028, 0], [-0.026, -0.062], [face(0.1) - 0.014, -0.1]].map(([y, z]) => new Vector3(0, y, z).applyMatrix4(M)), 0.0115, chest, { cols: 6, caps: true });
    });
  },
});
