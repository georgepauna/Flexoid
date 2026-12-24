import { carried, down, graze, QUADRUPED } from '../clips/quadruped';
import { stride } from '../gait';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { Kit, v3 } from '../kit';
import { buckle } from '../wear';
import { cells, edge, noise, strokes } from '../paint';
import type { QuadJoints, Skel, V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits } from '../types';
import { bones, build, Build, clip, combed, CURLED, DIG, Face, frameAt, fringe, fur, hands, hoop, jag, JUMP, lipLine, Make, Now, pad, plate, PROWL_CHANNELS, reach, remember, SCARED, SITTING, sliders, tidied, turned, UP } from '../prowlers';
import { Frame, frame, longer } from '../pouched';

/** Low, long and broad, elbows out, the belly all but on the ground: a mole at one end, a beaver at the other, and something else in front. One unit is 58 cm. */
const JOINTS: QuadJoints = {
  body: [0.158, 0], loin: [0.162, -0.1], hips: [0.146, -0.205], chest: [0.15, 0.1],
  neck: [[0.15, 0.168], [0.153, 0.203]], head: [0.156, 0.235], jaw: [0.146, 0.27], tail: [],
  fore: { x: 0.084, foot: 0.112, blade: [0.196, 0.135], shoulder: [0.142, 0.168], elbow: [0.1, 0.108], wrist: [0.034, 0.142], ball: [0.013, 0.172] },
  hind: { x: 0.08, foot: 0.106, hip: [0.132, -0.212], knee: [0.1, -0.142], hock: [0.028, -0.252], ball: [0.014, -0.196] },
};
const LOOK: Frame = { bands: [['Hips', -0.095, 0.014, 0.046, 0.06], ['Hips', -0.025, 0.054, 0.098, 0.104], ['Loin', 0, 0.062, 0.122, 0.124], ['Body', 0.02, 0.062, 0.122, 0.124], ['Chest', 0.03, 0.06, 0.108, 0.112], ['Chest', 0.115, 0.05, 0.08, 0.088]], neck: [[0.078, 0.056, 0.064], [0.07, 0.052, 0.056], [0.06, 0.05, 0.044]], leg: 0.8, muscle: 0.95 };
/** The paddle behind, against the hips [up, behind]. */
const TAIL: YZ[] = [[0.0, -0.1], [-0.014, -0.165], [-0.03, -0.232], [-0.046, -0.3], [-0.058, -0.37]];
const FACE: Face = {
  skull: [0.058, 0.043, 0.06], at: [0.03, 0.018], cheek: { at: [0.032, 0.006, 0.026], r: [0.036, 0.036, 0.044] }, brow: 0.45, base: 0.062, long: 0.128,
  muzzle: [[-0.26, 0.013, 0.035, 0.022, 0.016], [0.06, 0.0085, 0.036, 0.0145, 0.0108], [0.4, 0.0045, 0.0535, 0.0092, 0.009], [0.76, 0.003, 0.0625, 0.0078, 0.008], [1, 0.0032, 0.0525, 0.0066, 0.0074]],
  jaw: [[-0.6, -0.01, 0.031, 0.016], [0.13, -0.0125, 0.03, 0.0084], [0.5, -0.0125, 0.0435, 0.0066], [0.88, -0.0115, 0.0445, 0.0056]], lips: [-0.02, -0.0035, -0.005],
  eye: [0.035, 0.0475, 0.0475], eyeR: 0.0118, dir: [0.82, 0.4, 1], lid: 8, slant: 6,
  ear: { at: [0.045, 0.045, 0], way: [0, 1, 0], len: 0.01, wide: 0.01, face: [1, 0, 0] }, nose: [0.01, 0.0045, 0],
};
const MAKE: Make = { joints: (t) => ({ ...JOINTS, tail: TAIL.map(([a, b]) => [JOINTS.hips[0] + a, JOINTS.hips[1] + b] as YZ) }), face: (t) => ({ ...FACE, muzzle: FACE.muzzle.map(([a, y, w, u, l]) => [a, y, lerp(w, w * (t.body.bill ?? 1), smoothstep(0, 0.4, a)), u, l]), jaw: FACE.jaw.map(([a, y, w, r]) => [a, y, lerp(w, w * (t.body.bill ?? 1), smoothstep(0, 0.4, a)), r]) }), big: 1.16 };
const KNOWN = new WeakMap<Traits, Build>();
/** (it has no ears to be seen, and so no joints for them) */
const made = (t: Traits): Build => { let m = KNOWN.get(t); if (!m) { const b = build({ ...t, body: { ...t.body, ears: 1 } }, MAKE); KNOWN.set(t, (m = { ...b, q: { ...b.q, ear: undefined } })); } return m; };
/** The shield at the root of the bill: a flap of the same leather that lies back over the brow. */
const SHIELD = (m: Build): V3 => m.h(0, 0.0325, m.F.base + 0.006);

// ---- webbed feet -----------------------------------------------------------------------------------------------------------------------------------
/** Where the five fingers of a webbed foot end, from the ball of it: degrees outward, and how far. */
const FAN: [number, number][] = [[-52, 0.82], [-24, 0.98], [4, 1], [32, 0.92], [62, 0.74]];
/** A skin from finger to finger, past their ends as only this animal has it, on the bones of the foot and of what is in front of it. */
function web(k: Kit, foot: 'Paw' | 'Toe', R: number, tip: string): void {
  const rows = 6, cols = 33, a0 = -68, a1 = 78;
  k.sides((s, side) => {
    const [x, y, z] = k.j(side + foot), base = k.on(side + foot), end = k.on(side + tip), o = new Vector3(x, y * 0.8, z), way = (deg: number) => new Vector3(Math.sin(deg * (Math.PI / 180)) * s, 0, Math.cos(deg * (Math.PI / 180)));
    // longest at the fingers, hollowed between them
    const far = (deg: number) => { let best = 0; for (let i = 0; i < FAN.length; i++) { const d = (deg - FAN[i][0]) / 15; best = Math.max(best, FAN[i][1] * (0.84 + 0.2 * Math.exp(-d * d))); } return best * R * smoothstep(-100, -50, deg) * (1 - smoothstep(66, 112, deg)); };
    const at = (i: number, j: number, up: number): Vector3 => { const deg = lerp(a0, a1, j / (cols - 1)), f = i / (rows - 1), r = lerp(0.14, 1, f) * far(deg), rib = Math.max(...FAN.map(([d]) => Math.exp(-(((deg - d) / 6) ** 2)))); return o.clone().addScaledVector(way(deg), r).add(new Vector3(0, (0.0042 + 0.0035 * rib * (1 - 0.6 * f)) * up + 0.004 * Math.sin(Math.PI * f), 0)); };
    const skin = (i: number): Skin => { const f = i / (rows - 1); return base.map((v, l) => lerp(v, end[l], smoothstep(0.25, 0.75, f))) as Skin; };
    for (const up of [1, -0.6]) {
      const P = new Float32Array(rows * cols * 3), H = new Float32Array(P.length);
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const p = at(i, j, i === rows - 1 ? 0.12 * up : up), n = (i * cols + j) * 3; P.set([p.x, Math.max(0.0015, p.y), p.z], n); H.set([0, up, 0], n); }
      addGrid(k.sink('web'), rows, cols, P, (i) => skin(i), { hint: H });
    }
    for (const [deg, l] of FAN) k.cord('finger', [0.16, 0.45, 0.8].map((f) => o.clone().addScaledVector(way(deg), f * l * R).add(new Vector3(0, 0.0055 + 0.003 * Math.sin(Math.PI * f), 0))), (f) => R * lerp(0.085, 0.055, f), (p) => skin((p.distanceTo(o) / R) * (rows - 1)), { cols: 6 });
    const c = k.b('claws');
    if (c > 0) for (const [deg, l] of FAN) { const a = o.clone().addScaledVector(way(deg), 0.78 * l * R).add(new Vector3(0, 0.0055, 0)), d = way(deg); k.spike('claw', [a, a.clone().addScaledVector(d, 0.011 * c).add(new Vector3(0, 0.003, 0)), a.clone().addScaledVector(d, 0.021 * c).add(new Vector3(0, -0.0035, 0))], 0.0036, end, { steps: 4, cols: 6 }); }
  });
}

// ---- how it moves ----------------------------------------------------------------------------------------------------------------------------------
const SPANS = new WeakMap<Skel, Record<string, number>>();
/** How far a leg is from its hip to the ball of its foot, drawn out straight. */
const span = (p: APose, id: string): number => { let m = SPANS.get(p.skel); if (!m) SPANS.set(p.skel, (m = Object.fromEntries(p.skel.legs.map((l) => { const j = [...l.bones, l.toe].map((b) => p.skel.j(b)); return [l.id, 0.96 * j.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - j[i][0], q[1] - j[i][1], q[2] - j[i][2]), 0)]; })))); return m[id]; };
/** Where it lies in the water, whose top is at nought: its back and its bill just out of it, or as deep as it is asked. */
const SURFACE = -0.158, UNDER = -0.95;
const afloat = (p: APose, a: ClipContext, y: number): void => { p.through = true; p.y += y / a.L; };
/**
 * Its hands row, one after the other, out to the sides and back, the webs spread on the way back and folded on the way
 * ahead; the hind feet trail and steer. `u` in rounds, `much` how hard, `k` how far from as they stand.
 */
function row(p: APose, a: ClipContext, u: number, much = 1, k = 1, o: { hind?: number; left?: number } = {}): void {
  const now = new Now(p, a);
  for (const l of p.skel.legs) {
    const fore = l.kind === 'fore', R = span(p, l.id), [x, y, z] = p.skel.j(l.bones[0]), s = l.side, v = u + (s > 0 ? 0 : 0.5), c = Math.cos(TAU * v), n = wave(v), push = Math.max(0, n), much2 = much * (1 + (o.left ?? 0) * -s);
    // (ahead at nought, swept back until a half, and drawn ahead again close to the body)
    const o3 = new Vector3(s * (0.62 + 0.34 * n * much2), -0.34 - 0.22 * n * much2, 0.16 + 0.66 * c * much2).clampLength(0, 0.8).multiplyScalar(R);
    const at = fore ? now.at('Chest', [x + o3.x, y + o3.y, z + o3.z]) : now.at('Hips', [x + s * R * (0.46 + 0.06 * n), y - R * (0.18 + 0.14 * wave(v * 1 + 0.2) * (o.hind ?? 0.6)), z - R * (0.72 + 0.1 * c * (o.hind ?? 0.6))]);
    reach(p, a, l.id, at, k);
    Object.assign(p.legs[l.id], { flat: 1 - k, lay: 0, curl: (fore ? 26 + 44 * push * much2 : 34) * k, splay: (fore ? 48 : 40) * k });
    if (fore) p.turn((s > 0 ? 'Left' : 'Right') + 'Fingers', (12 - 30 * push + 58 * Math.max(0, -n)) * k * Math.min(1, much + 0.3));
  }
}
/** Its elbows and knees stand out to the sides, as a lizard's do. */
const sprawled = (c: AnimalClip): AnimalClip => ({ ...c, fn: (p, t, u, a) => { c.fn(p, t, u, a); if (!p.through) p.shift('F', { splay: 26 }).shift('H', { splay: 13 }); } });

const OWN: Record<string, AnimalClip | null> = {
  ...CURLED,
  ...SITTING,
  Jump: JUMP,
  Scared: SCARED,
  Dig: DIG,
  Swim: clip('Swim at the surface', 'water', 1.5, true, (p, t, u, a) => {
    carried(p, a);
    afloat(p, a, SURFACE + 0.006 * wave(u * 2));
    p.up += 3 + 1.2 * wave(u * 2 + 0.1);
    p.roll += 4 * wave(u + 0.1);
    p.spine({ left: 6 * wave(u + 0.2) });
    p.neck({ up: 7, left: -4 * wave(u + 0.2) }).head({ up: 3, left: -4 * wave(u + 0.2) });
    row(p, a, u);
    p.tail({ up: -4 + 5 * wave(u * 2), sweep: 9 * wave(u + 0.4), dip: 3, at: u });
    p.blink(blinks(t, 0.9));
  }, { speed: 0.6 }),
  // eyes, ears and nose are shut under water: it finds its way by the bill alone, which it sweeps from side to side
  Paddle: clip('Swim under water, eyes shut', 'water', 2.4, true, (p, _t, u, a) => {
    carried(p, a, 1);
    afloat(p, a, UNDER + 0.03 * wave(u));
    p.up += 2 * wave(u * 2) - 2;
    p.roll += 8 * wave(u * 2 + 0.1);
    p.left += 3 * wave(u * 2);
    p.spine({ left: 11 * wave(u * 2 + 0.2), arch: 4 * wave(u * 2) });
    p.neck({ left: 13 * wave(u * 2 - 0.1) }).head({ left: 17 * wave(u * 2 - 0.18), tilt: 6 * wave(u * 2) });
    row(p, a, u * 2, 1.12);
    p.tail({ sweep: -20 * wave(u * 2 + 0.1), dip: 6, at: u * 2, turns: 0.6 });
    p.blink(1);
  }, { speed: 1 }),
  Dive: clip('Dive', 'water', 2.1, false, (p, t, _u, a) => {
    carried(p, a, ramp(t, 0.3, 1));
    // a breath, a hump of the back, and the tail goes under last with a slap
    const k = ramp(t, 0.45, 1.1), out = ramp(t, 1.35, 2.05), n = k * (1 - out), hump = hold(t, 0.3, 0.6, 0.75, 1.15);
    afloat(p, a, keys(t, [[0, SURFACE], [0.3, SURFACE + 0.022], [0.62, SURFACE + 0.012], [1.1, -0.45], [1.7, -0.88], [2.1, UNDER]]));
    p.z += (0.05 * hump + 0.08 * k) / a.L;
    p.up += 3 * (1 - k) - 58 * n - 2 * out;
    p.spine({ arch: 34 * hump - 16 * hold(t, 1.2, 1.45, 1.6, 2) });
    p.neck({ up: 7 * (1 - k) - 20 * hump + 10 * hold(t, 1.2, 1.5, 1.6, 2) }).head({ up: 3 * (1 - k) + 6 * hold(t, 0.05, 0.2, 0.25, 0.4) - 14 * hump });
    row(p, a, ramp(t, 0.2, 2.1) * 2, lerp(1, 1.12, k));
    p.tail({ up: -4 * (1 - k) + 34 * hold(t, 0.62, 0.86, 0.9, 1.02) - 26 * hold(t, 0.98, 1.08, 1.12, 1.4), dip: 6 * k, at: 0, turns: 0.6 });
    p.jaw(9 * hold(t, 0.05, 0.17, 0.24, 0.36));
    p.blink(ramp(t, 0.42, 0.56));
  }, { into: 'Paddle', marks: { under: 0.9, slap: 1.05 } }),
  Surface: clip('Come up like a cork', 'water', 1.9, false, (p, t, _u, a) => {
    carried(p, a, 1 - ramp(t, 0.8, 1.6));
    const k = hold(t, 0, 0.5, 0.85, 1.2), bob = ramp(t, 0.95, 1.15);
    afloat(p, a, keys(t, [[0, UNDER], [0.4, -0.74], [1.04, SURFACE + 0.05], [1.3, SURFACE - 0.03], [1.58, SURFACE + 0.01], [1.9, SURFACE]]));
    p.up += -2 * (1 - bob) + 52 * k + 3 * bob;
    p.spine({ arch: -12 * k });
    p.neck({ up: 7 * bob - 6 * k }).head({ up: 3 * bob, left: 18 * hold(t, 1.05, 1.1, 1.14, 1.2) - 18 * hold(t, 1.16, 1.22, 1.26, 1.34) + 9 * hold(t, 1.3, 1.35, 1.4, 1.5) });
    row(p, a, ramp(t, 0, 1.9) * 2, 1.12 - 0.12 * bob);
    p.tail({ up: -4 * bob - 14 * k, dip: 6 * (1 - bob), at: 0, turns: 0.6 });
    p.jaw(11 * hold(t, 0.98, 1.06, 1.2, 1.4));
    p.blink(Math.max(1 - ramp(t, 1.15, 1.32), 0));
  }, { into: 'Swim', marks: { up: 0.98 } }),
  // the bottom of the brook, one stone after the other
  Rummage: clip('Rummage in the mud', 'eat', 3.6, true, (p, t, u, a) => {
    carried(p, a);
    const chew = hold(t, 2.6, 2.8, 3.25, 3.5), dig = 1 - chew, w = wave(t * 2.5);
    p.up -= 7 * dig;
    p.y += 0.09 * dig;
    p.muzzle = { k: 1, y: 0.02 + 0.32 * chew, pitch: -30 + 26 * chew, bend: a.manner.bend };
    p.spine({ left: 6 * w * dig });
    p.neck({ left: 13 * w * dig }).head({ left: 17 * wave(t * 2.5 - 0.1) * dig, tilt: 9 * w * dig });
    p.jaw((4 + 4 * wave(t * 7.5)) * dig + 7 * (0.5 + 0.5 * wave(t * 5)) * chew);
    // one hand after the other throws it out sideways
    for (const [id, at] of [['FL', 0], ['FR', 0.5]] as const) { const s = u * 5 + at, air = Math.max(0, wave(s)); p.shift(id, { ahead: (0.18 - 0.2 * wave(s + 0.25)) * dig, out: 0.22 * air * dig, up: 0.2 * air * dig, flex: 30 * air * dig }); p.leg(id, { flat: 1 - 0.6 * air * dig, curl: 26 * air * dig }); }
    p.shift('H', { out: 0.12 });
    p.hips(0, 7 * wave(u * 5 + 0.1) * dig);
    p.tail({ up: 10 * dig + 4, sweep: 12 * wave(u * 5), at: u });
    p.blink(Math.max(dig, blinks(t, 3)));
  }, { marks: { find: 2.6 } }),
  Spur: clip('Strike with both spurs', 'fight', 2.1, false, (p, t, _u, a) => {
    carried(p, a);
    // round with the rump, up with it, and both heels driven together into whatever is behind
    const wind = hold(t, 0.02, 0.3, 0.36, 0.52), up = hold(t, 0.38, 0.58, 1.35, 1.72), clamp2 = hold(t, 0.62, 0.72, 1.3, 1.48), dig = clamp2 * Math.max(0, wave((t - 0.7) * 5)), back = hold(t, 0.4, 0.62, 0.7, 0.9);
    p.y += (-0.12 * wind + 0.5 * up);
    p.z += 0.12 * wind - 0.22 * up;
    p.up += 3 * wind - 27 * up;
    p.spine({ arch: 14 * wind + 9 * up, left: 16 * wind });
    p.hips(-12 * up - 8 * dig);
    p.neck({ up: 26 * up, left: 12 * wind }).head({ up: 14 * up, left: 20 * hold(t, 0.8, 0.95, 1.2, 1.4) });
    p.shift('F', { out: 0.16 * up, ahead: 0.05 * up });
    // (the heels thrown out wide and up behind the rump, and then clapped together)
    const now = new Now(p, a);
    for (const id of ['HL', 'HR'] as const) { const R = span(p, id), s = id === 'HL' ? 1 : -1, [x, y, z] = p.skel.j(p.skel.legs.find((l) => l.id === id)!.bones[0]); reach(p, a, id, now.at('Hips', [x + s * R * (0.12 + 0.5 * back - 0.3 * clamp2), y - R * (0.12 + 0.16 * dig), z - R * (0.72 + 0.12 * clamp2)]), up, { curl: 26 * up, splay: 34 * up }); }
    p.leg('H', { flat: 1 - up });
    p.jaw(13 * hold(t, 0.55, 0.65, 1.2, 1.4));
    p.tail({ up: 24 * up + 8 * dig, sweep: 16 * wind });
    p.blink(0.55 * hold(t, 0.55, 0.65, 1.3, 1.5));
  }, { into: 'Idle', marks: { hit: 0.7 } }),
  Growl: clip('Growl like a very small bear', 'voice', 2.2, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.05, 0.3, 1.75, 2.15), n = wave(t * 14) * hold(t, 0.35, 0.5, 1.55, 1.8);
    p.y -= 0.12 * k;
    p.up -= 3 * k;
    p.spine({ arch: 11 * k + 0.7 * n });
    p.shift('F', { out: 0.12 * k });
    p.neck({ up: -9 * k + 0.7 * n, left: 9 * k * wave((t - 0.05) * 0.48) }).head({ up: 11 * k + 1.3 * n, tilt: 7 * k * wave((t - 0.05) * 0.48) });
    p.jaw(7 * hold(t, 0.3, 0.42, 1.5, 1.8) + 5 * hold(t, 1.1, 1.2, 1.35, 1.5) + 1.2 * n);
    p.tail({ up: 9 * k, wave: 5 * k, at: t * 1.5 });
    p.blink(0.5 * k);
  }, { marks: { call: 0.35 } }),
  Call: clip('Clap its bill', 'voice', 1.5, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.05, 0.25, 1.1, 1.45), c = hold(t, 0.22, 0.3, 1.02, 1.12);
    p.up += 6 * k;
    p.neck({ up: 14 * k }).head({ up: 9 * k + 3 * c * wave(t * 7) });
    p.jaw(13 * c * Math.max(0, wave(t * 7)));
    p.turn('Tongue', -3 * c);
    p.tail({ up: 6 * k + 3 * c * wave(t * 7) });
    p.blink(0.3 * k);
  }, { marks: { call: 0.26 } }),
  // on its knuckles, the webs folded away under them, and all of it goes from side to side
  Waddle: clip('Waddle home', 'move', 'walk', true, (p, t, u, a) => {
    carried(p, a, 0.3);
    const g = a.gaits.walk;
    p.y += 0.1;
    stride(p, { ...g, roll: (g.roll ?? 0) * 1.7, bend: (g.bend ?? 0) * 1.35, sway: 0.16, lift: [0.34, 0.26], bob: { much: 0.05, times: 2, at: 0.12 } }, u, { much: 0.86 });
    p.neck({ up: 9 }).level(0.8);
    p.head({ up: 5 + 5 * wave(u * 2 + 0.2), left: -9 * wave(u + 0.02), tilt: 8 * wave(u + 0.05) });
    for (const [side, d] of [['Left', 0.25], ['Right', 0.75]] as const) p.turn(side + 'Fingers', 26 * Math.max(0, wave(u - d + 0.02)));
    p.tail({ up: 9 + 4 * wave(u * 2), sweep: -22 * wave(u + 0.02) });
    p.blink(blinks(t, 0.42));
  }, { strides: 2, speed: 0.86 }),
  Comb: clip('Comb its coat', 'feel', 3.2, true, (p, t, u, a) => {
    carried(p, a);
    // the hind foot reaches over its own flank, quick as a sewing machine, and the skin goes with it
    const k = hold(t, 0.1, 0.5, 2.6, 3.05), w = wave(t * 5) * hold(t, 0.4, 0.6, 2.45, 2.7);
    p.x -= 0.1 * k;
    p.roll -= 13 * k;
    p.spine({ left: 25 * k, twist: 7 * k });
    p.neck({ left: 16 * k, up: 3 * k }).head({ left: 16 * k, tilt: -12 * k + 2 * w });
    reach(p, a, 'HL', new Now(p, a).at('Body', [p.skel.j('LeftUpperArm')[0] * 2.05, p.skel.j('Body')[1] - 0.02, p.skel.j('Body')[2] - 0.075 + 0.02 * wave(t * 5)]), k, { curl: 26 * k, splay: 40 * k });
    p.leg('HL', { flat: 1 - k });
    p.leg('HR', { out: 0.1 * k });
    p.tail({ sweep: 24 * k, up: 4 * k });
    p.jaw(5 * k);
    p.blink(0.75 * k);
    p.breathe(u * 2, 0.5);
  }),
};
const CLIPS: Record<string, AnimalClip | null> = Object.fromEntries(Object.entries({ ...QUADRUPED, ...OWN, Spur: tidied(OWN.Spur!), Growl: tidied(OWN.Growl!) }).map(([n, c]) => [n, c && n !== 'Stand' ? sprawled(c) : c]));

registerSpecies({
  id: 'platypus',
  label: 'Platypus',
  about: 'A bill, a beaver\'s tail, webbed hands, poisoned spurs, and it lays eggs. The first one that came to a museum was taken for a joke.',
  group: 'water',
  plan: 'quadruped',
  scale: 0.58,
  sliders: (({ ears: _e, brush: _b, ...rest }) => ({ ...rest, muzzle: { ...rest.muzzle, label: 'Bill' }, bill: { label: 'Width of the bill', min: 0.7, max: 1.4 }, paddle: { label: 'Breadth of the tail', min: 0.6, max: 1.5 }, web: { label: 'Webs', min: 0.6, max: 1.4 }, spurs: { label: 'Length of the spurs', min: 0.5, max: 2 } }))(sliders()),
  options: { spurs: { label: 'Spurs', values: ['no', 'yes'] }, teeth: { label: 'Teeth', values: ['no', 'yes'] } },
  patterns: ['furred', 'banded', 'glow', 'plain'],
  colors: { coat: '#6b4a32', dark: '#35241c', light: '#d8c3a0', tan: '#9a7450', bill: '#4d4f5c', shield: '#6a6472', eyes: '#17110f', nose: '#26242a', mouth: '#c98a86', paws: '#4a3b36', webs: '#3b3438', claws: '#d9cbb8', whisker: '#f4efe4', spur: '#e6d6b4' },
  breeds: {
    brown: { label: 'Platypus', about: 'The one from the brook behind the house. It is seen by those who keep quiet.', options: { spurs: 'yes' } },
    river: { label: 'River platypus', about: 'Almost black, half as long again, and as broad as a doormat.', size: 1.25, body: { bulk: 1.2, trunk: 1.08, paddle: 1.12, bill: 1.08, legs: 1.05, web: 1.1 }, options: { spurs: 'yes' }, colors: { coat: '#40302a', dark: '#1d1716', light: '#b89f80', tan: '#6e5342', bill: '#33343f', shield: '#4c4853', paws: '#2c2526', webs: '#262226' } },
    golden: { label: 'Golden platypus', about: 'One in ten thousand, the colour of honey, with a bill like a shell.', size: 0.94, body: { fur: 1.15, bill: 0.94, bulk: 0.96 }, pattern: 'plain', colors: { coat: '#e0b066', dark: '#a87436', light: '#fbeccb', tan: '#f0cd8c', bill: '#d99a8c', shield: '#c98578', eyes: '#5a2a24', nose: '#a85f58', paws: '#d9a088', webs: '#cf9484', claws: '#f4e6d0', mouth: '#d97a7a' } },
    puggle: { label: 'Puggle', about: 'Hatched, not born, the size of a bean. This one is as good as grown: four months, and all bill.', size: 0.48, body: { legs: 0.9, trunk: 0.76, neck: 0.8, head: 1.42, muzzle: 0.74, bill: 0.92, eyes: 1.6, bulk: 1.02, paws: 1.15, web: 0.9, tail: 0.8, fur: 0.6, claws: 0.6, cheeks: 1.15 }, colors: { coat: '#8a6a4c', dark: '#4a3628', light: '#ecdcbc', tan: '#b08c64', bill: '#6d6a78', shield: '#8d7f88', webs: '#6a5a5a', paws: '#6f5a50' } },
    old: { label: 'Tooth-billed platypus', about: 'Fifteen million years old, as long as a man\'s leg, and it still had its teeth.', size: 1.9, body: { muzzle: 1.32, bill: 1.22, head: 1.1, bulk: 1.12, tail: 1.1, claws: 1.4, eyes: 0.85, fur: 1.1 }, options: { teeth: 'yes', spurs: 'yes' }, pattern: 'banded', colors: { coat: '#75604a', dark: '#33291f', light: '#cdbb97', tan: '#a08660', bill: '#5b4c42', shield: '#7c6a56', paws: '#4b3d32', webs: '#43382f', mouth: '#a85c58' } },
    male: { label: 'Bull with spurs', about: 'August. He has poison in his heels, and he is in love.', size: 1.12, body: { bulk: 1.14, head: 1.06, legs: 1.08, claws: 1.35, paddle: 1.2, spurs: 1.7, cheeks: 1.2 }, options: { spurs: 'yes' }, colors: { coat: '#7a4a2e', dark: '#3a211a', light: '#d9b88c', tan: '#a86a40', bill: '#454450', shield: '#8a4f52', spur: '#f2e2b4' } },
    glowing: { label: 'By black light', about: 'Under the right lamp it shines, blue and green. Nobody knows what for, the platypus least of all.', size: 0.96, body: { fur: 0.9, tail: 1.06 }, pattern: 'glow', colors: { coat: '#2b4f6b', dark: '#16243c', light: '#7ff0c0', tan: '#3fa39c', bill: '#5a4a8a', shield: '#7a5fb0', eyes: '#0d1420', nose: '#2a2150', paws: '#3a4a86', webs: '#4a56a0', claws: '#c8ffe4', mouth: '#b070c0' } },
  },
  jawOpen: 9,
  lidShut: 104,
  channels: { ...PROWL_CHANNELS, web: { kind: 'leather', color: 'webs' }, spur: { kind: 'leather', color: 'spur' } },
  manner: { neck: 0, head: -2, tail: 0, tailRun: 6, wag: 3, wagRate: 0.35, graze: 34, bend: 60, low: true, tempo: 1 },
  gaits: { walk: { time: 1.35, stride: 1.75, roll: 5, bend: 15, sway: 0.09, lift: [0.24, 0.2], bob: { much: 0.03, times: 2, at: 0.12 } }, trot: { time: 1.05, stride: 2.1, roll: 4, bend: 11, flex: [40, 18], curl: 34 }, canter: { time: 1.0, stride: 2.4, flex: [40, 20], curl: 34, arch: { much: 13, at: 0 } }, gallop: { time: 0.95, stride: 3.1, flex: [40, 24], curl: 36, arch: { much: 20, at: 0.93 }, bob: { much: 0.14, times: 1, at: 0.88 } } },
  clips: CLIPS,

  skeleton: (t) => bones(made(t)),
  flesh(k) {
    const m = made(k.traits), F = k.b('fur'), pd = k.b('paddle'), f = k.flesh, { h, hs } = m;
    const wide = (v: number) => (0.04 + 0.038 * Math.pow(Math.sin(Math.PI * clamp(0.1 + 0.76 * v, 0, 1)), 0.8)) * lerp(1, pd, smoothstep(0, 0.4, v)) * (v > 0.99 ? 0.55 : 1);
    frame(k, m, { ...LOOK, fat: 0.009 * F, paw: k.b('paws') * 0.9, tail: (v) => [wide(v), lerp(0.03, 0.0125, Math.pow(v, 0.7))], cell: 0.0098 });
    // the leather goes back over the brow in a flap of its own, and there is a groove round it
    const [, sy, sz] = SHIELD(m), W = 0.041 * hs;
    f.tube({ part: 'muzzle', bones: ['Head'], k: 0.006 * hs, e: 2.2, cap: 0.6, keys: [{ p: h(0, 0.017, m.z(0.16)), r: [0.03 * hs, 0.0075 * hs] }, { p: [0, sy - 0.004 * hs, sz], r: [W, 0.0068 * hs] }, { p: h(0, 0.05, m.F.base - 0.0165), r: [W * 0.82, 0.0052 * hs] }] });
    // (the two halves of the bill are thinner than a cell of the net)
    f.finer('y', h(0, -0.018, 0)[1], h(0, 0.014, 0)[1], clamp(3 / hs, 1.8, 3));
  },
  paint(p, c, t) {
    const m = made(t), pat = t.pattern, [, hy, hz] = m.h(0, 0, 0), hs = m.hs, X = Math.abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs, { q, F } = m;
    const fore = p.part === 'foreleg', hind = p.part === 'hindleg', leg = fore || hind, paw = p.part === 'paw', muz = p.part === 'muzzle' || p.part === 'jaw', face = p.part === 'head' || p.part === 'cheek' || muz, tail = p.part === 'tail', trunk = p.part === 'trunk' || p.part === 'neck';
    const n = noise(p.x, p.y, p.z, 0.05, t.seed) - 0.5, j = face ? 0 : jag(p, 0.05, t.seed), ring = fringe(p, 9, t.seed), far = (Z - F.base) / m.long, pen = strokes(p, 0.03, 0.0075, 0.7, 3), at = (x: number, y: number, z: number): V3 => [x * hs, hy + y * hs, hz + z * hs], E = F.eye;
    p.set(c.coat).mix(c.tan, 0.4 * pen).mix(c.dark, 0.5 * edge(p.round + 24 * j, 48, 14) * (leg || face ? 0 : 1)).mix(c.light, trunk ? 0.9 * p.under(-24 + 16 * j, 6) : leg ? 0.2 : 0);
    if (pat === 'banded' && trunk && p.round > -20) { const v = (p.z - q.hips[1]) / 0.062, e = v - Math.floor(v) + 0.1 * j; p.mix(c.dark, 0.6 * edge(e, 0.3, 0.1) * (1 - edge(e, 0.72, 0.1)) * edge(p.round, -8, 10)); }
    if (pat === 'glow') { const d = cells(p.x, p.y, p.z, 0.04, 5, 0.6); p.mix(c.light, 0.75 * strokes(p, 0.05, 0.01, 0.42, 7)).mix(c.light, trunk || tail ? 0.8 * (1 - edge(d.d, 0.16, 0.04)) * edge(p.round, 0, 14) : 0); }
    if (tail) p.mix(c.dark, 0.4 + 0.35 * strokes(p, 0.034, 0.011, 0.6, 5)).mix(c.tan, 0.6 * (1 - edge(p.ny, -0.2, 0.2)));
    if (paw) p.set(c.paws);
    // where the leather of the bill ends and the fur begins
    const flap = Math.hypot(X / 0.0445, (Y - 0.0235) / 0.0315), bill = face && (far > 0.1 || (flap < 1 && far > -0.26 && Y > -0.002) || (muz && far > 0.04)) ? 1 : 0;
    if (face && !bill) {
      p.mix(c.light, 0.9 * (1 - edge(Math.hypot((X - E[0]) * 1.1, (Y - E[1] + 0.013) * 1.4, (Z - E[2] - 0.004) * 0.8), 0.0185, 0.004))).mix(c.light, 0.7 * (1 - edge(Y + 0.2 * X, -0.006 + 0.0025 * ring, 0.005))).mix(c.dark, 0.4 * edge(p.ny + 0.2 * n, 0.6, 0.2));
      // the groove its eye and its ear lie in
      p.mix(c.dark, 0.8 * (1 - edge(p.from([at(E[0] + 0.004, E[1] + 0.002, E[2] - 0.006), at(E[0] + 0.013, E[1] - 0.003, E[2] - 0.03), at(E[0] + 0.016, E[1] - 0.012, E[2] - 0.046)], true) / hs, 0.0042, 0.0018)));
    }
    if (bill) {
      const d = cells(p.x, p.y, p.z, 0.009 * hs, 3, 0.5);
      p.set(p.part === 'jaw' ? c.shield : c.bill).mix(c.shield, 0.75 * (1 - edge(far, 0.12, 0.1)) + 0.35 * edge(X, 0.034, 0.012) * edge(far, 0.3, 0.1)).tone(1 + 0.16 * n);
      // full of pores, by which it feels a shrimp move in the dark
      if (d.d < 0.2 && far > 0.12) p.tone(0.72);
      p.mix(c.dark, far < 0.1 ? 0.75 * edge(flap, 0.9, 0.05) : 0);
      if (p.cut === null) p.mix(c.mouth, 0.55 * (1 - edge(lipLine(p, m), 0.0032, 0.0016)));
    }
    if (p.cut === 'mouth') p.set(c.mouth);
    if (!bill) combed(p, m);
  },
  parts(k) {
    const t = k.traits, m = made(t), { F, h, hs, z } = m, fu = k.b('fur'), hd = k.on('Head'), M = F.muzzle, L = F.lips, w = k.b('web') * k.b('paws');
    k.eye({ at: k.j('LeftEye'), r: F.eyeR * hs * k.b('eyes'), dir: F.dir, iris: 0.98, pupil: 0.72, lid: F.lid, slant: F.slant, glint: 0.32 });
    k.anchor('nose', { bone: 'Head', at: h(0, -0.003, z(1) + 0.002), up: [0, 0.3, 1], ahead: [0, 0, 1], r: M[4][2] * hs });
    k.anchor('mouth', { bone: 'Jaw', at: h(0, L[2] - 0.004, z(0.8)), r: M[3][2] * hs });
    // (small, and behind the eyes: they lie so high that a hat as wide as the skull is pulled down over them)
    k.anchor('hat', { bone: 'Head', at: k.flesh.hit(h(0, F.eye[1], F.eye[2] - 0.02), [0, 1, 0])!, r: 0.0365 * hs });
    // the nostrils on top, near the end
    k.sides((s) => k.bead('nose', k.flesh.onto(h(s * 0.0105, lerp(L[1], L[2], 0.8) + 0.03, z(0.82))).p, [0.0038 * hs, 0.0022 * hs, 0.0062 * hs], hd, { rows: 6, cols: 8, turn: [0, s * 18, 0] }));
    const y = (f: number) => lerp(L[1], L[2], (f - L[0]) / (1 - L[0])), gap = (f: number) => 0.0787 * m.long * Math.max(0, f - L[0]), b = k.b('bill');
    k.cord('tongue', [h(0, y(0) - 0.004, z(0.02)), h(0, y(0.4) - 0.005 - gap(0.4) * 0.45, z(0.4)), h(0, y(0.72) - 0.006 - gap(0.72) * 0.55, z(0.72))], [0.003 * hs, 0.02 * hs], k.chain(['Jaw', 'Tongue']));
    if (k.opt('teeth') === 'yes') {
      k.teeth([h(0.027 * b, y(0.6) + 0.0035, z(0.56)), h(0.028 * b, y(0.36) + 0.003, z(0.34)), h(0.023 * b, y(0.12) + 0.001, z(0.11))], 5, (f) => hs * lerp(0.0085, 0.0065, f), [0, -1, 0], 'Head');
      k.teeth([h(0.023 * b, y(0.54) - 0.004 - gap(0.54) * 0.5, z(0.52)), h(0.024 * b, y(0.32) - 0.003, z(0.31)), h(0.02 * b, y(0.1) - 0.002, z(0.1))], 5, (f) => hs * lerp(0.008, 0.006, f), [0, 1, 0], 'Jaw');
    }
    web(k, 'Paw', 0.068 * w, 'Fingers');
    web(k, 'Toe', 0.047 * w, 'Toe');
    // a spur on the inside of each heel, hollow, and a sore subject
    if (k.opt('spurs') === 'yes') k.sides((s, side) => { const [x, hyk, hzk] = k.j(side + 'Foot'), l = 0.03 * k.b('spurs'), a = new Vector3(x - s * 0.012, hyk + 0.014, hzk - 0.004), d = new Vector3(-s * 0.72, 0.12, -0.7).normalize(); k.bead('finger', a, 0.0095, k.on(side + 'Foot'), { rows: 6, cols: 8 }); k.spike('spur', [a, a.clone().addScaledVector(d, l * 0.55).add(new Vector3(0, 0.1 * l, 0)), a.clone().addScaledVector(d, l).add(new Vector3(0, 0.45 * l, 0))], 0.0072, k.on(side + 'Foot'), { steps: 6, cols: 7 }); });
    fur(k, m, { fur: 0.62 * fu, cheeks: 0, back: 0.9 });
    // the tail is thatched with coarse hair above, and rubbed bare below
    longer(k, 'lock', (q) => (q.part === 'tail' && q.n.y > -0.15 ? 0.9 : 0), 0.04 * (0.4 + 0.6 * fu), { gap: 0.026, wide: 0.0095, rise: 0.12, seed: 9, way: (p, n) => [p.x * 5 + n.x * 0.3, -0.05, -1] });
    remember(k);
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.01 && y > k.j('Head')[1] - 0.09 ? 2 : 1),
  wear: [
    {
      id: 'platypus-periscope', label: 'Periscope', about: 'For seeing who is on the bank without coming up. Two grips to turn it by, and nobody to turn them.', slot: 'head',
      channels: { strap: { kind: 'leather', color: '#7a4a2c' }, brass: { kind: 'metal', color: '#c9983c' }, steel: { kind: 'metal', color: '#59707a' }, rubber: { kind: 'rubber', color: '#2e2c30' }, lens: { kind: 'glass', color: '#7fd0e6', opacity: 0.8 } },
      build(k) {
        const m = made(k.traits), { hs, h, F } = m, [ex, ey, ez] = F.eye, s = k.on('Head'), R = 0.0125 * hs, mid = v3(h(0, ey, ez + 0.004)), top = k.flesh.hit(mid, [0, 1, 0])!, o = top.clone().add(new Vector3(0, 0.012 * hs, 0)), fr = (x: number, y: number, z: number) => new Vector3(x * hs, y * hs, z * hs).add(o), up = (y: number) => new Matrix4().makeTranslation(...fr(0, y, 0).toArray());
        // held on by a strap round the back of the skull and one under the chin
        const out = k.strap('strap', h(0, 0.004, ez - 0.022), [0, 0.18, 1], { wide: 0.013 * hs, thick: 0.0032 * hs, skin: () => s }), n = out.length;
        buckle(k, 'brass', out[Math.round(n * 0.3)], 0.0085 * hs, new Vector3(0, -1, 0), s);
        k.sides((d) => k.cord('strap', [fr(d * 0.014, -0.004, -0.004), k.flesh.onto(fr(d * 0.014, 0, -0.02)).p.add(new Vector3(0, 0.003 * hs, 0)), out[d > 0 ? 1 : n - 1].p], [0.0052 * hs, 0.0018 * hs], s, { up: UP }));
        // the box it looks into, a cup for each eye, a grip on either side
        pad(k, 'steel', up(0.004), [0.021 * hs, 0.0115 * hs, 0.0135 * hs], s, 0.6);
        k.sides((d) => {
          const e = v3(k.j('LeftEye')), from = fr(d * 0.017, 0.004, 0.006), to = new Vector3(d * (e.x + 0.006 * hs), e.y + 0.013 * hs, e.z + 0.012 * hs);
          k.cord('brass', [from, from.clone().lerp(to, 0.5).add(new Vector3(d * 0.004 * hs, 0.004 * hs, 0.002 * hs)), to], R * 0.42, s, { cols: 8 });
          turned(k, 'rubber', frameAt(to, new Vector3(d * F.dir[0], F.dir[1] - 0.4, F.dir[2])), [[0.3, 0.12], [0.85, -0.1], [1.05, -0.5], [0.95, -0.55], [0.7, -0.2], [0.001, 0]].map(([a, b]) => [a * R, b * R] as [number, number]).reverse(), s, 16);
          k.cord('steel', [fr(d * 0.018, 0.002, -0.004), fr(d * 0.034, -0.001, -0.007), fr(d * 0.044, -0.002, -0.01)], R * 0.2, s, { cols: 6 });
          k.cord('rubber', [fr(d * 0.031, 0, -0.0065), fr(d * 0.048, -0.003, -0.011)], (f) => R * (0.34 + 0.05 * Math.cos(f * 30)), s, { cols: 8 });
        });
        // the tube in three draws, each a little thinner, and the eye at the top of it
        const H = 0.15;
        for (const [a, b, r] of [[0.01, 0.075, 1], [0.07, 0.12, 0.84], [0.115, H, 0.7]]) { turned(k, 'steel', up(0), [[0.001, a], [r, a], [r, b], [0.001, b]].map(([q, y]) => [q * R, y * hs] as [number, number]), s, 18); turned(k, 'brass', up(0), [[r * 0.98, b - 0.007], [r * 1.16, b - 0.006], [r * 1.16, b - 0.001], [r * 0.98, b]].map(([q, y]) => [q * R, y * hs] as [number, number]), s, 18); }
        const eye = frameAt(fr(0, H + 0.006, 0), [0, 0.06, 1], [0, 1, 0]);
        turned(k, 'steel', eye, [[0.001, -1.35], [0.7, -1.3], [1, -0.9], [1, 1.3], [0.001, 1.3]].map(([a, b]) => [a * R * 0.98, b * R] as [number, number]), s, 20);
        turned(k, 'brass', eye, [[0.98, 0.95], [1.2, 1], [1.24, 1.5], [1.04, 1.6], [0.9, 1.35]].map(([a, b]) => [a * R, b * R] as [number, number]), s, 20);
        k.bead('lens', new Vector3(0, R * 1.36, 0).applyMatrix4(eye), [R * 0.92, R * 0.9, R * 0.3], s, { rows: 6, cols: 14 });
        // and a small shade over it, against the rain
        plate(k, 'brass', eye.clone().multiply(new Matrix4().makeTranslation(0, R * 1.7, R * 1.12)).multiply(new Matrix4().makeRotationX(Math.PI / 2 - 0.12)), (a) => R * (Math.abs(Math.sin(a)) * 0.72 + 0.62 * Math.abs(Math.cos(a)) + 0.1), R * 0.09, s, { dome: -R * 0.12, cols: 22 });
      },
    },
    {
      id: 'platypus-crayfish', label: 'Crayfish', about: 'Caught by the smell of its electricity. It does not agree with this.', slot: 'face',
      channels: { shell: { kind: 'plastic', color: '#d1452f' }, joint: { kind: 'leather', color: '#f0a35a' }, bead: { kind: 'plastic', color: '#1d1a1c' } },
      build(k) {
        const { hs, h, z, F } = made(k.traits), L = F.lips, s = k.on('Jaw'), o = v3(h(0, L[2] + 0.004, z(1) + 0.004)), S = 0.92 * hs, at = (x: number, y: number, d: number) => new Vector3(x * S, y * S, d * S).add(o);
        // it lies across the end of the bill: the head on the left with its claws up, the tail on the right and curling under
        const spine: [number, number, number, number][] = [[0.034, 0.003, 0.004, 0.0085], [0.02, 0.003, 0.004, 0.0108], [0.005, 0.002, 0.005, 0.0108], [-0.008, 0.0015, 0.005, 0.0096], [-0.0185, 0, 0.0055, 0.009], [-0.028, -0.004, 0.006, 0.0082], [-0.035, -0.0105, 0.006, 0.0072]];
        sweep(k.sink('shell'), [at(0.044, 0.005, 0.004), ...[0, 1, 2].map((i) => at(spine[i][0], spine[i][1], spine[i][2]))], (f) => S * [0.0016, 0.0082, 0.0112, 0.0102][Math.round(f * 3)], s, { cols: 10, caps: true });
        for (let i = 3; i < 7; i++) { const [x, y, d, r] = spine[i], q = spine[Math.min(6, i + 1)], p = spine[i - 1], way = at(q[0], q[1], q[2]).sub(at(p[0], p[1], p[2])).normalize(); turned(k, 'shell', frameAt(at(x, y, d), way), [[0.001, 0.8], [0.6, 0.72], [0.94, 0.3], [1.02, -0.62], [0.82, -0.78], [0.001, -0.7]].map(([a, b]) => [a * r * S, -b * r * 0.95 * S] as [number, number]), s, 14); }
        for (const a of [-52, -26, 0, 26, 52]) k.lock(at(-0.037, -0.013, 0.006), new Vector3(-0.35, -1, 0).add(new Vector3(0, 0, a / 45)), { len: 0.02 * S, wide: 0.0052 * S, thick: 0.35, belly: 0.75, droop: 0, points: 5, skin: s, sink: 'shell', flat: [1, 0, 0] });
        for (const d of [1, -1]) {
          // a claw, open: the arm in two pieces, the hand, and a finger that shuts on it
          const up = d > 0 ? 1 : 0.62, el = at(0.052, 0.012 * up, 0.004 + d * 0.017), wr = at(0.047 - 0.004 * d, 0.026 * up + 0.006, 0.006 + d * 0.021), tip = wr.clone().add(new Vector3(0.006 * S, 0.026 * S, d * 0.004 * S));
          k.cord('joint', [at(0.033, 0.004, 0.004 + d * 0.007), at(0.044, 0.006, 0.004 + d * 0.014), el, wr], 0.0024 * S, s, { cols: 6 });
          sweep(k.sink('shell'), [wr, wr.clone().lerp(tip, 0.32), wr.clone().lerp(tip, 0.66), tip], (f) => S * [0.0034, 0.0078, 0.0046, 0.0012][Math.round(f * 3)], s, { cols: 8, caps: true });
          const th = wr.clone().lerp(tip, 0.36).add(new Vector3(-0.005 * S, 0, 0)); sweep(k.sink('shell'), [th, th.clone().add(new Vector3(-0.0062 * S, 0.0075 * S, 0)), th.clone().add(new Vector3(-0.003 * S, 0.0165 * S, 0))], (f) => S * [0.0036, 0.0032, 0.0008][Math.round(f * 2)], s, { cols: 7, caps: true });
          k.cord('joint', [at(0.042, 0.007, 0.004 + d * 0.003), at(0.056, 0.02, 0.006 + d * 0.012), at(0.052, 0.04, 0.012 + d * 0.022), at(0.036, 0.052, 0.016 + d * 0.026)], (f) => S * lerp(0.0011, 0.0004, f), s, { cols: 5 });
          k.cord('joint', [at(0.039, 0.008, 0.004 + d * 0.004), at(0.042, 0.0135, 0.004 + d * 0.006)], 0.0012 * S, s, { cols: 5 });
          k.bead('bead', at(0.0425, 0.0145, 0.004 + d * 0.0062), 0.0028 * S, s, { rows: 5, cols: 8 });
          for (const x of [0.026, 0.017, 0.008]) k.cord('joint', [at(x, -0.003, 0.004 + d * 0.005), at(x - 0.002, -0.0085, 0.004 + d * 0.015), at(x - 0.004, -0.019, 0.004 + d * 0.0175)], (f) => S * lerp(0.0017, 0.0007, f), s, { cols: 5 });
        }
      },
    },
    {
      id: 'platypus-certificate', label: 'Certificate', about: 'That it is genuine, not sewn together, and one animal. Signed by three professors, two of them under protest.', slot: 'neck',
      channels: { ribbon: { kind: 'cloth', color: '#2f5f8f' }, edge: { kind: 'cloth', color: '#e8c25a' }, paper: { kind: 'leather', color: '#f2e6c6' }, ink: { kind: 'cloth', color: '#4b3a34' }, wax: { kind: 'plastic', color: '#b3262e' } },
      build(k) {
        const a = k.collar(), out = k.strap('ribbon', a.at, a.ahead, { wide: a.r * 0.2, thick: a.r * 0.035, skin: k.trunkAt }), n = out.length, z = a.ahead.clone().normalize();
        // (on its left shoulder: under the chin there is no room for a scroll above the ground)
        const i = Math.round(n * 0.19), q = out[i], s = k.trunkAt(q.p), t = out[i + 1].p.clone().sub(out[i - 1].p).normalize(), r = a.r * 0.17, lean = z.clone().addScaledVector(t, 0.42).normalize(), o = q.p.clone().addScaledVector(q.n, r * 0.94), m = frameAt(o, lean, q.n), len = a.r * 0.62, at = (x: number, y: number, d: number) => new Vector3(x * r, y * len, d * r).applyMatrix4(m);
        k.press([-0.9, -0.45, 0, 0.45, 0.9].map((f) => at(0, f, -1)), a.r * 0.24);
        turned(k, 'paper', m, [[0.5, -0.99], [0.62, -1.02], [1.02, -1.02], [1.04, -0.98], [0.98, -0.6], [0.96, 0], [0.98, 0.6], [1.04, 0.98], [1.02, 1.02], [0.62, 1.02], [0.5, 0.99]].map(([u, v]) => [u * r, v * len] as [number, number]), s, 22);
        // its rolled end, seen from both sides, and the edge that has come a little loose
        for (const e of [1, -1]) sweep(k.sink('ink'), Array.from({ length: 22 }, (_, j) => { const f = j / 21, b = f * 13, R = lerp(0.98, 0.2, f); return at(Math.cos(b) * R, e * (1.01 - 0.0 * f), Math.sin(b) * R); }), r * 0.07, s, { cols: 5 });
        sweep(k.sink('paper'), [0, 0.35, 0.7, 1].map((f) => at(lerp(0.55, 1.5, f), 0, lerp(0.86, 1.02, f) + 0.12 * f * f)), () => [len, r * 0.05], s, { cols: 10, caps: true, up: m ? new Vector3().setFromMatrixColumn(m, 2) : UP });
        for (const [y, e] of [[-0.62, 1.38], [-0.36, 1.42], [-0.1, 1.3]]) k.cord('ink', [0, 1, 2, 3].map((j) => at(lerp(0.75, e, j / 3), y + 0.03 * Math.sin(j * 4 + y * 9), lerp(0.95, 1.2, j / 3) + 0.1)), r * 0.035, s, { cols: 4 });
        // tied with a ribbon, and sealed: the wax ran a little, a paw was pressed into it
        for (const e of [-0.09, 0.09]) hoop(k, 'edge', m.clone().multiply(new Matrix4().makeTranslation(0, (0.42 + e) * len, 0)), r * 1.02, r * 0.045, s);
        hoop(k, 'ribbon', m.clone().multiply(new Matrix4().makeTranslation(0, 0.42 * len, 0)), r * 1.02, r * 0.13, s);
        const w = frameAt(at(0.1, 0.42, 1.12), new Vector3().setFromMatrixColumn(m, 2), lean), R = r * 0.86;
        for (const e of [1, -1]) sweep(k.sink('ribbon'), [0, 0.5, 1].map((f) => new Vector3(e * R * (0.3 + 0.62 * f), R * (0.05 - 0.2 * f * f), -R * (0.4 + 2.1 * f)).applyMatrix4(w)), () => [R * 0.06, R * 0.42], s, { cols: 8, caps: true, up: new Vector3().setFromMatrixColumn(w, 1) });
        plate(k, 'wax', w, (b) => R * (1 + 0.07 * Math.sin(b * 5 + 1) + 0.05 * Math.sin(b * 9)), R * 0.17, s, { cols: 36, dome: R * 0.04 });
        hoop(k, 'wax', w.clone().multiply(new Matrix4().makeTranslation(0, R * 0.2, 0)), R * 0.7, R * 0.09, s);
        k.bead('wax', new Vector3(0, R * 0.2, -R * 0.14).applyMatrix4(w), [R * 0.24, R * 0.12, R * 0.2], s, { rows: 5, cols: 10 });
        for (const b of [-46, -15, 15, 46]) k.bead('wax', new Vector3(Math.sin(b / 57.3) * R * 0.42, R * 0.2, Math.cos(b / 57.3) * R * 0.42 - R * 0.08).applyMatrix4(w), [R * 0.1, R * 0.12, R * 0.13], s, { rows: 5, cols: 8 });
      },
    },
    {
      id: 'platypus-bathingsuit', label: 'Bathing suit', about: 'As worn at the seaside by gentlemen with moustaches. With legs, for decency, and buttons on the shoulder.', slot: 'body',
      channels: { navy: { kind: 'knit', color: '#2c3f63' }, white: { kind: 'knit', color: '#f3ecdc' }, trim: { kind: 'cloth', color: '#c8402f' }, button: { kind: 'plastic', color: '#f0c65a' } },
      build(k) {
        const g = k.need('girth'), a = k.collar(), z = a.ahead.clone().normalize(), c = a.at.clone().addScaledVector(z, -a.r * 0.24), [, hy, hz] = k.j('Hips'), [, wy] = k.j('LeftForearm'), [, sy] = k.j('LeftShin'), rear = hz - 0.052, w = g.r * 0.36;
        const legs = (l: string) => new Set(k.only(...k.skel.legs.filter((e) => (e.kind === 'fore') === (l === 'fore')).flatMap((e) => [...e.bones, e.toe]))), Fo = legs('fore'), Hi = legs('hind'), tail = new Set(k.only(...k.skel.roles.tail)), head = new Set(k.only(k.skel.roles.head));
        const lines = k.shell('navy', g.r * 0.05, (p, _part, f) => (head.has(f) || tail.has(f) ? -0.01 : Math.min(c.clone().sub(p).dot(z), p.z - rear, Fo.has(f) ? p.y - wy - 0.002 : Hi.has(f) ? p.y - sy + 0.004 : 9)), { even: 1, also: { channel: 'white', where: (p) => w * 0.25 - Math.abs((((p.z - hz) / w) % 1 + 1) % 1 - 0.5) * w } });
        for (const l of lines) k.hem('trim', l, g.r * 0.055);
        // three buttons on its left shoulder, on a strip of their own
        const at = [0.3, 0.58, 0.86].map((f) => k.flesh.onto(new Vector3(g.r * 0.62, hy + g.r * 1.0, c.z - f * g.r), true)), n = at[1].n, o = at.map((q) => q.p.clone().addScaledVector(q.n, g.r * 0.075));
        k.cord('trim', [o[0].clone().lerp(o[1], -0.7), ...o, o[2].clone().lerp(o[1], -0.4)], [g.r * 0.115, g.r * 0.03], k.trunkAt, { up: n });
        at.forEach((q, i) => turned(k, 'button', frameAt(o[i], q.n), [[1, 0.2], [1.05, 0.9], [0.8, 1.15], [0.6, 0.95], [0.001, 0.95]].map(([u, v]) => [u * g.r * 0.08, v * g.r * 0.08] as [number, number]), k.trunkAt(o[i]), 14));
      },
    },
    {
      id: 'platypus-nest', label: 'Nest with eggs', about: 'Yes, eggs. Nobody believes it, so it carries them along.', slot: 'back',
      channels: { strap: { kind: 'braid', color: '#7f8a4a' }, twig: { kind: 'leather', color: '#7a5a38' }, straw: { kind: 'leather', color: '#c9a55a' }, leaf: { kind: 'cloth', color: '#6f9448' }, egg: { kind: 'plastic', color: '#f3ead6' }, bill: { kind: 'leather', color: '#6d6a78' }, down: { kind: 'cloth', color: '#8a6a4c' }, eye: { kind: 'plastic', color: '#161214' } },
      build(k) {
        const a = k.need('saddle'), r = a.r * 0.98, s = k.trunkAt(a.at), top = a.at.y, at = (x: number, y: number, z: number) => new Vector3(x * r, top + y * r, a.at.z + z * r), hash = (i: number) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5; return v - Math.floor(v); };
        for (const f of [0.42, -0.42]) { const l = k.strap('strap', new Vector3(0, top - a.r * 0.8, a.at.z + f * r), [0, 0, 1], { wide: r * 0.12, thick: r * 0.04, skin: k.trunkAt }); buckle(k, 'straw', l[Math.round(l.length * 0.27)], r * 0.09, new Vector3(0, -1, 0), k.trunkAt(l[Math.round(l.length * 0.27)].p)); }
        k.press(Array.from({ length: 20 }, (_, i) => { const b = i * 2.4, q = 0.75 * Math.sqrt(i / 20); return at(Math.cos(b) * q, 0, Math.sin(b) * q); }), r * 0.3);
        // twigs and straw, each a piece of the round, over and under each other
        const bowl = (b: number, q: number, y: number) => at(Math.cos(b) * q, y - 0.16 * Math.cos(b) ** 2, Math.sin(b) * q);
        k.sink('twig'); turned(k, 'twig', new Matrix4().makeTranslation(0, top, a.at.z), [[0.001, 0.02], [0.4, 0.04], [0.66, 0.2], [0.82, 0.4], [0.86, 0.3], [0.8, 0.06], [0.62, -0.14], [0.001, -0.14]].map(([q, y]) => [q * r, y * r] as [number, number]).reverse(), s, 30, (p) => { p.y -= 0.16 * r * Math.min(1, (p.x / (0.8 * r)) ** 2); });
        for (let i = 0; i < 62; i++) { const b0 = hash(i) * TAU, l = 0.5 + 0.7 * hash(i + 70), lay = hash(i + 140), q = 0.8 + 0.12 * Math.sin(lay * 3.1) + 0.05 * hash(i + 9), y = -0.04 + 0.42 * lay, tilt = 0.16 * (hash(i + 210) - 0.5), pts = [0, 0.33, 0.66, 1].map((f) => bowl(b0 + (f - 0.5) * l * (hash(i + 5) > 0.5 ? 1 : -1), q + (f === 1 ? 0.13 : f ? 0 : 0.08) * hash(i + 31), y + tilt * (f * 2 - 1))); k.cord(i % 3 ? 'twig' : 'straw', pts, (f) => r * lerp(0.035, 0.018, f), s, { cols: 5 }); }
        for (const [b, y] of [[0.5, 0.36], [2.3, 0.3], [3.9, 0.38], [5.5, 0.28], [1.4, 0.12], [4.7, 0.1]]) k.lock(bowl(b, 0.88, y), new Vector3(Math.cos(b), 0.5, Math.sin(b)), { len: r * 0.34, wide: r * 0.11, thick: 0.2, belly: 0.5, droop: 0.4, points: 5, skin: s, sink: 'leaf' });
        // one egg that keeps quiet, one that is about to
        const egg = (c: Vector3, way: V3, R: number, from = -1, jag2 = 0) => { const N = 10, p: [number, number][] = [[0.001, 1]]; for (let i = 1; i <= N; i++) { const y = lerp(1, from, i / N); p.push([Math.sqrt(Math.max(0, 1 - y * y)) * (1 + 0.12 * y), y]); } p[N][0] = Math.max(0.001, p[N][0]); turned(k, 'egg', frameAt(c, way), p.map(([q, y]) => [q * R, y * R * 1.22] as [number, number]).reverse(), s, 22, jag2 ? (v, b, i) => { if (i === 0) v.y += R * jag2 * (Math.round(b * 1.75) % 2 ? 1 : -1); } : undefined); };
        egg(at(0.27, 0.38, -0.2), [0.5, 0.8, -0.3], r * 0.27);
        const o = at(-0.2, 0.36, 0.2), R = r * 0.29, way = new Vector3(-0.1, 1, 0.12).normalize(), up = frameAt(o, way);
        egg(o, way.clone().negate().toArray() as V3, R, -0.12, 0.1);
        k.bead('down', new Vector3(0, R * 0.34, 0).applyMatrix4(up), [R * 0.84, R * 0.8, R * 0.84], s, { rows: 10, cols: 16 });
        // (the small one that has just made up its mind, a piece of the shell for a hat)
        plate(k, 'bill', frameAt(new Vector3(0, R * 0.42, R * 1.02).applyMatrix4(up), way, [0, 0, 1]), (b) => R * (0.4 + 0.22 * Math.abs(Math.sin(b)) + 0.12 * Math.abs(Math.cos(b))), R * 0.1, s, { cols: 24, dome: R * 0.06 });
        k.sides((d) => { k.bead('eye', new Vector3(d * R * 0.42, R * 0.72, R * 0.66).applyMatrix4(up), R * 0.15, s, { rows: 6, cols: 10 }); k.bead('egg', new Vector3(d * R * 0.46, R * 0.79, R * 0.78).applyMatrix4(up), R * 0.045, s, { rows: 4, cols: 6 }); });
        egg(new Vector3(R * 0.1, R * 0.72, -R * 0.1).applyMatrix4(up), [0.2, 1, -0.16], R * 0.8, 0.24, 0.1);
      },
    },
    {
      id: 'platypus-flippers', label: 'Flippers', about: 'Over feet that have webs already. It read that one cannot be too careful.', slot: 'feet',
      channels: { rubber: { kind: 'rubber', color: '#f0b429' }, rib: { kind: 'rubber', color: '#d98a1c' }, strap: { kind: 'rubber', color: '#2f3a44' } },
      build(k) {
        const w = k.b('paws');
        for (const [foot, tip, R] of [['Paw', 'Fingers', 0.068], ['Toe', 'Toe', 0.052]] as const) k.sides((s, side) => {
          const [x, y, z] = k.j(side + foot), base = k.on(side + foot), end = k.on(side + tip), r = R * w * Math.max(1, k.b('web')), way = new Vector3(foot === 'Paw' ? 0.16 * s : 0.3 * s, 0, 1).normalize(), out = new Vector3(way.z, 0, -way.x), o = new Vector3(x, 0, z), at = (u: number, v: number, h2: number) => o.clone().addScaledVector(way, u * r).addScaledVector(out, v * r).setY(h2 * r);
          const skin = (u: number): Skin => base.map((e, i) => lerp(e, end[i], smoothstep(0.1, 0.7, u))) as Skin, L = 1.72, hi = foot === 'Paw' ? 1 : 1.35;
          // the blade: narrow at the foot, broad and cut in at the end
          const rows = 9, cols = 13, half = (f: number) => lerp(0.6, 1.02, smoothstep(0, 0.8, f)), g = (i: number, j: number, up: number) => { const f = i / (rows - 1), v = (j / (cols - 1)) * 2 - 1, u = lerp(-0.1, L * (1 - 0.13 * (1 - Math.abs(v)) ** 1.2 - 0.07 * v * v * v * v), f); return at(u, v * half(f), up > 0 ? hi * lerp(0.44, 0.13, smoothstep(0.35, 1, f)) - (i === rows - 1 ? 0.045 : 0) - 0.05 * v * v : 0.05 + (i === rows - 1 ? 0.035 : 0)); };
          for (const up of [1, -1]) { const P = new Float32Array(rows * cols * 3), N = new Float32Array(P.length); for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const p = g(i, j, up), n = (i * cols + j) * 3; P.set([p.x, p.y, p.z], n); N.set([0, up, 0], n); } addGrid(k.sink('rubber'), rows, cols, P, (i) => skin(lerp(-0.1, L, i / (rows - 1))), { hint: N }); }
          for (const v of [-0.98, -0.36, 0.36, 0.98]) k.cord('rib', [0.02, 0.25, 0.5, 0.75, Math.abs(v) > 0.9 ? 0.99 : 0.9].map((f) => at(lerp(0, L * 0.94, f), v * half(f), hi * lerp(0.44, 0.13, smoothstep(0.35, 1, f)) - 0.05 * v * v)), (f) => r * lerp(0.075, 0.045, f), (p) => skin(p.clone().sub(o).dot(way) / r), { cols: 6 });
          // the shoe, open at the heel, and the strap behind it
          pad(k, 'rubber', frameAt(at(-0.02, 0, 0.3), [0, 1, -0.1], way), [0.56 * r, 0.32 * r, 0.6 * r], (p) => skin(p.clone().sub(o).dot(way) / r), 0.4, (p) => { if (p.y < 0) p.y *= 0.9; });
          k.cord('strap', [at(-0.1, 0.46, 0.34), at(-0.62, 0.42, 0.4), at(-0.92, 0, 0.44), at(-0.62, -0.42, 0.4), at(-0.1, -0.46, 0.34)], [r * 0.085, r * 0.035], base, { up: UP });
        });
      },
    },
  ],
});
