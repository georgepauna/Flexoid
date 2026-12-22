import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, DEG, smoothstep } from '../core/math';
import { CHARGE_FACE, Gun, GUNS } from '../props/gundata';
import type { GunId } from '../props';
import { ClipDef, ClipMark, GunWork } from './gait';
import { curve, Pose } from './pose';

/**
 * What the one who plays sees of their own hands: clips for a camera between the figure's eyes (`FirstPerson`,
 * `GameOptions.only: 'arms'`). The figure stands still under them and only the arms act, so that the camera has no
 * movement it did not ask for: no breath, no sway, no recoil. Those are the game's.
 *
 * Everything is placed from the middle between the eyes, in metres (a gun has its own size): x to the left, y up, z
 * ahead. The gun is posed as a thing, `Frame` by `Frame`, and the hands go where they are on it. Which gun that is the
 * character is told (`Workplace.gun`, `Flexoid.armed`), and the clip is baked for it: its own fore-end, magazine and
 * sights. A frame of a hand is that of its grip point: +Y out of the fist past the thumb, +Z the knuckles' way, and
 * the palm faces the right (-X) in a left hand.
 */
type V3 = [number, number, number];
export interface Frame3 {
  p: Vector3;
  q: Quaternion;
}
/** A frame from its place, and the ways its +Z and (as nearly as may be) its +Y point. */
export const fr = (p: V3, fwd: V3 = [0, 0, 1], up: V3 = [0, 1, 0]): Frame3 => {
  const z = new Vector3(...fwd).normalize(), y = new Vector3(...up);
  y.addScaledVector(z, -y.dot(z)).normalize();
  return { p: new Vector3(...p), q: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z)) };
};
export const on = (a: Frame3, b: Frame3): Frame3 => ({ p: b.p.clone().applyQuaternion(a.q).add(a.p), q: a.q.clone().multiply(b.q) });
export const moved = (a: Frame3, d: V3, k = 1): Frame3 => ({ p: a.p.clone().addScaledVector(new Vector3(...d), k), q: a.q });

export type Key = [t: number, frame: Frame3];
/** Through frames at their times: the place on one smooth curve, the turn from each to the next. */
export function path(keys: Key[]): (t: number) => Frame3 {
  const [x, y, z] = [0, 1, 2].map((c) => curve(keys.map(([t, f]) => [t, f.p.getComponent(c)] as [number, number])));
  return (t) => {
    let i = 0;
    while (i < keys.length - 2 && t >= keys[i + 1][0]) i++;
    const a = keys[i], b = keys[Math.min(keys.length - 1, i + 1)];
    return { p: new Vector3(x(t), y(t), z(t)), q: a[1].q.clone().slerp(b[1].q, a === b ? 0 : smoothstep(a[0], b[0], t)) };
  };
}

// ---- the hands on a gun -------------------------------------------------------------------------

/** The palm of a closed hand from its grip point. */
const PALM = 0.0165;
/** A left hand under a thing, its palm up and a little to the right: where it is on a fore-end. It lies across it aslant, the fingers ahead and to the right, as a forearm from behind brings it (square to the barrel the wrist would bend 77 degrees). */
const UNDER = (at: V3): Frame3 => {
  const palm = new Vector3(-0.42, 0.9, 0).normalize(), x = palm.clone().negate(), y = new Vector3(0, 0, 1).applyAxisAngle(palm, 34 * DEG), z = new Vector3().crossVectors(x, y);
  return { p: new Vector3(...at).addScaledVector(palm, -PALM * 0.6), q: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)) };
};
/** Over a thing from the left and above, the fingers to its right and the thumb back: on a charging handle, on a slide. */
const OVER = (at: V3): Frame3 => ({ p: new Vector3(...at).add(new Vector3(0.012, PALM * 0.7, 0)), q: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, -1), new Vector3(-1, 0, 0))) });
/** The other side of the fist on a pistol: the palm on the left of the grip, the fingers round the front of the first hand's. */
const BESIDE = (at: V3): Frame3 => fr([at[0] + 0.03, at[1] - 0.012, at[2] - 0.002], [-0.35, -0.12, 0.93], [0.12, 0.95, 0.2]);

/** What of a gun the other hand goes to. */
export type GunSpot = 'fore' | 'magazine' | 'handle' | 'shell';
/** Where the grip point of the other hand is on a gun, and how it is turned, for each of those: in the gun's own frame. A magazine in that hand lies in it the same way. */
export function handOn(id: GunId, spot: GunSpot): Frame3 {
  const g = GUNS[id];
  if (spot === 'fore') return g.long ? UNDER(g.fore) : BESIDE(g.fore);
  if (spot === 'handle') return id === 'pumpgun' ? UNDER(g.fore) : OVER(g.handle);
  // (a shell stands out of the front of the fist, or there would be none to see)
  if (spot === 'shell') return UNDER([g.magazine[0], g.magazine[1], g.magazine[2] - 0.05]);
  if (id === 'lmg' || !g.long) return UNDER(g.magazine);
  // (round the magazine from its left, in line with it)
  return fr(g.magazine, [0, 0.12, 1], [-g.out[0], -g.out[1], -g.out[2]]);
}

interface Looks {
  hip: Frame3;
  sights: Frame3;
  low: Frame3;
  sprint: Frame3;
  work: Frame3;
  tipped: Frame3;
  cock: Frame3;
}
/** Where a gun is before the eyes: at the hip, at the eye, out of sight, across the body on the run, up and rolled to be worked on, turned over to be fed from below, and held off for its handle to be reached. */
function looks(g: Gun, size = 1): Looks {
  // (a small body's arms are short and its gun as long: it is held nearer)
  const n = 0.5 * Math.min(0, size - 1.02);
  return g.long
    ? {
        hip: fr([-0.086, -0.205, 0.172 + n], [0.05, 0.035, 1], [0.03, 1, 0]),
        sights: { p: new Vector3(-g.eye[0], -g.eye[1], -g.eye[2]), q: new Quaternion() },
        low: fr([-0.1, -0.46, 0.14], [0.12, -0.75, 1], [0, 1, 0]),
        sprint: fr([-0.085, -0.235, 0.24], [0.86, 0.16, 0.6], [0.05, 1, 0.1]),
        work: fr([-0.095, -0.095, 0.25 + n], [0.2, 0.3, 1], [-0.55, 1, 0]),
        tipped: fr([-0.085, -0.1, 0.25 + n], [0.3, 0.16, 1], [-1, 0.6, 0]),
        cock: fr([-0.055, -0.175, 0.37 + n], [0.12, 0.12, 1], [-0.3, 1, 0]),
      }
    : {
        hip: fr([-0.055, -0.165, 0.4], [0.04, 0.03, 1], [0.03, 1, 0]),
        sights: { p: new Vector3(-g.eye[0], -g.eye[1], -g.eye[2]), q: new Quaternion() },
        low: fr([-0.08, -0.45, 0.28], [0.1, -0.8, 1], [0, 1, 0]),
        sprint: fr([-0.05, -0.2, 0.34], [0.35, 0.75, 0.7], [0.1, 0.6, -0.75]),
        work: fr([-0.05, -0.055, 0.35], [0.2, 0.36, 1], [-0.3, 1, 0]),
        tipped: fr([-0.05, -0.055, 0.35], [0.2, 0.36, 1], [-0.3, 1, 0]),
        cock: fr([-0.04, -0.12, 0.4], [0.16, 0.2, 1], [-0.25, 1, 0]),
      };
}
/** The pouches on the belt, under the picture on the left: where a magazine, a shell or a grenade comes from. */
const BELT = fr([0.17, -0.52, 0.14], [0.1, -0.35, 1], [0, 1, 0.3]);

export const gunOf = (p: Pose): GunId => p.work.gun ?? 'carbine';

/** The body under the arms: standing and still, the left shoulder brought forward for a long gun, the head level. */
function still(p: Pose, long: boolean): void {
  p.spine(0, long ? -30 : -6, 0);
  p.head(0, long ? 30 : 6, 0);
  p.headLevel = 1;
  p.arm('L', { raise: -70, elbow: 20, shrug: 6 }).arm('R', { raise: -70, elbow: 20, shrug: 4 });
}
/** The hand of that side with its grip point at a frame, for what is in it to lie so: before the eyes, in metres; or from the chest and square to the world ('body'), or from the floor under the figure. */
export function hand(p: Pose, side: 'L' | 'R', f: Frame3, elbow: V3, roll = 0, space: 'view' | 'body' | 'world' = 'view'): void {
  const s = side === 'L' ? 1 : -1, K = p.size, y = new Vector3(0, 1, 0).applyQuaternion(f.q), z = new Vector3(0, 0, 1).applyQuaternion(f.q);
  p.reach(side, { at: [(s * f.p.x) / K, f.p.y / K, f.p.z / K], space, point: 'grip', elbow, roll });
  p.grip(side, { up: y.toArray(), fwd: z.toArray(), lead: 'fwd' });
}
/** Both hands on a gun at `g`: the first round its grip with a finger on the trigger (`pull` 0..1, or off it: -1), the other at `l`. */
function armed(p: Pose, id: GunId, g: Frame3, l: Frame3, o: { curl?: number; pull?: number; roll?: number } = {}): void {
  still(p, GUNS[id].long);
  hand(p, 'R', g, [0.75, -1, -0.35]);
  hand(p, 'L', l, [0.55, -1, -0.1], o.roll ?? 60);
  const pull = o.pull ?? 0;
  p.fingers('R', 0.88, pull < 0 ? 0.22 : 0.46 + 0.16 * pull).fingers('L', o.curl ?? 0.72);
}

// ---- the clips ----------------------------------------------------------------------------------

/** The left hand by its stations: on the gun (which moves under it), or in a place before the eyes. */
type Stop = [t: number, at: GunSpot | Frame3, off?: V3];
function other(id: GunId, stops: Stop[], gun: (t: number) => Frame3): (t: number) => Frame3 {
  // (each station as it is at the moment asked for: a hand on its way to a gun that turns goes to where that is)
  return (t) => path(stops.map(([at, to, off]) => {
    const f = typeof to === 'string' ? on(gun(t), off ? moved(handOn(id, to), off) : handOn(id, to)) : off ? moved(to, off) : to;
    return [at, f] as Key;
  }))(t);
}
const spring = (k: number): V3 => [0, 0, -k];

/** From one place of the gun to another with both hands on it. */
const shift = (label: string, duration: number, from: keyof Looks, to: keyof Looks, o: Partial<ClipDef> = {}, late = 0): ClipDef => ({
  label, group: 'View', duration, loop: false, holds: true, body: 0, sized: true, fine: true,
  fn: (p, t) => {
    const id = gunOf(p), at = looks(GUNS[id], p.size), g = path(late ? [[0, at[from]], [duration - late, at[to]], [duration, at[to]]] : [[0, at[from]], [duration, at[to]]])(t);
    armed(p, id, g, on(g, handOn(id, 'fore')), { pull: to === 'sprint' || to === 'low' ? -1 : 0 });
  },
  ...o,
});
const hold = (label: string, duration: number, at: keyof Looks): ClipDef => ({
  label, group: 'View', duration, loop: true, body: 0, sized: true,
  fn: (p) => {
    const id = gunOf(p), g = looks(GUNS[id], p.size)[at];
    armed(p, id, g, on(g, handOn(id, 'fore')), { pull: at === 'sprint' ? -1 : 0 });
  },
});
const FIRE = 0.2;
/** One round: the trigger and the bolt, and the hands where they are. */
const fire = (label: string, at: 'hip' | 'sights'): ClipDef => ({
  label, group: 'View', duration: FIRE, loop: false, body: 0, sized: true, fine: true,
  fn: (() => {
    const k = curve([[0, 1], [0.07, 1], [FIRE, 0]]);
    return (p: Pose, t: number) => {
      const id = gunOf(p), g = looks(GUNS[id], p.size)[at];
      armed(p, id, g, on(g, handOn(id, 'fore')), { pull: k(t) });
    };
  })(),
  works: [{ part: 'trigger', keys: [[0, 1], [0.07, 1], [0.16, 0]] }, { part: 'bolt', keys: [[0, 0], [0.034, 1], [0.05, 1], [0.1, 0]] }],
});
const RACK = 0.55, PUMP: [number, number][] = [[0, 0], [0.08, 0], [0.21, 1], [0.26, 1], [0.4, 0], [RACK, 0]];
/** The pump hauled back and shoved home by the hand on it (of a gun with none: the handle that cocks it). */
const rack = (label: string, at: 'hip' | 'sights'): ClipDef => ({
  label, group: 'View', duration: RACK, loop: false, body: 0, sized: true, fine: true,
  fn: (() => {
    const k = curve(PUMP);
    return (p: Pose, t: number) => {
      const id = gunOf(p), gun = GUNS[id], g = looks(gun, p.size)[at], back = (gun.moves.handle ?? gun.moves.bolt).slide![2];
      const l = on(g, id === 'pumpgun' ? moved(handOn(id, 'fore'), [0, 0, back * k(t)]) : path([[0, handOn(id, 'fore')], [0.08, moved(handOn(id, 'handle'), [0, 0, 0])], [0.21, moved(handOn(id, 'handle'), [0, 0, back])], [0.3, moved(handOn(id, 'handle'), [0.02, 0.02, back])], [RACK, handOn(id, 'fore')]])(t));
      armed(p, id, g, l, { pull: -1 });
    };
  })(),
  works: [{ part: 'handle', keys: PUMP }, { part: 'bolt', keys: PUMP }],
});

/** The moments of a reload: the hand on the old magazine, out, let go out of sight, the new one had, home; and for an empty gun the handle taken and let go. */
export const RELOAD = { on: 0.42, out: 0.5, clear: 0.62, gone: 0.95, had: 1.05, at: 1.42, home: 1.56, grab: 1.98, back: 2.14, shut: 2.18, whole: 2.1, empty: 2.75 };
const reload = (label: string, empty: boolean): ClipDef => {
  const R = RELOAD, D = empty ? R.empty : R.whole, last = 2.3;
  return {
    label, group: 'View', duration: D, loop: false, body: 0, sized: true, fine: true,
    fn: (() => {
      // the magazine going home lifts the gun, the handle hauled back tugs it: what the hands do to it, no recoil
      const seat = curve([[R.home - 0.05, 0], [R.home, 1], [R.home + 0.16, 0]]), tug = curve([[R.grab, 0], [R.back, 1], [R.back + 0.16, 0]]), rip = curve([[R.on, 0], [R.out + 0.03, 1], [R.clear + 0.1, 0]]);
      return (p: Pose, t: number) => {
        const id = gunOf(p), gun = GUNS[id], at = looks(gun, p.size), out = gun.out;
        const base = path([[0, at.hip], [0.36, at.work], [1.62, at.work], ...(empty ? ([[1.92, at.cock], [last, at.cock]] as Key[]) : []), [D - 0.06, at.hip], [D, at.hip]]);
        const g = (u: number) => { const f = base(u); return moved(f, [0, 0.012 * seat(u) - 0.008 * rip(u), (empty ? -0.014 * tug(u) : 0)]); };
        const down = (k: number): V3 => [out[0] * k, out[1] * k, out[2] * k];
        const slide = (gun.moves.handle ?? gun.moves.bolt).slide!, back: V3 = [slide[0], slide[1], slide[2]];
        const stops: Stop[] = [
          [0, 'fore'], [0.08, 'fore'], [R.on, 'magazine'], [R.out, 'magazine'], [R.clear, 'magazine', down(0.13)], [R.gone, BELT], [R.had, BELT],
          [1.3, 'magazine', down(0.14)], [R.at, 'magazine', down(0.05)], [R.home, 'magazine'], [R.home + 0.08, 'magazine'],
        ];
        if (empty) stops.push([R.grab - 0.04, 'handle', [0.02, 0.02, 0]], [R.grab, 'handle'], [R.back, 'handle', back], [R.back + 0.12, 'handle', [0.035, 0.03, back[2] - 0.03]]);
        stops.push([D - 0.14, 'fore'], [D, 'fore']);
        const l = other(id, stops, g)(t);
        const grab = clamp(smoothstep(0.08, 0.2, t) * (1 - smoothstep(0.3, R.on, t)) + smoothstep(R.gone - 0.1, R.gone, t) * (1 - smoothstep(R.gone, R.had, t)) + smoothstep(R.home + 0.08, R.home + 0.2, t) * (1 - smoothstep(empty ? R.grab - 0.1 : D - 0.24, empty ? R.grab : D - 0.12, t)), 0, 1);
        armed(p, id, g(t), l, { pull: -1, curl: 0.74 - 0.42 * grab });
      };
    })(),
    works: [
      { part: 'magazine', held: [[R.out, R.gone], [R.had, R.home]], gone: [[R.gone, R.had]] },
      ...(empty ? ([{ part: 'bolt', keys: [[0, 1], [R.back, 1], [R.shut, 0], [R.empty, 0]] }, { part: 'handle', keys: [[0, 0], [R.grab, 0], [R.back, 1], [R.shut + 0.02, 0], [R.empty, 0]] }] as GunWork[]) : []),
    ],
  };
};

const SHELL = { had: 0.12, at: 0.44, home: 0.56, all: 0.76 };
const shell = (label: string, duration: number, from: 'in' | 'on' | 'out'): ClipDef => ({
  label, group: 'View', duration, loop: from === 'on', ...(from === 'in' ? { holds: true } : {}), body: 0, sized: true, fine: true,
  fn: (p, t) => {
    const id = gunOf(p), gun = GUNS[id], at = looks(gun, p.size), S = SHELL;
    const g = from === 'on' ? () => at.tipped : from === 'in' ? path([[0, at.hip], [duration, at.tipped]]) : path([[0, at.tipped], [duration, at.hip]]);
    const way = (gun.moves.shell?.slide ?? [0, 0.02, 0.05]) as V3;
    const stops: Stop[] = from === 'in' ? [[0, 'fore'], [duration, BELT]] : from === 'out' ? [[0, BELT], [duration, 'fore']] : [[0, BELT], [S.had, BELT], [S.at, 'shell', [0, -0.03, -0.03]], [S.at + 0.05, 'shell'], [S.home, 'shell', way], [S.all, BELT]];
    armed(p, id, g(t), other(id, stops, g)(t), { pull: -1, curl: from === 'on' ? 0.8 - 0.3 * smoothstep(S.home, S.home + 0.08, t) * (1 - smoothstep(S.all - 0.08, S.all, t)) : 0.6 });
  },
  works: from === 'on' ? [{ part: 'shell', held: [[SHELL.had, SHELL.home]] }] : undefined,
});

/** Where the face of a breaching charge meets the door in `ViewPlant`, from the eyes: to the left, up, ahead. */
export const VIEW_DOOR: V3 = [-0.02, -0.1, 0.5];

export const VIEW: Record<string, ClipDef> = {
  ViewIdle: hold('View: ready', 3, 'hip'),
  ViewRaise: shift('View: gun up', 0.45, 'low', 'hip', { holds: false }, 0.06),
  ViewLower: shift('View: gun down', 0.35, 'hip', 'low'),
  ViewAim: shift('View: into the sights', 0.22, 'hip', 'sights'),
  ViewUnaim: shift('View: out of the sights', 0.22, 'sights', 'hip', { holds: false }),
  ViewFire: fire('View: fire', 'hip'),
  ViewFireAim: fire('View: fire, in the sights', 'sights'),
  ViewRack: rack('View: work the pump', 'hip'),
  ViewRackAim: rack('View: work the pump, in the sights', 'sights'),
  ViewReload: reload('View: reload, a round left', false),
  ViewReloadEmpty: reload('View: reload, empty', true),
  ViewShellIn: shell('View: turn the gun over to load', 0.4, 'in'),
  ViewShell: shell('View: load a shell', SHELL.all, 'on'),
  ViewShellOut: shell('View: done loading', 0.4, 'out'),
  ViewSprintIn: shift('View: into the sprint', 0.25, 'hip', 'sprint'),
  ViewSprint: hold('View: sprint carry', 2, 'sprint'),
  ViewSprintOut: shift('View: out of the sprint', 0.22, 'sprint', 'hip', { holds: false }),

  ViewMelee: {
    label: 'View: strike with the gun',
    group: 'View', duration: 0.7, loop: false, body: 0, sized: true, fine: true,
    fn: (p, t) => {
      const id = gunOf(p), at = looks(GUNS[id], p.size), long = GUNS[id].long;
      // drawn back to the right shoulder, and the butt driven out across the picture; a pistol goes out in the fist
      const wound = long ? fr([-0.15, -0.2, 0.12], [0.55, 0.35, 0.8], [-0.2, 1, 0]) : fr([-0.13, -0.06, 0.24], [0.1, 0.7, 0.7], [0, 0.7, -0.7]);
      const hit = long ? fr([-0.02, -0.12, 0.34], [0.96, 0.34, -0.16], [-0.3, 1, 0.2]) : fr([0.02, -0.06, 0.5], [0.55, -0.1, 0.85], [0.35, 0.95, 0]);
      const past = long ? fr([0.04, -0.15, 0.31], [0.93, 0.24, -0.36], [-0.3, 1, 0.2]) : fr([0.08, -0.15, 0.44], [0.75, -0.35, 0.6], [0.45, 0.9, 0]);
      const g = path([[0, at.hip], [0.13, wound], [0.24, hit], [0.33, past], [0.64, at.hip], [0.7, at.hip]])(t);
      armed(p, id, g, on(g, handOn(id, 'fore')), { pull: -1 });
    },
  },

  ViewThrow: {
    label: 'View: throw a grenade',
    group: 'View', duration: 1.75, loop: false, body: 0, sized: true, fine: true,
    fn: (p, t) => {
      const id = gunOf(p), at = looks(GUNS[id], p.size), long = GUNS[id].long;
      // the gun stays in its fist, low and laid over; the other hand has a grenade from the belt, the pin drawn on the
      // finger that lies along the gun, and throws it from beside the ear
      const aside = long ? fr([-0.115, -0.25, 0.19], [0.24, 0.42, 1], [0.35, 1, 0]) : fr([-0.1, -0.2, 0.36], [0.25, 0.5, 1], [0.3, 1, 0]);
      const g = path([[0, at.hip], [0.35, aside], [1.4, aside], [1.75, at.hip]]);
      const before = fr([0.03, -0.12, 0.38], [-0.55, 0.1, 0.8], [-0.1, 1, -0.1]), drawn = fr([0.1, -0.085, 0.35], [-0.5, 0.15, 0.8], [0, 1, -0.1]);
      const back = fr([0.2, 0.02, 0.1], [-0.15, 0.65, 0.75], [0.1, 0.8, -0.6]), off = fr([0.1, 0.05, 0.47], [-0.15, 0.1, 1], [0.05, 0.9, 0.42]), after = fr([0.0, -0.2, 0.46], [-0.4, -0.65, 0.65], [-0.1, 0.6, 0.8]);
      const l = other(id, [[0, 'fore'], [0.06, 'fore'], [0.32, BELT], [0.4, BELT], [0.66, before], [0.72, before], [0.86, drawn], [1.02, back], [1.08, back], [1.2, off], [1.33, after], [1.66, 'fore'], [1.75, 'fore']], g)(t);
      const open = smoothstep(1.17, 1.22, t) * (1 - smoothstep(1.45, 1.6, t)), grab = smoothstep(0.08, 0.2, t) * (1 - smoothstep(0.32, 0.4, t));
      armed(p, id, g(t), l, { pull: -1, curl: 0.72 - 0.55 * open - 0.4 * grab });
    },
    works: [{ part: 'pin', keys: [[0, 0], [0.72, 0], [0.84, 1]], gone: [[0.86, 9]] }, { part: 'lever', keys: [[0, 0], [1.2, 0], [1.26, 1]] }],
  },

  ViewInject: {
    label: 'View: inject',
    group: 'View', duration: 2.1, loop: false, body: 0, sized: true, fine: true,
    fn: (p, t) => {
      // the left arm laid across before the eyes, the inside of it up, and the injector put to it with the right
      const lowL = fr([0.2, -0.55, 0.2], [0, 0, 1]), lowR = fr([-0.2, -0.55, 0.2], [0, 0, 1], [0, 1, 0]);
      const arm = fr([-0.12, -0.13, 0.43], [-0.92, 0.2, 0.3], [-0.2, 0.25, -0.95]);
      const over = fr([-0.085, 0.005, 0.37], [0.2, 0.05, 1], [0.62, -0.78, 0.05]), to = fr([-0.058, -0.05, 0.4], [0.2, 0.05, 1], [0.62, -0.78, 0.05]);
      still(p, false);
      hand(p, 'L', path([[0, lowL], [0.45, arm], [1.62, arm], [2.05, lowL], [2.1, lowL]])(t), [0.9, -0.75, 0], 60);
      hand(p, 'R', path([[0, lowR], [0.55, over], [0.68, over], [0.78, to], [1.4, to], [1.56, over], [2.0, lowR], [2.1, lowR]])(t), [1, -0.2, -0.2]);
      const squeeze = smoothstep(0.8, 0.9, t) * (1 - smoothstep(1.35, 1.45, t));
      p.fingers('R', 0.8, 0.55 + 0.3 * squeeze).fingers('L', 0.4 + 0.35 * smoothstep(0.6, 0.8, t) * (1 - smoothstep(1.4, 1.7, t)));
    },
  },

  ViewPlant: {
    label: 'View: stick a charge to a door',
    group: 'View', duration: 2.3, loop: false, body: 0, sized: true, fine: true,
    fn: (p, t) => {
      // carried up by its handle with the other hand on its edge, pressed on flat, the switch on it thrown
      const [X, Y, Z] = VIEW_DOOR, face = CHARGE_FACE, lowR = fr([-0.1, -0.6, 0.24], [0, 0.4, 1]), lowL = fr([0.18, -0.6, 0.22], [0, 0, 1]);
      const near = fr([X, Y - 0.05, Z - face - 0.14], [0, 0.1, 1]), set = fr([X, Y, Z - face]), done = fr([X - 0.02, Y - 0.06, Z - face - 0.13], [0.1, 0.1, 1]);
      const edge = (f: Frame3, k = 0): Frame3 => on(f, fr([0.125 + k, 0.0, face - 0.03], [-0.25, 0.25, 0.95], [0.1, 1, 0]));
      const c = path([[0, lowR], [0.5, near], [0.62, near], [0.8, set], [2.3, set]]);
      const r = path([[0, lowR], [0.5, near], [0.62, near], [0.8, set], [1.02, set], [1.25, done], [1.7, lowR], [2.3, lowR]]);
      const at = fr([X + 0.022, Y + 0.075, Z - face - 0.03], [-0.55, 0.25, 0.8], [0.3, 0.9, -0.2]), l = path([[0, lowL], [0.5, edge(c(t))], [1.05, edge(c(t))], [1.36, moved(at, [0.02, 0.015, -0.03])], [1.46, at], [1.54, moved(at, [0, -0.012, 0])], [1.66, moved(at, [0.02, 0, -0.06])], [2.25, lowL], [2.3, lowL]]);
      still(p, false);
      hand(p, 'R', r(t), [0.9, -0.8, -0.3]);
      hand(p, 'L', l(t), [0.9, -0.7, 0], 10);
      const flip = smoothstep(1.1, 1.3, t) * (1 - smoothstep(1.75, 1.95, t));
      p.fingers('R', 0.8 - 0.45 * smoothstep(1.0, 1.1, t)).fingers('L', 0.3 + 0.5 * flip, 0.3 - 0.1 * flip);
    },
    works: [{ part: 'switch', keys: [[0, 0], [1.47, 0], [1.54, 1]] }],
  },
};
for (const [name, def] of Object.entries(VIEW)) {
  if (!def.works) delete def.works;
  if (name !== 'ViewInject' && name !== 'ViewPlant') def.armed = true;
}

const L = 'LeftHand' as const, Rh = 'RightHand' as const;
/** The moments of the view clips. */
export const VIEW_MARKS: Record<string, ClipMark[]> = {
  ViewFire: [{ t: 0, kind: 'launch', bone: Rh }],
  ViewFireAim: [{ t: 0, kind: 'launch', bone: Rh }],
  ViewRack: [{ t: 0.21, kind: 'reach', bone: L }, { t: 0.4, kind: 'stow', bone: L }],
  ViewRackAim: [{ t: 0.21, kind: 'reach', bone: L }, { t: 0.4, kind: 'stow', bone: L }],
  ViewReload: [{ t: RELOAD.on, kind: 'reach', bone: L }, { t: RELOAD.out, kind: 'take', bone: L }, { t: RELOAD.gone, kind: 'release', bone: L }, { t: RELOAD.had, kind: 'take', bone: L }, { t: RELOAD.home, kind: 'stow', bone: L }],
  ViewReloadEmpty: [{ t: RELOAD.on, kind: 'reach', bone: L }, { t: RELOAD.out, kind: 'take', bone: L }, { t: RELOAD.gone, kind: 'release', bone: L }, { t: RELOAD.had, kind: 'take', bone: L }, { t: RELOAD.home, kind: 'stow', bone: L }, { t: RELOAD.grab, kind: 'reach', bone: L }, { t: RELOAD.shut, kind: 'stow', bone: L }],
  ViewShell: [{ t: SHELL.had, kind: 'take', bone: L }, { t: SHELL.home, kind: 'stow', bone: L }],
  ViewMelee: [{ t: 0.24, kind: 'strike', bone: Rh }],
  ViewThrow: [{ t: 0.4, kind: 'take', bone: L }, { t: 0.72, kind: 'reach', bone: L }, { t: 1.2, kind: 'launch', bone: L }],
  ViewInject: [{ t: 0.78, kind: 'reach', bone: Rh }, { t: 1.4, kind: 'release', bone: Rh }],
  ViewPlant: [{ t: 0.8, kind: 'reach', bone: Rh }, { t: 1.02, kind: 'release', bone: Rh }, { t: 1.47, kind: 'reach', bone: L }],
};
