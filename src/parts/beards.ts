import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { BONE_COUNT, BONE_INDEX, Skin } from '../core/bones';
import { DEG, lerp, smoothstep } from '../core/math';
import { ball } from '../core/prims';
import { curve } from '../anim/pose';
import { ChannelDef, Ctx, registerPart } from './types';
import { fromFront, stand, T } from './hair';
import { topLayer } from './util';

const FRONT = 90 * DEG;
const BEARD: Record<string, ChannelDef> = { main: { label: 'Hair', color: '@hair', kind: 'hair' } };
const _p = new Vector3();
const _n = new Vector3();

/** Two lobes under the nose. `droop` pulls the ends down, `size` thickens it, `curl` flicks the tips up. */
function moustache(c: Ctx, size = 1, droop = 1, width = 21, curl = 0): void {
  const head = c.t.head;
  const hs = c.d.hs;
  const pts: Vector3[] = [];
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1;
    const au = Math.abs(u);
    // on the upper lip (the styles are drawn in reference head t: see hair.ts)
    const t = T(c, 0.27 - 0.04 * droop * au * au + curl * 0.07 * smoothstep(0.7, 1, au));
    head.surf(t, FRONT + u * width * DEG, _p, _n);
    pts.push(_p.clone().addScaledVector(_n, (0.0035 + 0.0015 * size) * hs));
  }
  sweep(
    c.m('main'),
    pts,
    (f) => {
      const au = Math.abs(f * 2 - 1);
      const w = (0.55 + 0.45 * smoothstep(0, 0.3, au)) * (1 - 0.6 * smoothstep(0.45, 1, au));
      return [0.0042 * hs * size * w, 0.0072 * hs * size * w];
    },
    c.rigid('Head'),
    { caps: true, cols: 8, up: new Vector3(0, 0, 1) },
  );
}

/**
 * Beard hugging the jaw. `top` is the upper edge (head t) by degrees from the
 * front; it thins out to nothing at its edges so it blends into the cheeks.
 */
function jawBeard(c: Ctx, top: (a: number) => number, thick: number, reach = 98, chin = 0.012): void {
  const hs = c.d.hs;
  c.loft('main', 'head', {
    from: 0,
    to: (th) => T(c, top(fromFront(th))),
    theta: [FRONT - reach * DEG, FRONT + reach * DEG],
    rows: 12,
    cols: 56,
    offset: (k, th) => {
      const a = fromFront(th);
      const edge = (1 - smoothstep(0.62, 1, k)) * (1 - smoothstep(reach - 22, reach, a));
      // the chin and the mound round the mouth stand proud of the head's own surface
      const relief = 0.0045 * (1 - smoothstep(18, 50, a));
      return (0.0015 + relief + (thick + chin * (1 - smoothstep(0, 55, a)) * (1 - k)) * edge) * hs;
    },
  });
}

// under the lip, up round the corners of the mouth to meet the moustache, then along the cheek to the sideburn
const FULL_TOP = curve([[0, 0.152], [14, 0.156], [22, 0.18], [30, 0.232], [42, 0.285], [58, 0.345], [78, 0.43], [98, 0.44]]);

registerPart({
  id: 'moustache',
  slot: 'beard',
  label: 'Moustache',
  channels: BEARD,
  build: (c) => moustache(c, 1.15, 1, 22),
});

registerPart({
  id: 'goatee',
  slot: 'beard',
  label: 'Goatee',
  channels: BEARD,
  build(c) {
    const hs = c.d.hs;
    moustache(c, 0.95, 1.5, 20);
    jawBeard(c, (a) => 0.16 - 0.1 * smoothstep(8, 34, a), 0.01, 36, 0.01);
    // the tuft
    c.t.head.surf(T(c, 0.02), FRONT, _p, _n);
    ball(c.m('main'), stand(_p.clone().add(new Vector3(0, -0.008 * hs, 0.006 * hs)), new Vector3(0, 1, 0.25), [0.021 * hs, 0.03 * hs, 0.019 * hs]), c.rigid('Head'), {
      rows: 8,
      cols: 12,
      warp: (p) => {
        if (p.y < 0) {
          p.x *= 1 + p.y * 0.6;
          p.z *= 1 + p.y * 0.6;
        }
      },
    });
  },
});

registerPart({
  id: 'full',
  slot: 'beard',
  label: 'Full beard',
  channels: BEARD,
  build(c) {
    moustache(c, 1.1, 1.2, 22);
    jawBeard(c, FULL_TOP, 0.014);
  },
});

const _skin = new Float32Array(BONE_COUNT);

registerPart({
  id: 'long',
  slot: 'beard',
  label: 'Long beard',
  channels: BEARD,
  build(c) {
    const d = c.d;
    const hs = d.hs;
    const torso = c.t.torso;
    moustache(c, 1.2, 1.8, 23);
    jawBeard(c, FULL_TOP, 0.017, 98, 0.018);
    // the long part rests on the chest, in front of whatever is worn there
    const chin = d.chinY;
    const ys = [0.035, -0.01, -0.06, -0.12, -0.18, -0.235].map((v) => chin + v * hs);
    // it starts on the front of the chin and falls from there
    c.t.head.surf(c.t.head.tOf(ys[0]), FRONT, _p, _n);
    const chinZ = _p.z;
    let z = chinZ - 0.012 * hs;
    const pts = ys.map((y, i) => {
      if (i > 0) {
        const tt = torso.tOf(y);
        const front = tt < torso.m('neckBase') ? torso.pos(tt, FRONT, _p).z + topLayer(c) + [0, 0.02, 0.03, 0.03, 0.026, 0.02][i] * hs : 0;
        z = Math.max(chinZ - [0.012, 0.004, 0.006, 0.014, 0.026, 0.04][i] * hs, front);
      }
      return new Vector3(0, y, z);
    });
    sweep(
      c.m('main'),
      pts,
      (f) => {
        const w = Math.sin(Math.PI * Math.pow(lerp(0.12, 1, f), 0.75));
        return [(0.012 + 0.026 * w) * hs, (0.014 + 0.058 * w * (1 - 0.35 * f)) * hs];
      },
      (p) => {
        const hd = smoothstep(d.neckY - 0.01, chin + 0.01, p.y);
        _skin.fill(0);
        _skin[BONE_INDEX.Head] = 0.35 + 0.65 * hd;
        _skin[BONE_INDEX.Chest] = 0.65 * (1 - hd);
        return _skin as Skin;
      },
      { caps: true, cols: 12, up: new Vector3(0, 0, 1) },
    );
  },
});

registerPart({
  id: 'chops',
  slot: 'beard',
  label: 'Mutton chops',
  channels: BEARD,
  build(c) {
    const hs = c.d.hs;
    moustache(c, 1.1, 1.3, 26);
    const lo = curve([[24, 0.2], [44, 0.1], [60, 0.07], [96, 0.12]]);
    const hi = curve([[24, 0.27], [44, 0.33], [70, 0.42], [96, 0.46]]);
    for (const sgn of [1, -1]) {
      c.loft('main', 'head', {
        from: (th) => T(c, lo(fromFront(th))),
        to: (th) => T(c, hi(fromFront(th))),
        theta: sgn > 0 ? [FRONT - 96 * DEG, FRONT - 24 * DEG] : [FRONT + 24 * DEG, FRONT + 96 * DEG],
        rows: 7,
        cols: 12,
        offset: (k, th) => {
          const a = fromFront(th);
          const edge = Math.sin(Math.PI * k) ** 0.6 * smoothstep(24, 36, a) * (1 - smoothstep(84, 96, a));
          return (0.003 + 0.014 * edge) * hs;
        },
      });
    }
  },
});
