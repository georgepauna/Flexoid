import { CatmullRomCurve3, Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG } from '../core/math';
import { ball, facing } from '../core/prims';
import { faceInfo } from '../body/body';
import type { FlexoidConfig } from '../config';
import { registerPart } from './types';
import { BACK, FRONT, overCloth } from './util';
import { topGap } from './capes';
import { hairOffsetAt, onHead } from './hair';
import { filed } from './worlds';

/**
 * What other peoples have and people do not: tusks, horns, a tail. They are worn like anything else (a slot each), so a
 * body stays a body and one with horns can be anybody. Colours follow the skin where it is skin. (Pointed ears are a
 * slider of the body, `earPoint`; wings are in `historic.ts`.)
 */

const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0);

/** A smooth line through a few points. */
const along = (pts: Vector3[], n: number): Vector3[] => new CatmullRomCurve3(pts).getPoints(n);

registerPart({
  id: 'tusks',
  slot: 'marks',
  ...filed('prehistoric-wasteland fantasy'),
  label: 'Tusks',
  about: 'Two teeth of the lower jaw that never stopped growing: they stand up over the upper lip from the corners of the mouth, thick at the root, yellow with age, one of them ringed with bronze where it once split. Nobody who has them thinks anything of it.',
  walks: ['guard', 'labourer', 'rogue', 'traveller', 'townsfolk', 'gentry', 'learned', 'performer'],
  channels: { main: { label: 'Tusks', color: '#e8dcb8', kind: 'plastic' }, ring: { label: 'Ring', color: '#b08a45', kind: 'metal' } },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head'), m = faceInfo(c).mouth, head = c.t.head, p = new Vector3(), n = new Vector3();
    for (const s of [1, -1]) {
      // out of the lower lip, forward and up along the cheek
      const th = FRONT - s * 0.3, at = (dy: number, out: number, dx = 0) => { head.surf(head.tOf(m.y + dy * hs), th - s * dx, p, n); return p.clone().addScaledVector(n, out * hs); }, stub = c.torn && s < 0;
      const pts = along([at(-0.012, -0.004), at(-0.006, 0.0075), at(0.012, 0.0105, 0.05), at(0.03, 0.0085, 0.09), at(0.044, 0.0065, 0.1)], 12).slice(0, stub ? 6 : 13);
      sweep(c.m('main'), pts, (f) => (stub ? 0.0088 - 0.002 * f : 0.0088 * Math.pow(1 - f, 0.62) + 0.0012) * hs, hd, { cols: 9, caps: true });
      if (s > 0 && !c.ragged) { const d = pts[6].clone().sub(pts[4]).normalize(); ball(c.m('ring'), facing(pts[5], d, [0.0098 * hs, 0.0098 * hs, 0.0038 * hs]), hd, { rows: 4, cols: 11 }); }
    }
  },
});

registerPart({
  id: 'horns',
  slot: 'hat',
  ...filed('prehistoric-wasteland fantasy horror'),
  label: 'Horns',
  about: 'A pair of ridged horns that rise from the temples through the hair, sweep back over the head and turn up again at the points. They are sharpened by some, gilded by others, and hell to get a jersey over.',
  walks: ['guard', 'labourer', 'rogue', 'traveller', 'townsfolk', 'gentry', 'learned', 'performer'],
  channels: { main: { label: 'Horn', color: '#4a3b30', kind: 'plastic' }, tip: { label: 'Tips', color: '#1f1a17', kind: 'plastic' }, ridge: { label: 'Ridges', color: '#6a5848', kind: 'plastic' } },
  hat: { hair: 'keep' },
  build(c) {
    const hs = c.d.hs, hd = c.rigid('Head');
    for (const s of [1, -1]) {
      const t = 0.87, th = FRONT - s * 52 * DEG, root = onHead(c, t, th, 0.001), over = hairOffsetAt(c, t, th), V = (x: number, y: number, z: number) => root.p.clone().add(new Vector3(s * x * hs, y * hs, z * hs)), broken = c.torn && s < 0;
      const all = along([V(-0.004, -0.006, -0.002), V(0.01, 0.026 + over / hs, 0.008), V(0.032, 0.07, -0.012), V(0.05, 0.1, -0.058), V(0.06, 0.114, -0.11), V(0.068, 0.142, -0.148), V(0.074, 0.184, -0.162)], 24), n = all.length, r = (f: number) => (0.0205 * Math.pow(1 - f, 0.72) + 0.0016) * hs, cut = broken ? 13 : n, tip = 17;
      const end = broken ? 12 : tip + 1;
      sweep(c.m('main'), all.slice(0, end + 1), (f) => r((f * end) / (n - 1)), hd, { cols: 10, caps: true });
      if (!broken) sweep(c.m('tip'), all.slice(tip), (f) => r((tip + f * (n - 1 - tip)) / (n - 1)) + 0.0008 * (1 - f) * hs, hd, { cols: 9, caps: true });
      // rings of growth, closer together towards the root
      for (const f of [0.14, 0.24, 0.35, 0.47, 0.6]) { const g = f * (n - 1), i = Math.floor(g); if (i + 1 >= cut || (c.ragged && f === 0.35)) continue; const p = all[i].clone().lerp(all[i + 1], g - i), d = all[i + 1].clone().sub(all[i]).normalize(), q = r(f) * 1.13; ball(c.m('ridge'), facing(p, d, [q, q, 0.0052 * hs]), hd, { rows: 4, cols: 12 }); }
    }
  },
});

registerPart({
  id: 'tail',
  slot: 'back',
  ...filed('prehistoric-wasteland fantasy horror'),
  label: 'Tail',
  about: 'A long supple tail in the colour of the skin, out over the belt behind, down to the knee and up again in a hook to a tuft: it says what its owner would rather not, and it has a stool of its own in every tavern that wants the custom.',
  walks: ['guard', 'labourer', 'rogue', 'traveller', 'townsfolk', 'gentry', 'learned', 'performer'],
  channels: { main: { label: 'Tail', color: '@skin', kind: 'cloth' }, tuft: { label: 'Tuft', color: '@hair', kind: 'hair' }, ring: { label: 'Rings', color: '#b08a45', kind: 'metal' } },
  build(c) {
    const d = c.d, t = c.t.torso, hips = c.rigid('Hips'), y0 = d.hipY + 0.075, p = new Vector3(), n = new Vector3(), k = d.hipY / 0.93;
    t.surf(t.tOf(y0), BACK, p, n);
    const z0 = p.z, g = topGap(c), V = (x: number, y: number, z: number) => new Vector3(x * k, y0 + y * k, z0 - z * k);
    // out over whatever is worn, clear of a skirt that swings behind
    const way = [V(0, 0.0, -0.02), V(0, 0.006, g + 0.03), V(0.004, -0.03, g + 0.09), V(0.014, -0.13, g + 0.145), V(0.022, -0.245, g + 0.2), V(0.014, -0.335, g + 0.29), V(-0.014, -0.35, g + 0.39), V(-0.045, -0.28, g + 0.465), V(-0.06, -0.165, g + 0.485), V(-0.05, -0.06, g + 0.445)];
    // (over a skirt or a robe: clear of its cloth by a hand, and what follows as far out again)
    const cloth = overCloth(c);
    let off = 0;
    if (cloth) for (const q of way.slice(2)) { off = Math.max(off, q.z - cloth(BACK, q.y).p.z + 0.075); q.z -= off; }
    const pts = along(way, 34).slice(0, c.torn ? 26 : 35), N = pts.length - 1;
    sweep(c.m('main'), pts, (f) => (0.0235 * Math.pow(1 - 0.72 * f, 1.1) + 0.001) * k, hips, { cols: 11, caps: true });
    const e = pts[N], dir = e.clone().sub(pts[N - 1]).normalize();
    if (!c.torn) for (const [a, w, l] of [[0, 0, 0.115], [1.2, 0.3, 0.09], [2.5, 0.32, 0.095], [3.8, 0.3, 0.085], [5.1, 0.32, 0.1]] as const) { const out = X.clone().multiplyScalar(Math.cos(a)).addScaledVector(new Vector3().crossVectors(dir, X).normalize(), Math.sin(a)), m = e.clone().addScaledVector(dir, l * 0.45 * k).addScaledVector(out, w * 0.075 * k), z = e.clone().addScaledVector(dir, l * k).addScaledVector(out, w * 0.05 * k).addScaledVector(Y, -0.008); sweep(c.m('tuft'), [e.clone().addScaledVector(dir, -0.02), m, z], (f) => (0.0058 + 0.0125 * Math.sin(Math.PI * Math.min(1, f * 1.15 + 0.08))) * (1 - 0.75 * f) * k, hips, { cols: 7, caps: true }); }
    if (!c.ragged) for (const f of [0.52, 0.57]) { const q = f * N, i = Math.floor(q), a = pts[i].clone().lerp(pts[i + 1], q - i), u = pts[i + 1].clone().sub(pts[i]).normalize(), r = (0.0235 * Math.pow(1 - 0.72 * f, 1.1) + 0.0036) * k; ball(c.m('ring'), facing(a, u, [r, r, 0.0068 * k]), hips, { rows: 4, cols: 12 }); }
  },
});

export const OTHERFOLK_PRESETS: Record<string, FlexoidConfig> = {
  // keeps the door of a house where nobody makes trouble twice
  Tuskdoorman: {
    features: 'heavy',
    build: 'heavy',
    age: 'adult',
    body: { height: 1.94, shoulders: 1.2, arms: 1.22, jaw: 1.2, earPoint: 0.5, noseSize: 1.25, hands: 1.15 },
    colors: { skin: '#83a06a', hair: '#1a1613', eyes: '#a8642a', mouth: '#5b3a35' },
    face: { brows: 'thick', mouth: 'neutral', lines: 'light' },
    parts: { hair: 'topknot', marks: 'tusks', top: { id: 'gambeson', colors: { main: '#6a3a30' } }, bottom: 'breeches', boots: 'tall', belt: 'heavy' },
  },
  // reads the stars for a living and other people's letters for pleasure
  Hornedseer: {
    features: 'long',
    frame: 'feminine',
    build: 'slight',
    age: 'adult',
    body: { height: 1.74, earPoint: 0.8 },
    colors: { skin: '#b5606a', hair: '#1c1420', eyes: '#e0b040', mouth: '#6a2430' },
    face: { brows: 'thin', eyes: 'narrow', mouth: 'smile', lashes: 'full' },
    parts: { hair: 'long', hat: 'horns', back: 'tail', top: { id: 'robe', colors: { main: '#2a2440', trim: '#c9a44e' } }, bottom: 'briefs', boots: 'elf', neck: 'necklace' },
  },
};
