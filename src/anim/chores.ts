import { breath, looks, lookWith, shifts, shiftWith } from './living';
import { Quaternion, Vector3 } from 'three';
import { clamp, DEG, lerp, smoothstep, TAU, hyp } from '../core/math';
import { curve, Pose } from './pose';
import { ClipDef, ClipPlace, ClipTakes, stride, Workplace } from './gait';
import { mix3, mixArm, pulse, REST, stand, swung, V3, weigh } from './story';
import { SLUNG } from '../hold';
import { BARROW, BIKE, BINOCULARS, BOTTLE, CHAINSAW, CHISEL, EXTINGUISHER, GAUGE, JACKHAMMER, GRAINSACK, JUG, MAGNIFIER, PADDLE, SYRINGE, TELESCOPE } from '../props';
import { late, settle } from './weight';

/**
 * The work of a house and an office: cooking, cleaning and writing. Loops, each at a thing that stands in the
 * world (a pot, a board, a floor, a table, a desk), so the hands are placed from the floor (`space: 'world'`)
 * and stay on their thing while the body works behind them.
 *
 * What stands where, for a figure at the origin facing +Z (x to its left; `WORKPLACES` in clips.ts says it to a game and
 * `SETS` in demo/props.ts draws it): a pot 26 cm across with its rim at 0.95 m and its middle 0.42 m ahead, the handle on
 * the left; a board at 0.92 m on a table of 0.90 m, what is cut lying across it 0.42 m ahead; a broom of 1.3 m. These have
 * their own size, whoever works at them: the lengths are metres and not the figure's (`Pose.size`), so a small body
 * reaches up to a table that a tall one bends to. The desk of `Write` is the seat's, and a seat is as big as who sits on it.
 *
 * And jobs done with a thing of the library's that were posed to it from the start: a bar borne down on (`Lever`),
 * a kettle tipped over a cup (`Pour`), shoots cut with shears (`Prune`), a pail carried at the side (`CarryHung`), a sack over a shoulder (`CarryShoulder`),
 * taken up onto it from the floor and stood there again (`ShoulderSack`, `SetDownSack`), a tied one in both arms (`CarryArms`) and tugged at (`TugSack`),
 * a hand telescope put to the eye (`Spyglass`).
 */

const _chest = new Quaternion(), _v = new Vector3();
const _up = new Vector3(), _fw = new Vector3(), UP = new Vector3(0, 1, 0), ACROSS = new Vector3(1, 0, 0);
/** The way a sack's +Y and +Z go when it is upright as a back has it, turned `turn` degrees about its upright (180: its bulk ahead of the fist, not behind) and leant `lean` degrees (its top toward +Z); `fling`: its foot swung out from the fist by that many degrees, as a sack swung round has it. */
const sackUp = (turn: number, lean = 0, out = new Vector3(), fling = 0): Vector3 => out.set(0, Math.sin(SLUNG), -Math.cos(SLUNG)).applyAxisAngle(ACROSS, fling * DEG).applyAxisAngle(UP, turn * DEG).applyAxisAngle(ACROSS, lean * DEG);
const sackFwd = (turn: number, lean = 0, out = new Vector3(), fling = 0): Vector3 => out.set(0, Math.cos(SLUNG), Math.sin(SLUNG)).applyAxisAngle(ACROSS, fling * DEG).applyAxisAngle(UP, turn * DEG).applyAxisAngle(ACROSS, lean * DEG);
/** When the hand of `ShoulderSack` has the neck of the sack, and when that of `SetDownSack` lets it go: seconds into the clip. */
export const SACK_TIMES = { take: 0.5, leave: 1.22 };
/** Where the sack of those two stands: its grip point (the neck, where the fist has it) from the figure's place, its bulk ahead of that and its foot on the floor. */
export const SACK_STANDS: ClipPlace = { thing: 'floor: the sack stands here before the feet, the fist on its neck at this point and its bulk beyond', at: [-0.12, 0.478, 0.27], prop: 'sack', up: sackUp(180).toArray(), fwd: sackFwd(180).toArray() };
/** The tied sack of `CarryArms` on the chest: its foot before the belt and its top leant back to the breast. */
/**
 * The basket of `CarryCrook` on the forearm it hangs from: the hoop over the arm a hand's breadth before the elbow, the
 * arm through it (the basket's own x along the forearm), let hang from there.
 */
export const BASKET_BORNE = { prop: 'basket' as const, bone: 'RightLowerArm' as const, spot: 'crook', at: [-0.07, 0, 0] as V3, up: [0, -0.63, 0.77] as V3, fwd: [0, -0.77, -0.63] as V3, hangs: true as const };
/** The crate of `Carry` on the chest: its foot, between the palms. */
export const CRATE_BORNE = { prop: 'crate' as const, bone: 'Chest' as const, spot: 'foot', at: [0, -0.22, 0.27] as V3, up: [0, 1, 0] as V3, fwd: [0, 0, 1] as V3 };
export const SACK_BORNE = { prop: 'grainsack' as const, bone: 'Chest' as const, spot: 'foot', at: [0.01, -0.43, 0.25] as V3, up: [0, Math.cos(9 * DEG), -Math.sin(9 * DEG)] as V3, fwd: [0, Math.sin(9 * DEG), Math.cos(9 * DEG)] as V3 };
/** The sack in the fist: upright and turned as told while it swings (`turn`, degrees about its upright), and as the chest has it once it is on the back (`on` 0..1: `SLUNG` in props.ts). */
/** How far the hips go down to a sack on the floor: its neck is as high for anyone, so the taller the body the further (reference metres). */
const sackDeep = (p: Pose): number => 0.3 + 0.62 * Math.max(0, p.size - 0.98);
/**
 * The tied sack two contest (`TugSack`): where it stands, by its cord, its broad faces to the front and the back; and
 * where the fist has it, in the cloth of its shoulder on that arm's side. Whoever faces the other way with the same
 * sack before them has its other shoulder.
 */
export const SACK_TUGGED: ClipPlace = { thing: 'floor: a tied sack stands here before the feet, this point its cord and its foot on the floor under it, a broad face to whoever tugs at it', at: [0, GRAINSACK.tie, 0.46], prop: 'grainsack', up: [0, 1, 0], fwd: [0, 0, 1] };
export const SACK_SHOULDER: ClipPlace = { thing: 'the sack: its shoulder on the side of the arm that has it, the fist in the cloth there', at: [-GRAINSACK.shoulder[0], GRAINSACK.tie + GRAINSACK.shoulder[1], 0.46] };
const sackGrip = (p: Pose, turn: number, on: number, fling = 0): void => {
  const chest = _chest.copy(p.q.Hips).multiply(p.q.Spine).multiply(p.q.Chest);
  const aim = (v: Vector3): V3 => v.lerp(_v.copy(v).applyAxisAngle(UP, -turn * DEG).applyQuaternion(chest), on).normalize().toArray() as V3;
  p.grip('R', { up: aim(sackUp(turn, 0, _up, fling)), fwd: aim(sackFwd(turn, 0, _fw, fling)) });
};
const sin = Math.sin;
const cos = Math.cos;
/** A short dip and back with its lowest point at `at`: a knock, a cut. Down in `w` seconds, up again in rather more. */
const dip = (t: number, at: number, w: number) => (t < at ? smoothstep(at - w, at, t) : 1 - smoothstep(at, at + 1.6 * w, t));
export const unit = (v: V3): V3 => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
/**
 * A place in the character's space (x to its left) as a reach takes it (x to the arm's own side). With `size`
 * (`Pose.size`) the place is in metres whatever the size of the body.
 */
export const at = (side: 'L' | 'R', v: V3, size = 1): V3 => [((side === 'L' ? 1 : -1) * v[0]) / size, v[1] / size, v[2] / size];
/**
 * How much taller the body is than the one these tables suit, about -1 (1.55 m) to 1 (1.95 m): the work does not come up
 * to a tall body, so it bends its back and its knees to it, and a small one stands straight at it.
 */
const tall = (p: Pose) => clamp((p.size - 0.963) / 0.11, -1, 1.5);
/**
 * Both fists on a long stick, as a broom is held: the right near its top, the left `apart` down it. The top fist is
 * over [`over[0]`, `over[1]`] (to the left, ahead) at the height the stick's length puts it, with the tool's head at
 * `head`; all in metres from the figure's place. Gives the way the stick runs, from the top to the head.
 */
function onStick(p: Pose, over: [number, number], head: V3, stick: number, apart: number, o: { elbowR?: V3; elbowL?: V3; fwd?: V3; rollL?: number } = {}): V3 {
  const top: V3 = [over[0], head[1] + Math.sqrt(Math.max(0.01, stick * stick - (head[0] - over[0]) ** 2 - (head[2] - over[1]) ** 2)), over[1]];
  const dir = unit([head[0] - top[0], head[1] - top[1], head[2] - top[2]]);
  p.arm('R', { ...REST, shrug: 5 });
  p.reach('R', { at: at('R', top, p.size), space: 'world', point: 'grip', elbow: o.elbowR ?? [0.9, -0.3, -0.5], roll: -10 });
  p.arm('L', { ...REST, shrug: 3 });
  p.reach('L', { at: at('L', [top[0] + dir[0] * apart, top[1] + dir[1] * apart, top[2] + dir[2] * apart], p.size), space: 'world', point: 'grip', elbow: o.elbowL ?? [0.9, -0.5, -0.3], roll: o.rollL ?? -70 });
  p.grip('R', { up: [-dir[0], -dir[1], -dir[2]], fwd: o.fwd ?? [0, 0, 1] });
  p.fingers('both', 1);
  return dir;
}
/** A looping curve a moment late: what follows what leads. */
const late1 = (f: (u: number) => number, u: number, by: number) => f((((u - by) % 1) + 1) % 1);
/** The same where the work is `drop` metres lower than the clip was drawn at (`Workplace.height`): a lower top is as a taller body. */
const bent = (p: Pose, drop: number) => clamp((p.size - 0.963) / 0.11 + drop / 0.085, -1, 2.6);

/**
 * How far ahead of the cook's place the middle of the pot of `Stir` is: as the clip was drawn, the nearest and the
 * furthest an arm has it at (`Workplace.ahead`), and how far ahead of that place the edge of an open fire has to be
 * for the toes to be out of it (`Workplace.fire`).
 */
export const POT_AHEAD = { drawn: 0.42, near: 0.34, far: 0.6, feet: 0.34 };
/**
 * The pot of `Stir` as a character was told it is (`Flexoid.workAt`), or as the library's stands on its stove: the top
 * it stands on, its rim, half its width there, and how far ahead its middle is (`z`). Told an open fire it stands over
 * (`Workplace.fire`): `fire` is how far ahead the middle of that fire is, the cook's toes at its edge, and the pot is
 * as near to that middle as an arm has it.
 */
export const potAt = (w: Workplace = {}) => ((top, deep, fire) => ({ top, rim: top + deep, r: clamp(w.across ?? 0.26, 0.16, 0.5) / 2, handle: w.handle !== false, z: clamp(w.ahead ?? fire ?? POT_AHEAD.drawn, POT_AHEAD.near, POT_AHEAD.far), fire: fire === undefined ? undefined : Math.max(fire, clamp(w.ahead ?? fire, POT_AHEAD.near, POT_AHEAD.far)) }))(clamp(w.height ?? 0.8, 0.35, 1), clamp(w.deep ?? 0.15, 0.08, 0.4), w.fire === undefined ? undefined : Math.max(0, w.fire) / 2 + POT_AHEAD.feet);
/**
 * The cup `PourOut` pours into, which is not in the pourer's hands: what its foot is on (a table that was told,
 * `Workplace.height`, or the hand of whoever holds it out: 0.975 m as drawn), and its mouth, 10.2 cm over that.
 * `CUP` is where it is before the pourer, how far its mouth and its foot are from its grip point (the library's cup),
 * and how far off whoever holds one out stands, turned to the pourer (`apart`).
 */
export const CUP = { x: -0.04, z: 0.45, mouth: 0.057, foot: 0.045, held: 0.975, apart: 0.78 };
export const cupAt = (w: Workplace = {}) => ((foot) => ({ foot, mouth: foot + CUP.foot + CUP.mouth }))(clamp(w.height ?? CUP.held, 0.55, 1.15));
/**
 * Where `OfferCup` holds its cup out, by the cup's grip point: across from a pourer `CUP.apart` away, under the spout
 * of `PourOut` told the same height (`Workplace.height`: where the foot of the cup is, 0.975 m as drawn).
 */
export const cupOffered = (w: Workplace = {}): V3 => [-CUP.x, cupAt(w).foot + CUP.foot, CUP.apart - CUP.z];
/**
 * The pail of `SetDownPail` and `TakeUpPail`: where it stands, beside the right foot and a little ahead of it, clear of
 * the knee that bends; how far its foot hangs under the fist that has its bail (the library's pail); and when the hand
 * of the one takes the bail and that of the other lets it go, seconds into the clip.
 */
export const PAIL = { x: -0.37, z: 0.1, drop: 0.41, take: 0.8, leave: 1.15 };
/** What that pail stands on (`Workplace.height`: the floor as drawn; a bench, a cart's bed or a well's rim up to 0.9 m), and where the fist has its bail then. */
export const pailAt = (w: Workplace = {}) => ((foot) => ({ foot, fist: [PAIL.x, foot + PAIL.drop, PAIL.z] as V3 }))(clamp(w.height ?? 0, 0, 0.9));
const pailPlaces = (w?: Workplace): ClipPlace[] => ((c) => [
  { thing: 'the pail stands here, beside the foot of the arm that has it: this point the grip of its bail, where the fist has it, its foot straight under it', at: c.fist.map((v) => Math.round(v * 1000) / 1000) as V3, prop: 'bucket', up: [0, 0, 1], fwd: [0, -1, 0] },
  { thing: 'what the pail stands on, under the middle of its foot: the floor, or a bench, a cart or a rim that was told', at: [PAIL.x, c.foot, PAIL.z] as V3 },
])(pailAt(w));
/** The table of `Slice` and `Wipe`: how far its top is from the 0.90 m they were drawn at. */
export const tableAt = (w: Workplace = {}) => clamp(w.height ?? 0.9, 0.7, 1.05) - 0.9;
/** The desk of `Write`: its top in the lengths of a seat, which is as big as who sits on it (`size`: the rig's `K`), 0.74 as it was drawn. */
export const deskAt = (w: Workplace = {}, size = 1) => (w.height === undefined ? 0.74 : clamp(w.height / size, 0.6, 0.9));
const BENCH: [number, number] = [0.55, 1.15];
/** How far ahead the four work as they were drawn, or, for `Hammer` and `Chisel`, which are drawn at the hands' own height, as they work at a bench. */
export const BENCH_AHEAD = { Hammer: 0.38, Saw: 0.5, Forge: 0.46, Chisel: 0.36 };
/**
 * The top of a bench that a clip of a workshop was told (`Hammer`, `Saw`, `Forge`, `Chisel`; `Workplace.height`): from 0.55 to 1.15 m; and how far ahead
 * of the figure's place it is worked on (`ahead`), which an arm has from a little nearer than drawn (`was`) to as much further as somebody leans.
 */
export const benchTop = (w: Workplace, was: number): number => clamp(w.height ?? was, BENCH[0], BENCH[1]);
export const benchAhead = (w: Workplace, was: number): number => clamp(w.ahead ?? was, was - 0.06, was + 0.14);
/** The fall of a hammer or a mallet that has to meet a top: down on it a little before the mark, there for as long as a frame of a baked clip takes, a small rebound. */
export const falls = ((fall) => (u: number): number => Math.max(0, fall(u)))(curve([[0, 0], [0.38, 1], [0.53, 1.03], [0.645, 0], [0.715, 0], [0.78, 0.06], [0.87, 0]], true));
/** Was the clip told a height or how far ahead? If not it is as it was drawn. */
export const isTold = (w: Workplace): boolean => w.height !== undefined || w.ahead !== undefined;
/** How far somebody bends to a top `top` metres high: 0 at one as high as the wrists of bent arms, 1 and more where the back alone does not reach it, under 0 at a high one. */
export const stoop = (top: number, size: number): number => clamp((0.86 - top / size) / 0.3, -1, 1.2);
/** Whoever stands at a top that is `top` metres high: upright at one as high as the elbows, bent to a lower one, and under that the knees give. `far` metres further ahead than drawn, `h` the swing of what is in the hand, `jolt` its landing. */
export function atBench(p: Pose, top: number, far: number, h: number, jolt: number, turn = 0, look = 0): void {
  const low = stoop(top, p.size), down = Math.max(0, low), up = Math.min(0, low);
  p.hips(0, -0.045 - 0.13 * down + 0.008 * h - 0.012 * jolt, -0.06 * down + 0.2 * far, 6 + 15 * down + 3 * up + 20 * far, -2 * h, 0);
  p.spine(13 + 19 * down + 8 * up + 60 * far - 5 * h, -6 * h + turn, 0);
  p.head(18 + 2 * down - 3 * h, 2 * h + look, 0);
}
interface FaceOf { out: number; off: number }
/** Where the fist is for the face of a hammer or a mallet to be at `on`, face down: the face `out` metres up the haft, which goes along `up`, and `off` under it. */
export const behind = (on: V3, up: V3, { out, off }: FaceOf): V3 => {
  const l = Math.hypot(up[0], up[2]), s = up[1] / l;
  return [on[0] - out * up[0] - off * s * up[0], on[1] - out * up[1] + off * l, on[2] - out * up[2] - off * s * up[2]];
};
/** The faces of the library's hammer and of its mallet from the fist, so. */
export const HAMMER_FACE: FaceOf = { out: 0.183, off: 0.056 };
export const MALLET_FACE: FaceOf = { out: 0.262, off: 0.074 };
/** The library's hammer or mallet in the right fist: its face down on `on` (metres), the haft all but level (the knuckles clear of the top), and up beside the ear with `h` 0..1, the head of it a little `late`. */
export function hammers(p: Pose, face: FaceOf, on: V3, h: number, late: number): void {
  const level = unit([0.15, -0.1, 0.98]), low = behind(on, level, face);
  // (up beside the ear, which is further down and ahead the more the back is bent)
  const down = Math.max(0, stoop(on[1], p.size)), raised: V3 = [-0.3 - 0.04 * down, 1.3 * p.size + 0.4 * (on[1] - 0.76 * p.size) - 0.03 * down, 0.5 * on[2] - 0.02 + 0.16 * down];
  p.reach('R', { at: at('R', mix3(low, raised, h), p.size), space: 'world', point: 'grip', elbow: [0.7, -1, -0.2] });
  p.grip('R', swung(unit(mix3(level, [-0.3, 0.75, -0.55], late)), [1, 0, 0]));
}
/** The flat of the left hand on such a top, beside the work. */
export const steadies = (p: Pose, top: number, z: number, x = 0.13): void => {
  p.arm('L', { ...REST, wrist: [-35, 0, 0], shrug: 3 });
  p.reach('L', { at: at('L', [x, top + 0.066, z], p.size), space: 'world', point: 'grip', elbow: [0.8, -0.6, -0.2], roll: -75 });
  p.fingers('L', 0.3, 0.3, 0.3);
};
/** What `ChopLog` cuts: how far ahead of the figure's place the edge of the library's axe comes down, how high over the ground it stops as drawn, and where on the axe that edge is from the fist (out along the haft, and ahead of it). */
export const LOG = { z: 0.8, stop: 0.4, out: 0.6, edge: 0.138 };
/** How high over the ground that edge stops: `Workplace.height`, metres. */
export const logAt = (w: Workplace = {}) => clamp(w.height ?? LOG.stop, 0.2, 0.8);
const benched = (z: number): ClipTakes => ({ height: BENCH, ahead: [z - 0.06, z + 0.14] });
/** Which clips can be told where their work is, and from where to where (`ClipInfo.takes`). */
export const TAKES: Record<string, ClipTakes> = {
  Stir: { height: [0.35, 1], ahead: [POT_AHEAD.near, POT_AHEAD.far] },
  Slice: { height: [0.7, 1.05] },
  Wipe: { height: [0.7, 1.05] },
  Write: { height: [0.6, 0.9] },
  ChopLog: { height: [0.2, 0.8] },
  PourOut: { height: [0.55, 1.15] },
  OfferCup: { height: [0.55, 1.15] },
  SetDownPail: { height: [0, 0.9] },
  TakeUpPail: { height: [0, 0.9] },
  Hammer: benched(BENCH_AHEAD.Hammer),
  Saw: benched(BENCH_AHEAD.Saw),
  Forge: benched(BENCH_AHEAD.Forge),
  Chisel: benched(BENCH_AHEAD.Chisel),
};
const mm3 = (v: V3): V3 => v.map((x) => Math.round(x * 1000) / 1000) as V3;
/** The chisel of `Chisel`: which way it stands in the fist, up it. */
export const CHISEL_UP = unit([-0.1, 1, -0.15]);
/** Where it is struck, told a height or not. */
export const chiselHead = (w: Workplace): V3 => [0.02, benchTop(w, 1), benchAhead(w, BENCH_AHEAD.Chisel)];
/** What the work of a house is done at, for a figure that was told (`Flexoid.workAt`) and one that was not: in metres from the figure's place (to its left, up, ahead). */
export const WORKPLACES: Record<'ChopLog' | 'Stir' | 'Slice' | 'Wipe' | 'PourOut' | 'OfferCup' | 'SetDownPail' | 'TakeUpPail', (w?: Workplace) => ClipPlace[]> & Record<'Hammer' | 'Saw' | 'Forge' | 'Chisel', (w: Workplace) => ClipPlace[] | null> = {
  // (these four only where they were told: as they were drawn, `Hammer` and `Chisel` have no one place, and the other two theirs elsewhere)
  Hammer: (w) => (isTold(w) ? [{ thing: 'the top of the bench or the anvil: where the face of the hammer comes down on it', at: mm3([-0.04, benchTop(w, 0.8), benchAhead(w, BENCH_AHEAD.Hammer)]) }] : null),
  Saw: (w) => (isTold(w) ? [{ thing: 'the top of the board: where the saw goes through it', at: mm3([-0.14, benchTop(w, 0.72), benchAhead(w, BENCH_AHEAD.Saw)]) }] : null),
  Forge: (w) => (isTold(w) ? [{ thing: 'the anvil: the middle of its face', at: mm3([-0.03, benchTop(w, 0.76), benchAhead(w, BENCH_AHEAD.Forge) + 0.01]), prop: 'anvil', made: { tall: benchTop(w, 0.76) } }] : null),
  Chisel: (w) => (isTold(w) ? ((h, d) => [{ thing: 'the struck end of the chisel', at: mm3(h) }, { thing: 'the top of what is cut, under the edge of the chisel', at: mm3([h[0] - d * CHISEL_UP[0], h[1] - d * CHISEL_UP[1], h[2] - d * CHISEL_UP[2]]) }])(chiselHead(w), CHISEL.head + CHISEL.edge) : null),
  ChopLog: (w) => [{ thing: 'log on the ground, lying across: where the edge of the axe stops in it, a hand\'s breadth under its top', at: [0, logAt(w), LOG.z] }, { thing: 'ground: under the middle of the log', at: [0, 0, LOG.z] }],
  SetDownPail: pailPlaces,
  TakeUpPail: pailPlaces,
  PourOut: (w) => ((c) => [{ thing: 'cup: the middle of its mouth, which the spout pours into from 9 cm over it', at: [CUP.x, Math.round(c.mouth * 1000) / 1000, CUP.z] as V3 }, { thing: 'what the cup stands on, under its foot: a table, or the hand of whoever holds it out', at: [CUP.x, c.foot, CUP.z] as V3 }])(cupAt(w)),
  OfferCup: (w) => ((c) => [{ thing: 'the cup held out: the middle of its mouth, where it is filled', at: [c[0], Math.round((c[1] + CUP.mouth) * 1000) / 1000, Math.round(c[2] * 1000) / 1000] as V3 }])(cupOffered(w)),
  Stir: (w) => {
    // (a pot whose size or handle was told is the game's own: the library's is not stood there)
    const { top, rim, r, z, fire } = potAt(w), own = !!w && (w.across !== undefined || w.deep !== undefined || w.handle === false), mm = (v: number) => Math.round(v * 1000) / 1000;
    return [
      { thing: `pot, ${Math.round(r * 200)} cm across: the middle of its rim`, at: [0, mm(rim), mm(z)] },
      { thing: 'the handle of the pot, at its rim', at: [mm(r + 0.05), mm(rim - 0.005), mm(z)], ...(own ? {} : { prop: 'pot' as const }), up: [-1, 0, 0], fwd: [0, 0, 1] },
      // (over an open fire the pot stands on a trivet, which the library makes as high as it was told)
      fire === undefined ? { thing: 'the stove top the pot stands on, under its middle', at: [0, top, mm(z)] } : { thing: 'the trivet the pot stands on in the fire: the middle of its ring, under the pot', at: [0, top, mm(z)], prop: 'trivet' as const, made: { tall: top, across: mm(2 * r) } },
      ...(fire === undefined ? [] : [{ thing: 'the open fire under the pot: its middle on the ground, the toes of the cook at its edge', at: [0, 0, mm(fire)] as V3 }]),
    ];
  },
  Slice: (w) => [{ thing: 'chopping board: its top, under what is cut', at: [0, 0.92 + tableAt(w), 0.42] }],
  Wipe: (w) => [{ thing: 'table top: the middle of what the cloth goes over', at: [-0.16, 0.9 + tableAt(w), 0.4] }, { thing: 'table top: under the hand leaned on it', at: [0.2, 0.9 + tableAt(w), 0.4] }],
};
/** The pen's point from the fingertips that have it, in the grip's own axes. */
const PEN: V3 = [0, -0.035, 0];

/**
 * The body at a pail that stands beside the right foot: `d` how far down to it (0..1), `c` how much of the stance of
 * `CarryHung` (0..1), `m` how far the fist has gone from the arm's own pose to the bail, `up` how far over the bail it
 * is (the pose's lengths), `shut` the fist, `look` the head turned down to it.
 */
const pail = (p: Pose, d: number, c: number, m: number, up: number, shut: number, look: number): void => {
  stand(p);
  const T = at('R', pailAt(p.work).fist, p.size);
  // how far the shoulder has to come down for an arm that is nearly straight to have the fist there: the back bows by
  // most of it, the hips going back under it, and the knees give the rest
  const side = T[0] - 0.19, need = Math.max(0, 1.383 - T[1] - Math.sqrt(Math.max(0.04, 0.545 ** 2 - side * side - 0.0064)));
  const bow = Math.min(44, 125 * need), drop = Math.max(0, need - 0.42 * (1 - cos(bow * DEG))) + 0.015 * Math.min(1, need * 8);
  const out = Math.asin(clamp((0.15 + 0.0175 * p.size) / (0.62 * p.size), 0.1, 0.5)) / DEG;
  p.hips(0.008 * c - 0.02 * d, -0.03 - 0.004 * c - drop * d, clamp(T[2] + 0.04 - 0.42 * sin(bow * DEG), -0.24, 0) * d, 0.4 * bow * d, -2 * c - 3 * d, 0);
  weigh(p, 0.22 * c - 0.25 * d);
  p.spine(c + 0.6 * bow * d, 2 * c - 4 * d, -4 * c + 7 * d);
  p.head(-c - 0.3 * bow * d + 12 * look, -2 * c - 14 * look, 3 * c);
  p.arm('L', mixArm(mixArm(REST, { raise: -63, swing: -14, elbow: 34, twist: 0 }, clamp(d, 0, 1)), { ...REST, raise: -65, elbow: 26, swing: -2 }, c));
  p.arm('R', mixArm(REST, { raise: -80 + out, swing: 2.67, elbow: 9, twist: -6, shrug: -9 }, c));
  p.reach('R', { at: [T[0], T[1] + up, T[2]], space: 'world', point: 'grip', elbow: [0.8, -0.4, -0.6], mix: m });
  p.grip('R', { fwd: [0, -1, 0], up: [0, 0, 1], lead: 'fwd' });
  p.fingers('R', lerp(0.4, 1, shut));
};

/** `Pour`, from a kettle hung from the fist or from a jug held by the handle at its back. */
function pour(jug: boolean): ClipDef['fn'] {
  // a kettle hung from the right fist, a cup in the left: the cup is held out, the kettle brought over it level, its
  // elbow going up, and tipped; the stream is drawn out a little higher as the cup fills, cut off with a flick, and
  // the kettle goes back to the side before the cup does
  const cup = curve([[0, 0], [0.7, 1], [3.9, 1], [4.6, 0]]);
  const over = curve([[0, 0], [0.3, 0], [1.2, 1], [3.15, 1], [4.3, 0], [4.6, 0]]);
  const tilt = curve([[0, 0], [1.1, 0], [1.25, 6], [1.5, 31], [2.2, 35], [2.8, 39], [3.0, 12], [3.12, -4], [3.3, 0], [4.6, 0]]);
  const PSI = 58 * DEG; // the spout points across to the cup, this far left of straight ahead
  // (a jug is upright in the fist by the handle at its back, its lip out along the knuckles and over the fist; it is tipped further before it runs)
  const AHEAD = jug ? JUG.ahead : 0.165, UNDER = jug ? -JUG.above : 0.11; // the tip of the spout from the fist: out along the handle, and down under it
  const RIM = 0.057; // the mouth of the cup over the hand that has it
  return (p: Pose, t: number) => {
    stand(p);
    const b = p.size / 0.963;
    const v = clamp(cup(t), 0, 1), w = clamp(over(t), 0, 1), th = tilt(t) * (jug ? 1.75 : 1) * DEG;
    const run = smoothstep(1.1, 1.5, t) * (1 - smoothstep(2.9, 3.2, t));
    const drawn = 0.035 * pulse(t, 1.6, 2.3, 2.6, 2.95);
    // where the spout points over the floor, and the handle (out past the thumb) and the hang of the kettle (down the forearm) as it is tipped
    const psi = PSI * smoothstep(0, 0.7, w);
    const H: V3 = [sin(psi), 0, cos(psi)];
    const Y: V3 = [H[0] * cos(th), -sin(th), H[2] * cos(th)];
    const Z: V3 = [-H[0] * sin(th), -cos(th), -H[2] * sin(th)];
    // the cup before the belly, giving a little as it fills; the tip of the spout comes to just short of its middle and a hand's breadth over it
    const C: V3 = [-0.03 * b, 0.96 * b - 0.008 * run, 0.33 * b];
    const back = 0.02 + 0.05 * (1 - run);
    const tip: V3 = [C[0] - back * H[0], C[1] + RIM + 0.045 + 0.04 * (1 - run) + drawn, C[2] - back * H[2]];
    const G: V3 = [tip[0] - AHEAD * Y[0] - UNDER * Z[0], tip[1] - AHEAD * Y[1] - UNDER * Z[1], tip[2] - AHEAD * Y[2] - UNDER * Z[2]];
    // both hands out in front with a weight in them: the seat goes back a little, and the weight off the side that lifts
    p.hips(0, -0.03 - 0.008 * w, -0.014 * v - 0.012 * w, 1.5 * w, 0, 0);
    weigh(p, 0.35 * w);
    p.spine(3 * v + 4 * run, -3 * w, 0);
    p.head(16 * v + 7 * run - 5 * pulse(t, 3.3, 3.6, 3.9, 4.3), 3 - 6 * w, 0);
    p.arm('L', REST);
    p.reach('L', { at: at('L', C, p.size), space: 'world', point: 'grip', elbow: [0.8, -1, -0.1], mix: v });
    p.grip('L', { up: [0, 1, 0], fwd: [0, 0, 1] });
    p.arm('R', { ...REST, shrug: 9 * w });
    p.reach('R', { at: at('R', G, p.size), space: 'world', point: 'grip', elbow: mix3([0.7, -1, -0.2], [0.8, 0.5, 0.3], smoothstep(0.2, 0.8, w)), mix: w });
    p.grip('R', jug ? { fwd: Y, up: [-Z[0], -Z[1], -Z[2]], lead: 'fwd' } : { fwd: Z, up: Y, lead: 'fwd' });
    p.fingers('L', lerp(0.45, 0.7, smoothstep(0, 0.2, t))).fingers('R', 1);
  };
}

export const CHORES: Record<string, ClipDef> = {
  Stir: {
    label: 'Stir',
    group: 'Work',
    duration: 4,
    loop: true,
    fn: (p, t, u) => {
      // a pot on the stove, its rim at the waist: one hand has its handle, the other takes a spoon three times round in it,
      // lifts it out, knocks it twice on the rim and goes back in
      const going = u < 0.6 ? lerp(u / 0.6, smoothstep(0, 0.6, u), 0.6) : 1;
      const phi = 3 * TAU * going;
      const out = pulse(u, 0.58, 0.68, 0.84, 0.97); // the spoon out of the pot, over the rim
      const knock = dip(t, 2.84, 0.07) + dip(t, 3.1, 0.07);
      const smell = pulse(u, 0.8, 0.88, 0.93, 1.0); // and a nose over it before the next round
      const go = 1 - out;
      // where the pot is: on a stove as the clip was drawn, or what the character was told (a hearth, a pot of the game's own)
      const pot = potAt(p.work), wide = pot.r / 0.13, low = pot.top < 0.62, Z = pot.z;
      // a pot further off than the clip was drawn at is leant out to, the seat going back under the trunk as far as that takes the weight
      const far = (Z - POT_AHEAD.drawn) / (POT_AHEAD.far - POT_AHEAD.drawn);
      if (low) {
        // at a hearth: down on the haunches with the knees wide, heels off the floor, the arms between the knees; higher on them as the pot is
        const up = clamp((pot.top - 0.4) / 0.22, -0.25, 1);
        p.hips(0.008 * cos(phi) * go, -0.5 + 0.16 * up - 0.01 * smell, -0.2 + 0.02 * up - 0.006 * sin(phi) * go + 0.03 * smell + 0.05 * far, 26 - 6 * up + 4 * smell + 6 * far, 2 * cos(phi) * go, 0);
        p.spine(14 + 1.5 * sin(phi) * go + 8 * smell - 2 * out + 12 * far, -3 * cos(phi) * go + 4 * out, cos(phi) * go);
        p.head(4 - 6 * out + 10 * smell - 8 * far, 3 * cos(phi) * go - 10 * out * (1 - smell), 0);
        p.foot('L', { x: 0.2, z: 0.02, yaw: 40, pitch: 22 - 10 * up });
        p.foot('R', { x: -0.21, z: -0.04, yaw: 46, pitch: 26 - 10 * up });
      } else {
        // the trunk goes round a little with the arm, the hips the other way, so the weight stays over the feet
        const big = bent(p, 0.8 - pot.top);
        p.hips(0.01 * cos(phi) * go, -0.04 - 0.01 * smell - 0.03 * Math.max(0, big) - 0.03 * Math.max(0, far), -0.015 - 0.008 * sin(phi) * go - 0.02 * smell - 0.02 * big - 0.07 * far, 3 + 3 * smell + 3 * big + 9 * far, 2.5 * cos(phi) * go, 0);
        p.spine(8 + 1.5 * sin(phi) * go + 8 * smell - 2 * out + 8 * big + 24 * far, -3.5 * cos(phi) * go + 5 * out, 1.2 * cos(phi) * go);
        p.head(22 - 6 * out + 8 * smell - 8 * far, 3 * cos(phi) * go - 12 * out * (1 - smell), 0);
        p.foot('L', { x: 0.09, z: 0.05, yaw: 14 });
        p.foot('R', { x: -0.09, z: -0.04, yaw: 20 });
      }
      if (pot.handle) {
        p.arm('L', { ...REST, wrist: [-20, 0, 0], shrug: 3 });
        p.reach('L', { at: at('L', [pot.r + 0.05, pot.rim - 0.005, Z], p.size), space: 'world', point: 'grip', elbow: [0.8, -0.7, -0.2], roll: -60 });
        // (the handle is held level and square, so a pot that is put in this hand stands still on its stove)
        p.grip('L', { up: [-1, 0, 0], fwd: [0, 0, 1] });
      } else {
        // a pot with nothing to hold it by: the other hand is on the thigh
        p.arm('L', { ...REST, wrist: [-40, 0, 0], shrug: 3 });
        p.reach('L', { at: low ? [0.2, 0.06, 0.3] : [0.13, -0.12, 0.1], space: 'hips', elbow: [0.9, -0.5, -0.3] });
      }
      // the fist goes round above the pot and the bowl of the spoon round its floor, wider: the spoon leans out to the wall
      const fist: V3 = [0.045 * wide * cos(phi), pot.rim + 0.128 + 0.008 * sin(2 * phi), Z + 0.045 * wide * sin(phi)];
      const bowl: V3 = [0.075 * wide * cos(phi), Math.max(pot.top + 0.05, fist[1] - 0.228), Z + 0.075 * wide * sin(phi)];
      // over the rim it hangs into the pot from the near right, and its stem comes down on the rim
      const rim: V3 = [-pot.r - 0.01, pot.rim + 0.115 - 0.035 * knock, Z - 0.02 - pot.r];
      p.arm('R', { ...REST, shrug: 4 + 2 * sin(phi) * go + 3 * out });
      p.reach('R', { at: at('R', mix3(fist, rim, out), p.size), space: 'world', point: 'grip', elbow: [0.9, -0.6, -0.3], roll: lerp(-50, -30, out) });
      p.grip('R', { up: mix3(unit([bowl[0] - fist[0], bowl[1] - fist[1], bowl[2] - fist[2]]), [0.52, -0.65, 0.56], out), fwd: [0, 0, 1] });
      p.fingers('R', 0.9).fingers('L', pot.handle ? 0.75 : 0.3);
    },
  },

  Slice: {
    label: 'Slice',
    group: 'Work',
    duration: 3.2,
    loop: true,
    fn: (() => {
      const CUTS = [0.3, 0.66, 1.02, 1.38, 1.74];
      return (p: Pose, t: number, u: number) => {
        // at a board on a table: one hand holds down what is cut and walks back from the knife, which comes down five times
        // and then pushes what it has cut aside
        const cut = CUTS.reduce((s, c) => s + dip(t, c, 0.1), 0);
        const done = CUTS.reduce((s, c) => s + smoothstep(c, c + 0.2, t), 0) / CUTS.length;
        const push = pulse(u, 0.62, 0.74, 0.8, 0.94);
        const walk = 0.06 * done * (1 - smoothstep(0.8, 0.97, u)); // and the piece is fed back under the knife for the next loop
        const dy = tableAt(p.work), big = bent(p, -dy);
        p.hips(-0.008 + 0.02 * push, -0.045 - 0.005 * cut - 0.03 * Math.max(0, big), -0.015 - 0.02 * big, 3 + 3 * big, 3 * push, 0);
        p.spine(10 + 2 * cut + 8 * big, -2 - 7 * push, 2 * push);
        p.head(24 - 2 * cut, 4 - 10 * push, 0);
        // fingertips on it, knuckles to the blade
        p.arm('L', { ...REST, wrist: [-30, 10, 0], shrug: 3 });
        p.reach('L', { at: at('L', [0.075 + walk, 0.98 + dy, 0.42], p.size), space: 'world', point: 'grip', elbow: [0.8, -0.6, -0.2], roll: -70 });
        p.fingers('L', 0.5, 0.5, 0.4);
        // the point stays near the board and the heel of the blade comes down through the piece
        const slice: V3 = [-0.05 + walk, 1.03 + dy - 0.073 * cut, 0.3 + 0.02 * cut];
        const aside: V3 = [-0.17, 0.955 + dy, 0.36];
        p.arm('R', { ...REST, shrug: 3 + 4 * (1 - cut) * (1 - push) });
        p.reach('R', { at: at('R', mix3(slice, aside, push), p.size), space: 'world', point: 'grip', elbow: [0.9, -0.6, -0.4], roll: lerp(-20, -60, push) });
        p.grip('R', { up: mix3(mix3([0.1, -0.3, 0.95], [0.1, -0.04, 0.99], cut), [0.3, -0.03, 0.95], push), fwd: mix3([0, -1, 0], [-0.9, -0.4, 0], push) });
        p.fingers('R', 1);
        p.foot('L', { x: 0.08, z: 0.04, yaw: 12 });
        p.foot('R', { x: -0.09, z: -0.03, yaw: 18 });
      };
    })(),
  },

  ChopLog: {
    label: 'Chop a log on the ground',
    group: 'Work',
    duration: 1.4,
    loop: true,
    fn: (() => {
      // both fists near the end of the haft: up before the chest and over the crown, the head of the axe hanging behind the
      // back; down in front with the back and the knees going along; still in the wood for a moment, worked loose, and up again
      const lift = curve([[0, 0.46], [0.18, 0.88], [0.33, 1], [0.41, 1.01], [0.51, 0.74], [0.6, 0], [0.7, 0], [0.78, 0.05], [0.9, 0.2]], true);
      const turn = curve([[0, 0.48], [0.18, 0.72], [0.33, 0.97], [0.42, 1.02], [0.51, 0.66], [0.6, 0], [0.7, 0], [0.76, 0.05], [0.9, 0.29]], true);
      const out = curve([[0, 0.24], [0.18, 0.24], [0.33, 0.1], [0.41, 0.08], [0.51, 0.27], [0.6, 0], [0.7, 0], [0.78, 0.03], [0.9, 0.15]], true);
      return (p: Pose, _t: number, u: number) => {
        const stop = logAt(p.work), low = clamp((LOG.stop - stop) / 0.15, -1.6, 1.4), big = tall(p), k = clamp(lift(u), 0, 1.02);
        // where the fist is as the edge stops: the haft lies the flatter the higher that is
        const lean = clamp(14 + 9 * low, 0, 30), a = lerp(-lean, 198, turn(u)) * DEG, haft: V3 = [0, sin(a), cos(a)], s = sin(lean * DEG), c = cos(lean * DEG);
        const under = stop + LOG.out * s + LOG.edge * c, near = LOG.z - LOG.out * c + LOG.edge * s;
        const H: V3 = [-0.01, lerp(under, 1.9 * p.size, k), near + out(u) * (1 + 0.25 * Math.max(0, big)) * (1 - 0.9 * smoothstep(0.9, 1, k)) - 0.14 * smoothstep(0.8, 1, k)];
        const down = 1 - clamp(late1(lift, u, -0.035), 0, 1), jolt = pulse(u, 0.56, 0.62, 0.64, 0.76);
        p.hips(0, -0.05 - (0.135 + 0.08 * Math.max(0, low) + 0.04 * big) * down - 0.02 * jolt, -0.01 - 0.09 * down, 1 + 14 * down, 0, 0);
        p.spine(lerp(-9, 26 + 6 * low + 8 * big, down), 0, 0);
        p.head(lerp(16, 8, down), 0, 0);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, { ...REST, shrug: 14 * k });
          const g = side === 'L' ? 0.11 : 0;
          p.reach(side, { at: at(side, [H[0], H[1] + g * haft[1], H[2] + g * haft[2]], p.size), space: 'world', point: 'grip', elbow: [1, lerp(0.35 - 0.35 * (1 + big), 0.1, k), lerp(-0.3, 0.5, k)] });
        }
        p.fingers('both', 1);
        p.grip('R', swung(haft, [1, 0, 0]));
        p.foot('L', { x: 0.17, z: 0.06, yaw: 22 });
        p.foot('R', { x: -0.17, z: -0.05, yaw: 26 });
      };
    })(),
  },

  Hoe: {
    label: 'Hoe',
    group: 'Work',
    duration: 1.9,
    loop: true,
    fn: (() => {
      // a draw hoe: lifted out ahead, let fall into the ground, and drawn back through it towards the feet
      const high = curve([[0, 0], [0.3, 1], [0.44, 1.05], [0.56, 0], [1, 0]], true);
      const out = curve([[0, 0], [0.3, 0.85], [0.46, 1], [0.56, 0.92], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const h = Math.max(0, high(u)), o = out(u), bite = pulse(u, 0.5, 0.56, 0.62, 0.8);
        const head: V3 = [0.06, 0.03 + 0.36 * h, lerp(0.42, 0.84, o)];
        onStick(p, [-0.06, 0.26 - 0.05 * o], head, 1.17, 0.38);
        const big = tall(p);
        // the back goes down with the blade and pulls it home; the weight is on the front foot for the stroke
        p.hips(0, -0.05 - 0.035 * (1 - h) - 0.03 * Math.max(0, big), -0.02 - 0.02 * big, 5 + 7 * (1 - h) + 3 * big, 6, 0);
        weigh(p, lerp(-0.3, 0.3, o));
        p.spine(9 + 12 * (1 - h) + 4 * bite + 8 * big, 5, 0);
        p.head(16 - 6 * h, 6, 0);
        p.foot('L', { x: 0.12, z: 0.14, yaw: 20 });
        p.foot('R', { x: -0.12, z: -0.12, yaw: 12 });
      };
    })(),
  },

  Mow: {
    label: 'Mow with a scythe',
    group: 'Work',
    duration: 2.4,
    loop: true,
    fn: (() => {
      // the blade goes round in an arc just over the ground, from the side the snath is held on across the front, the
      // whole trunk turning with it; then it is carried back a little higher, and half a step is taken
      const round = curve([[0, 0], [0.12, 0.04], [0.46, 1], [0.58, 1.03], [1, 0]], true);
      const lift = curve([[0, 0.3], [0.1, 0], [0.5, 0], [0.7, 1], [0.9, 0.7], [1, 0.3]], true);
      return (p: Pose, _t: number, u: number) => {
        const k = round(u), a = lerp(-62, 48, k) * DEG; // from the right of the mower round to the left
        const head: V3 = [Math.sin(a) * 0.92, 0.05 + 0.09 * lift(u), 0.3 + Math.cos(a) * 0.92];
        // (the blade lies square to the snath and points the way it goes)
        onStick(p, [-0.3 + 0.14 * k, 0.2 + 0.05 * k], head, 1.3, 0.46, { elbowR: [0.8, -0.4, -0.6], elbowL: [0.9, -0.6, 0.1], fwd: [Math.sin(a), 0, Math.cos(a)] });
        const big = tall(p);
        p.hips(0, -0.07 - 0.03 * Math.max(0, big), -0.02, 6 + 3 * big, lerp(-26, 22, k), 0);
        weigh(p, lerp(-0.45, 0.45, k));
        p.spine(12 + 6 * big, lerp(-16, 14, late1(round, u, 0.04)), 0);
        p.head(12, lerp(8, -6, k), 0);
        p.foot('L', { x: 0.16, z: 0.1, yaw: 26 });
        p.foot('R', { x: -0.16, z: -0.06, yaw: 16 });
      };
    })(),
  },

  Reap: {
    label: 'Reap with a sickle',
    group: 'Work',
    duration: 2,
    loop: true,
    fn: (() => {
      // bent to the corn: the left hand has a bunch of stalks at the height of the knee, the sickle goes out wide round the
      // far side of them and is drawn back through them to the reaper's side; the bunch is laid away to the left, and
      // the hand comes back for the next
      const out = curve([[0, 0], [0.22, 0], [0.44, 1], [0.5, 1], [0.66, -0.12], [0.78, 0], [1, 0]], true);
      const lay = curve([[0, 0], [0.64, 0], [0.84, 1], [0.92, 1], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const o = out(u), l = lay(u), wide = pulse(u, 0.22, 0.32, 0.36, 0.46), big = tall(p);
        p.hips(0.02, -0.2 - 0.03 * Math.max(0, big), -0.1, 24 + 4 * big, 6 - 6 * o + 6 * l, 0);
        weigh(p, lerp(0.2, 0.35, l));
        p.spine(34 + 6 * big + 3 * o, 4 - 8 * o + 8 * l, 0);
        p.head(-14, 4, 0);
        p.arm('L', { ...REST, shrug: 3 });
        p.reach('L', { at: at('L', mix3([0.1, 0.44, 0.5], [0.46, 0.42, 0.28], l), p.size), space: 'world', point: 'grip', elbow: [0.9, -0.3, -0.5], roll: -20 });
        p.arm('R', { ...REST, shrug: 4 });
        const blade = mix3([-0.3, 0.42, 0.3], [-0.12, 0.36, 0.72], o);
        p.reach('R', { at: at('R', [blade[0] - 0.12 * wide, blade[1], blade[2]], p.size), space: 'world', point: 'grip', elbow: [0.9, -0.3, -0.6], roll: 0 });
        p.grip('R', { up: [1, 0.1, 0.3], fwd: [0, -0.3, 1] }); // the hook of the blade towards the stalks
        p.fingers('both', 1);
        p.foot('L', { x: 0.14, z: 0.2, yaw: 14 });
        p.foot('R', { x: -0.14, z: -0.1, yaw: 16 });
      };
    })(),
  },

  Paddle: {
    label: 'Paddle a boat',
    group: 'Work',
    duration: 2.2,
    loop: true,
    fn: (() => {
      // standing in a canoe or on a raft, the paddle upright at the left side: the blade goes in ahead, is pulled back
      // past the feet with the trunk turning after it, comes out behind and is swung forward wide and clear of the water
      const pull = curve([[0, 0], [0.08, 0.04], [0.5, 1], [0.58, 1.02], [1, 0]], true);
      const lift = curve([[0, 0.2], [0.08, 0], [0.48, 0], [0.62, 0.8], [0.84, 1], [1, 0.2]], true);
      return (p: Pose, _t: number, u: number) => {
        const k = pull(u), up = lift(u);
        const head: V3 = [0.4 + 0.1 * up, -0.1 + 0.14 * up, lerp(0.7, -0.2, k)];
        // (the top hand is the far end of a lever: it goes forward as the blade comes back)
        onStick(p, [0.14, lerp(0.2, 0.34, k)], head, PADDLE, 0.52, { elbowR: [0.9, -0.5, -0.4], elbowL: [0.9, -0.5, -0.3], rollL: -20 });
        p.hips(0.02, -0.06 - 0.015 * sin(Math.PI * k), 0, 5, lerp(14, -6, k), 0);
        weigh(p, lerp(0.4, 0.15, k));
        p.spine(lerp(13, 5, k), lerp(14, -6, late1(pull, u, 0.04)), -2);
        p.head(lerp(8, 0, k), lerp(-8, 4, k), 0);
        p.foot('L', { x: 0.15, z: 0.12, yaw: 18 });
        p.foot('R', { x: -0.15, z: -0.08, yaw: 14 });
      };
    })(),
  },

  Saw: {
    label: 'Saw',
    group: 'Work',
    duration: 1.5,
    loop: true,
    fn: (() => {
      // at a board on a trestle: one hand holds it down, the other drives the saw forward and down through it and
      // draws it back, two strokes to a loop, the second a little shorter
      const push = curve([[0, 0], [0.16, 1], [0.22, 1.02], [0.5, 0]], true); // driven fast, drawn back slower
      return (p: Pose, _t: number, u: number) => {
        const s = (u * 2) % 1, far = u < 0.5 ? 1 : 0.92, k = push(s * 0.5) * far;
        // the board as high as it was drawn, or as the character was told: the back bends to a low one, and then the knees
        const dy = isTold(p.work) ? benchTop(p.work, 0.72) - 0.72 : 0, dz = isTold(p.work) ? benchAhead(p.work, BENCH_AHEAD.Saw) - BENCH_AHEAD.Saw : 0;
        const low = isTold(p.work) ? stoop(0.72 + dy + 0.1, p.size) - stoop(0.82, 1) : 0, down = Math.max(0, low);
        p.hips(-0.01, -0.1 - 0.13 * down, -0.05 - 0.05 * down + 0.2 * dz + 0.012 * k, 10 + 9 * low + 20 * dz, 6 - 5 * k, 0);
        p.spine(24 + 14 * low + 60 * dz + 3 * k, -6 + 9 * push(s * 0.5 - 0.02) * far, 0);
        p.head(16, 4 - 3 * k, 0);
        // the saw goes along its own line, which slopes down and away at 25 degrees
        const line: V3 = [0, -0.42, 0.91];
        const from: V3 = [-0.14, 0.88 + dy, 0.2 + dz];
        p.arm('R', { ...REST, shrug: 4 });
        p.reach('R', { at: at('R', [from[0], from[1] + line[1] * 0.24 * k, from[2] + line[2] * 0.24 * k], p.size), space: 'world', point: 'grip', elbow: [0.6, -0.5, -1], roll: -20 });
        p.grip('R', { up: [0, 0.91, 0.42], fwd: line });
        p.fingers('R', 1);
        // the flat of the other hand on the board, beside the cut
        p.arm('L', { ...REST, wrist: [-35, 0, 0], shrug: 3 });
        p.reach('L', { at: at('L', [0.1, 0.76 + dy, 0.44 + dz], p.size), space: 'world', point: 'grip', elbow: [0.8, -0.6, -0.2], roll: -75 });
        p.fingers('L', 0.3, 0.3, 0.3);
        if (isTold(p.work)) steadies(p, 0.72 + dy, 0.44 + dz, 0.1);
        p.foot('L', { x: 0.09, z: 0.12, yaw: 10 });
        p.foot('R', { x: -0.1, z: -0.12, yaw: 30 });
      };
    })(),
  },

  Sweep: {
    label: 'Sweep',
    group: 'Work',
    duration: 2.6,
    loop: true,
    fn: (() => {
      // two strokes to a loop, the second a little shorter: the head is set down ahead to the left, drawn across before
      // the feet, and carried back just clear of the floor (both over one stroke, 0..1)
      const pull = curve([[0, 0], [0.15, 0.06], [0.48, 1], [0.6, 1.04], [0.78, 0.6]], true);
      const lift = curve([[0, 0.2], [0.12, 0], [0.5, 0], [0.66, 1], [0.86, 0.8]], true);
      const STICK = 1.17; // from the upper fist to where the bristles meet the floor
      const APART = 0.32; // and from the upper fist to the lower
      return (p: Pose, _t: number, u: number) => {
        const s = (u * 2) % 1;
        const k = pull(s);
        const far = 1 - 0.16 * pulse(u, 0.225, 0.31, 0.725, 0.81); // (changed while the head is at the feet, where it makes no difference)
        // where the head of the broom is on the floor, and the fist near the top of the stick before the chest, as high as the stick is long;
        // the other fist is on the line between
        // (the broom is as long for a small body as for any, and the floor it goes over the same: under about 1.68 m the
        // top of the stick comes in to its own shoulder as the stroke does, elbow down, and not up before the face. Only
        // as it comes in: held to the side from the start, the stick lies so flat that the other hand cannot reach it)
        const small = clamp(1 - p.size / 0.93, 0, 0.075);
        const head: V3 = [lerp(0.42 * far, -0.05, k), 0.03 + 0.05 * lift(s), lerp(0.52 * far, 0.36, k)];
        const tx = lerp(-0.05, -0.03 - 3 * small, k);
        const tz = lerp(0.33, 0.25 - 1.5 * small, k);
        const top: V3 = [tx, head[1] + Math.sqrt(STICK * STICK - (head[0] - tx) ** 2 - (head[2] - tz) ** 2), tz];
        const dir = unit([head[0] - top[0], head[1] - top[1], head[2] - top[2]]);
        const low: V3 = [top[0] + dir[0] * APART, top[1] + dir[1] * APART, top[2] + dir[2] * APART];
        // the weight goes from the front foot to the back one with the stroke, and the trunk turns after the arms
        const big = tall(p);
        p.hips(0, -0.05 - 0.03 * (1 - k) - 0.03 * Math.max(0, big), -0.02 - 0.02 * big, 5 + 6 * (1 - k) + 3 * big, 8 - 14 * k, 0);
        weigh(p, lerp(0.5, -0.35, k));
        p.spine(10 + 10 * (1 - k) + 8 * big, 6 - 18 * pull(s - 0.03), 0);
        p.head(14, 12 - 14 * k, 0);
        p.arm('R', { ...REST, shrug: 5 });
        p.reach('R', { at: at('R', top, p.size), space: 'world', point: 'grip', elbow: [0.9 - 6 * small, -0.3 - 8 * small, -0.5], roll: -10 });
        p.arm('L', { ...REST, shrug: 3 });
        p.reach('L', { at: at('L', low, p.size), space: 'world', point: 'grip', elbow: [0.9, -0.5, -0.3], roll: -70 });
        // held near its top with the head down, as a spade is: the stick goes down from the upper fist through the lower one
        p.grip('R', { up: [-dir[0], -dir[1], -dir[2]], fwd: [0, 0, 1] });
        p.fingers('both', 1);
        p.foot('L', { x: 0.13, z: 0.12, yaw: 24 });
        p.foot('R', { x: -0.12, z: -0.1, yaw: 10 });
      };
    })(),
  },

  Paint: {
    label: 'Paint a wall',
    group: 'Work',
    duration: 4.4,
    loop: true,
    fn: (() => {
      // the can hangs from the left fist and is brought up a hand for the brush, which goes down into it, is wiped on
      // the rim and laid on the wall half a metre ahead: three long strokes, up, down and up, each a brush further right
      const dip = curve([[0, 0], [0.09, 1], [0.15, 1], [0.19, 0.8], [0.3, 0], [0.9, 0], [1, 0]], true);
      const high = curve([[0, 0.2], [0.3, 0], [0.46, 1], [0.52, 1], [0.68, 0], [0.72, 0], [0.88, 1], [0.92, 0.9], [1, 0.2]], true);
      const across = curve([[0, 0], [0.3, 0], [0.5, 0.1], [0.7, 0.5], [0.9, 1], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const d = dip(u), h = high(u), x = across(u), big = tall(p);
        p.hips(0.02 - 0.03 * x * (1 - d), -0.03 - 0.02 * d + 0.012 * h * (1 - d), -0.02, 3 + 5 * d - 3 * h * (1 - d), 4 - 8 * x * (1 - d) + 6 * d, 0);
        weigh(p, lerp(-0.25, 0.3, d));
        p.spine(5 + 9 * d - 7 * h * (1 - d) - 2 * big, 6 * d - 8 * x * (1 - d), 0);
        p.head(lerp(-10 * h + 4, 26, d), lerp(-8 * x, 12, d), 0);
        p.arm('L', { ...REST, shrug: 2 + 3 * d });
        p.reach('L', { at: at('L', [0.2, 0.84 + 0.1 * d, 0.2], p.size), space: 'world', point: 'grip', elbow: [0.9, -0.4, -0.5], roll: -20 });
        p.grip('L', { fwd: [0, -1, 0], up: [0, 0, 1], lead: 'fwd' });
        p.arm('R', { ...REST, shrug: 3 + 5 * h * (1 - d) });
        // over the can the hairs point down into it; on the wall they point up and at it, and lean the way the stroke comes from
        const wall: V3 = [-0.06 - 0.26 * x, 1.0 + 0.58 * h, 0.4], can: V3 = [0.13, 1.06 - 0.03 * pulse(u, 0.06, 0.1, 0.14, 0.2), 0.29];
        p.reach('R', { at: at('R', mix3(wall, can, d), p.size), space: 'world', point: 'grip', elbow: [0.8, -0.5, -0.5], roll: -10 });
        const lean = late1(high, u, 0.02) - late1(high, u, -0.02);
        p.grip('R', { up: mix3([0, 0.72 - 0.6 * lean, 0.66], [0.3, -0.9, -0.38], d), fwd: mix3([0, -0.66, 0.72], [0, -0.38, 0.9], d) });
        p.fingers('both', 1);
        p.foot('L', { x: 0.13, z: 0.1, yaw: 14 });
        p.foot('R', { x: -0.13, z: -0.06, yaw: 18 });
      };
    })(),
  },

  Sow: {
    label: 'Sow seed',
    group: 'Work',
    duration: 2.4,
    loop: true,
    fn: (() => {
      // the bag hangs from the left fist before the hip; the right hand goes into it, comes out shut on a handful,
      // is carried back to the left side and flung out flat in a wide sweep to the right, opening as it goes
      const dip = curve([[0, 0], [0.12, 1], [0.2, 1], [0.34, 0], [0.9, 0], [1, 0]], true);
      const cast = curve([[0, 0], [0.3, 0], [0.4, 0.06], [0.58, 0.9], [0.68, 1], [0.84, 0.5], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const d = dip(u), k = cast(u), open = pulse(u, 0.46, 0.56, 0.8, 0.92), a = lerp(0.85, -1.3, k);
        p.hips(0, -0.02 - 0.012 * d, 0, 3 + 2 * d, 10 * (1 - k) * (1 - d) - 14 * k, 0);
        p.spine(4 + 5 * d, 12 * (1 - k) * (1 - d) - 18 * k + 4 * d, -2 * k);
        p.head(lerp(0, 20, d), lerp(-16 * k, 14, d), 0);
        p.arm('L', { ...REST, shrug: 3 });
        p.reach('L', { at: at('L', [0.21, 1.0, 0.19], p.size), space: 'world', point: 'grip', elbow: [0.9, -0.4, -0.5], roll: -20 });
        p.grip('L', { fwd: [0, -1, 0], up: [0, 0, 1], lead: 'fwd' });
        p.arm('R', { ...REST, shrug: 2 + 3 * k });
        const sweep: V3 = [-0.19 + 0.5 * Math.sin(a), 1.04 + 0.14 * k, 0.04 + 0.5 * Math.cos(a)];
        p.reach('R', { at: at('R', mix3(sweep, [0.14, 0.99, 0.27], d), p.size), space: 'world', point: 'grip', elbow: [0.7, -0.7, -0.2], roll: lerp(-50, 10, k) });
        p.fingers('L', 1).fingers('R', lerp(0.85, 0.1, open));
        p.foot('L', { x: 0.11, z: 0.08, yaw: 12 });
        p.foot('R', { x: -0.11, z: -0.06, yaw: 14 });
      };
    })(),
  },

  Haul: {
    label: 'Haul on a rope',
    group: 'Work',
    duration: 1.6,
    loop: true,
    fn: (() => {
      // a rope that runs down from ahead and above to the hip, taken hand over hand: each hand goes up it open, shuts on
      // it and brings it down past the belly while the body leans back on it; the other does the same half a round later
      const along = curve([[0, 0], [0.16, 0.5], [0.3, 1], [0.4, 1], [0.86, 0.03], [1, 0]], true);
      const N: V3 = [0, 1.0, 0.14], F: V3 = [0, 1.2, 0.38]; // (within the reach of an arm that leans back: one that runs out of arm snaps straight)
      return (p: Pose, _t: number, u: number) => {
        const v = (u + 0.5) % 1, hL = pulse(u, 0.34, 0.42, 0.84, 0.92), hR = pulse(v, 0.34, 0.42, 0.84, 0.92), rock = Math.cos(2 * TAU * (u - 0.62));
        p.hips(0, -0.09 - 0.012 * rock, -0.07 - 0.025 * rock, -9 - 3 * rock, 5 * (hL - hR), 0);
        weigh(p, -0.3 - 0.15 * rock);
        p.spine(-4 - 3 * rock, 7 * (hL - hR), 0);
        p.head(4 + 3 * rock, 0, 0);
        for (const [side, s, h, x] of [['L', along(u), hL, 0.03], ['R', along(v), hR, -0.03]] as const) {
          p.arm(side, { ...REST, shrug: 3 + 3 * h });
          // a hand that goes up the rope is off it by a few fingers, to its own side
          const T = mix3(N, F, s);
          p.reach(side, { at: at(side, [T[0] + x + Math.sign(x) * 0.035 * (1 - h), T[1], T[2]], p.size), space: 'world', point: 'grip', elbow: [0.6, -0.8, -0.2], roll: -30 });
          p.grip(side, { up: [0, 0.95, 0.3], fwd: [0, -0.3, 0.95] }); // the fist stands more upright than the rope runs: an arm along its rope has no way to turn
          p.fingers(side, lerp(0.35, 1, h));
        }
        p.foot('L', { x: 0.16, z: 0.16, yaw: 12 });
        p.foot('R', { x: -0.16, z: -0.1, yaw: 20 });
      };
    })(),
  },

  Plant: {
    label: 'Plant a seedling',
    group: 'Work',
    duration: 4.4,
    loop: true,
    fn: (() => {
      // on both knees at a bed: the left hand brings a seedling from the tray at that side and holds it upright in its
      // hole, the right draws the earth in round it three times; both hands press it down, twice, and the back comes up
      const bring = curve([[0, 0], [0.08, 0.1], [0.2, 1], [0.86, 1], [0.94, 0.4], [1, 0]], true);
      const press = curve([[0, 0], [0.56, 0], [0.63, 1], [0.69, 0.5], [0.75, 1], [0.82, 0.6], [0.9, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const b = clamp(bring(u), 0, 1), pr = clamp(press(u), 0, 1), scoop = pulse(u, 0.2, 0.24, 0.52, 0.58), a = (u - 0.22) * TAU * 3 / 0.32;
        const down = Math.max(b * 0.85, pr);
        p.hips(0.03 * (1 - b), -0.5, 0.02, 8 + 6 * down, 6 * (1 - b) - 4 * scoop, 0);
        p.spine(9 + 11 * down + 3 * pr, 10 * (1 - b) - 5 * scoop, 0);
        p.head(14 + 4 * down, 16 * (1 - b) - 6 * scoop, 0);
        p.arm('L', { ...REST, shrug: 3 });
        const tray: V3 = [0.42, 0.22, 0.2], hole: V3 = [0.05, 0.15, 0.4];
        p.reach('L', { at: at('L', mix3(mix3(tray, hole, b), [0.09, 0.09, 0.4], pr), p.size), space: 'world', elbow: [0.9, -0.4, -0.2], roll: lerp(-60, -85, pr) });
        p.arm('R', { ...REST, shrug: 3 });
        const draw: V3 = [-0.14 - 0.08 * Math.cos(a), 0.11 + 0.03 * Math.max(0, -Math.sin(a)), 0.4 + 0.03 * Math.sin(a)];
        p.reach('R', { at: at('R', mix3(mix3([-0.2, 0.32, 0.26], draw, scoop), [-0.09, 0.09, 0.4], pr), p.size), space: 'world', elbow: [0.9, -0.4, -0.2], roll: -80 });
        p.fingers('L', lerp(0.75, 0.1, pr)).fingers('R', lerp(0.3, 0.1, pr));
        p.foot('L', { x: 0.1, z: -0.65, pitch: 75, yaw: -3 });
        p.foot('R', { x: -0.1, z: -0.65, pitch: 75, yaw: -3 });
      };
    })(),
  },

  Weld: {
    label: 'Weld',
    group: 'Work',
    duration: 5,
    loop: true,
    fn: (() => {
      // bent over a bench with the work 0.9 m up and 0.44 m ahead: one hand flat on it, the torch taken slowly along
      // the seam from left to right with a small weave; then it is lifted clear, the head comes up to look, and it goes back
      const run = curve([[0, 0], [0.06, 0], [0.68, 1], [0.8, 1], [0.94, 0.1], [1, 0]], true);
      const lift = curve([[0, 0.15], [0.06, 0], [0.68, 0], [0.76, 1], [0.86, 1], [0.96, 0.3], [1, 0.15]], true);
      return (p: Pose, _t: number, u: number) => {
        const k = run(u), up = clamp(lift(u), 0, 1), w = (1 - up) * Math.sin(u * TAU * 11), dy = tableAt(p.work), big = bent(p, -dy);
        p.hips(0.02 - 0.03 * k, -0.05 - 0.03 * Math.max(0, big), -0.03 - 0.02 * big, 8 - 3 * up + 3 * big, 3 - 6 * k, 0);
        weigh(p, lerp(0.2, -0.15, k));
        p.spine(16 - 8 * up + 8 * big, 4 - 8 * k, 0);
        p.head(18 - 14 * up, 6 - 12 * k, 0);
        p.arm('L', { ...REST, wrist: [-50, 0, 0], shrug: 4 });
        p.reach('L', { at: at('L', [0.26, 0.93 + dy, 0.4], p.size), space: 'world', point: 'grip', elbow: [0.9, -0.5, -0.3], roll: -85 });
        p.arm('R', { ...REST, shrug: 3 + 2 * up });
        p.reach('R', { at: at('R', [0.08 - 0.26 * k + 0.006 * w, 1.07 + dy + 0.09 * up, 0.24 + 0.006 * Math.cos(u * TAU * 11) * (1 - up) - 0.04 * up], p.size), space: 'world', point: 'grip', elbow: [0.8, -0.6, -0.4], roll: -20 });
        p.grip('R', { up: [0.12, -0.28 + 0.3 * up, 0.95], fwd: [0, -0.95, -0.28] });
        p.fingers('R', 1).fingers('L', 0.1);
        p.foot('L', { x: 0.12, z: 0.08, yaw: 14 });
        p.foot('R', { x: -0.12, z: -0.06, yaw: 18 });
      };
    })(),
  },

  Fry: {
    label: 'Fry in a pan',
    group: 'Work',
    duration: 3.4,
    loop: true,
    fn: (() => {
      // at a stove, the pan on it by its long handle: shaken to and fro three times, then drawn back and flicked up
      // at its far edge to turn what is in it, and set down again; the other hand rests on the edge of the stove
      const toss = curve([[0, 0], [0.52, 0], [0.6, -0.5], [0.68, 1], [0.76, 0.2], [0.86, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const shake = pulse(u, 0.06, 0.12, 0.4, 0.48) * Math.sin(u * TAU * 8.8), f = toss(u), up = Math.max(0, f), dy = tableAt(p.work), big = bent(p, -dy);
        p.hips(0.01, -0.035 - 0.012 * up - 0.03 * Math.max(0, big), -0.02 - 0.02 * big, 4 + 2 * up + 3 * big, -4, 0);
        p.spine(7 + 3 * up + 8 * big, -4 + 1.5 * shake, 0);
        p.head(15 - 6 * up, -3, 0);
        p.arm('L', { ...REST, wrist: [-55, 0, 0], shrug: 3 });
        p.reach('L', { at: at('L', [0.3, 0.93 + dy, 0.3], p.size), space: 'world', point: 'grip', elbow: [0.9, -0.5, -0.3], roll: -85 });
        p.arm('R', { ...REST, shrug: 3 + 3 * up });
        p.reach('R', { at: at('R', [-0.06, 0.965 + dy + 0.07 * up, 0.21 + 0.03 * shake + 0.05 * Math.min(0, f) + 0.03 * up], p.size), space: 'world', point: 'grip', elbow: [0.8, -0.6, -0.4], roll: -20 });
        // the handle runs ahead from the fist, the pan open upward; the flick tips its far edge up
        p.grip('R', { up: [0.1, -0.04 + 0.42 * up, 1], fwd: [0, -1, -0.04 + 0.42 * up] });
        p.fingers('R', 1).fingers('L', 0.12);
        p.foot('L', { x: 0.11, z: 0.06, yaw: 14 });
        p.foot('R', { x: -0.11, z: -0.05, yaw: 18 });
      };
    })(),
  },

  RollDough: {
    label: 'Roll out dough',
    group: 'Work',
    duration: 2,
    loop: true,
    fn: (p, _t, u) => {
      // a rolling pin across a table, a fist on each handle: pushed away with the weight of the trunk behind it and
      // drawn back lighter; the push starts in the hips and arrives in the hands
      const s = Math.sin(u * TAU), lead = Math.sin(u * TAU + 0.5), after = Math.sin(u * TAU - 0.45), press = Math.max(0, lead), dy = tableAt(p.work), big = bent(p, -dy);
      p.hips(0, -0.035 - 0.012 * press - 0.03 * Math.max(0, big), 0.01 + 0.03 * lead - 0.02 * big, 8 + 4 * lead + 3 * big, 0, 0);
      p.spine(12 + 5 * s + 8 * big, 0, 0);
      p.head(15 - 2 * s, 0, 0);
      const z = 0.36 + 0.09 * after, y = 0.945 + dy - 0.006 * press;
      p.arm('R', { ...REST, shrug: 3 + 3 * press });
      p.reach('R', { at: at('R', [-0.165, y, z], p.size), space: 'world', point: 'grip', elbow: [0.9, -0.4, -0.3], roll: -30 });
      p.grip('R', { up: [1, 0, 0], fwd: [0, -0.6, 0.8] });
      p.arm('L', { ...REST, shrug: 3 + 3 * press });
      p.reach('L', { at: at('L', [0.165, y, z], p.size), space: 'world', point: 'grip', elbow: [0.9, -0.4, -0.3], roll: -30 });
      p.grip('L', { up: [-1, 0, 0], fwd: [0, -0.6, 0.8] });
      p.fingers('both', 0.9);
      p.foot('L', { x: 0.1, z: 0.05, yaw: 14 });
      p.foot('R', { x: -0.1, z: -0.05, yaw: 14 });
    },
  },

  Forge: {
    label: 'Forge on an anvil',
    group: 'Work',
    duration: 3.2,
    loop: true,
    fn: (() => {
      // at an anvil 0.76 m up: the tongs in the left fist hold the iron on it, 0.46 m ahead, and the hammer comes down
      // on the iron three times; then the tongs turn it over a quarter and back for a look, the hammer held clear
      const blow = curve([[0, 0], [0.4, 1], [0.55, 1.03], [0.68, 0], [0.75, 0.06], [0.85, 0]], true);
      const T = unit([-0.5, -0.12, 0.55]), P0 = unit([-T[2], 0, T[0]]), P1: V3 = [T[1] * P0[2] - T[2] * P0[1], T[2] * P0[0] - T[0] * P0[2], T[0] * P0[1] - T[1] * P0[0]];
      return (p: Pose, _t: number, u: number) => {
        const told = isTold(p.work), on = u < 0.7, c = ((u / 0.7) * 3) % 1, h = on ? (told ? falls(c) : blow(c)) : 0.28 * pulse(u, 0.7, 0.78, 0.9, 1), hl = on ? Math.pow(Math.max(0, blow(c - 0.03)), 0.8) : h;
        const jolt = on ? pulse(c, 0.64, 0.7, 0.72, 0.86) : 0, turn = pulse(u, 0.72, 0.8, 0.88, 0.97), a = 90 * DEG * turn;
        const dy = (told ? benchTop(p.work, 0.76) : 0.76) - 0.76, big = bent(p, 0), dz = told ? benchAhead(p.work, BENCH_AHEAD.Forge) - BENCH_AHEAD.Forge : 0;
        if (told) atBench(p, 0.76 + dy, dz, h, jolt, 4 * turn, 8 * turn);
        else {
          p.hips(0, -0.05 + 0.008 * h - 0.012 * jolt - 0.03 * Math.max(0, big), -0.02 * big, 6 + 3 * big, -2 * h, 0);
          p.spine(14 - 5 * h + 8 * big - 3 * turn, -6 * h + 4 * turn, 0);
          p.head(18 - 3 * h - 5 * turn, 2 * h + 8 * turn, 0);
        }
        const B: V3 = [-0.02, 0.78 + dy + 0.05 * turn, 0.46 + dz];
        p.arm('L', { ...REST, shrug: 3 });
        p.reach('L', { at: at('L', [B[0] - 0.47 * T[0], B[1] - 0.47 * T[1] - 0.004 * jolt, B[2] - 0.47 * T[2]], p.size), space: 'world', point: 'grip', elbow: [0.7, -0.6, -0.4] });
        p.grip('L', { up: T, fwd: [Math.cos(a) * P0[0] + Math.sin(a) * P1[0], Math.cos(a) * P0[1] + Math.sin(a) * P1[1], Math.cos(a) * P0[2] + Math.sin(a) * P1[2]] });
        // the hammer's face 23 cm up its haft: down on the iron, up beside the ear
        p.arm('R', { ...REST, shrug: 6 * h });
        if (told) hammers(p, MALLET_FACE, [B[0], 0.78 + dy, B[2]], h, on ? Math.pow(falls(c - 0.015), 0.8) : h);
        else {
          p.reach('R', { at: at('R', mix3([-0.055, 0.838 + dy, 0.234], [-0.3, 1.34 + 0.6 * dy, 0.2], h), p.size), space: 'world', point: 'grip', elbow: [0.7, -1, -0.2] });
          p.grip('R', swung(unit(mix3([0.15, -0.1, 0.98], [-0.3, 0.75, -0.55], hl)), [1, 0, 0]));
        }
        p.fingers('both', 1);
        p.foot('L', { x: 0.09, z: 0.06, yaw: 14 });
        p.foot('R', { x: -0.1, z: -0.06, yaw: 22 });
      };
    })(),
  },

  Sew: {
    label: 'Sew',
    group: 'Work',
    duration: 2.4,
    loop: true,
    fn: (() => {
      // the cloth held up before the belly in the left hand; the needle goes in, is drawn out and up to the right as far
      // as the thread is long, and comes back for the next stitch; the eyes go with it a little
      const draw = curve([[0, 0], [0.12, -0.12], [0.2, 0], [0.55, 1], [0.64, 1], [0.94, 0.03], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const d = draw(u), out = Math.max(0, d);
        p.hips(0.01, -0.015, 0, 0, 0, 0);
        weigh(p, 0.15);
        p.spine(6 - 2 * out, -3 * out, 0);
        p.head(20 - 7 * out, -8 * out, 0);
        p.arm('L', { ...REST, shrug: 4 });
        p.reach('L', { at: [0.11, -0.05, 0.25], space: 'body', elbow: [0.8, -0.7, -0.2], roll: 50 });
        p.arm('R', { ...REST, shrug: 3 + 5 * out });
        p.reach('R', { at: [0.05 + 0.36 * out, 0.04 + 0.11 * out + 0.12 * Math.min(0, d), 0.27], space: 'body', elbow: [0.8, -0.6, -0.3], roll: lerp(-30, 20, out) });
        p.fingers('L', 0.55).fingers('R', 0.6);
        p.foot('L', { x: 0.1, z: 0.02, yaw: 12 });
        p.foot('R', { x: -0.1, z: -0.02, yaw: 14 });
      };
    })(),
  },

  Row: {
    label: 'Row a boat',
    group: 'Work',
    duration: 2.6,
    loop: true,
    fn: (() => {
      // on the thwart of a boat, the back to the bow, an oar in each fist, each in a rowlock 0.72 m out to its side:
      // reach forward with the blades clear, drop them in, pull with the back and then the arms, lift them out
      const pull = curve([[0, 0], [0.06, 0.03], [0.42, 1], [0.5, 1.02], [0.6, 0.98], [1, 0]], true);
      const dip = curve([[0, 0.6], [0.06, 1], [0.4, 1], [0.5, 0], [0.9, 0], [1, 0.6]], true);
      const LOCK: V3 = [0.72, 0.72, 0.34];
      return (p: Pose, _t: number, u: number) => {
        const d = 0.512, k = pull(u), w = clamp(dip(u), 0, 1), back = late1(pull, u, -0.04), arms = late1(pull, u, 0.05);
        p.hips(0, -d + 0.03, -0.07, lerp(10, -10, back), 0, 0);
        p.spine(lerp(24, -8, back), 0, 0);
        p.head(lerp(-14, 8, k), 0, 0);
        for (const [side, s] of [['L', 1], ['R', -1]] as const) {
          // (in metres from the rower's place, to the left, up and ahead: `at` turns them to the arm's own side)
          const H: V3 = [s * lerp(0.14, 0.2, arms), 0.71 + 0.11 * w, lerp(0.56, 0.12, arms)];
          const dir = unit([s * LOCK[0] - H[0], LOCK[1] - H[1], LOCK[2] - H[2]]);
          p.arm(side, { ...REST, shrug: 3 + 3 * w });
          p.reach(side, { at: at(side, H), space: 'world', point: 'grip', elbow: [0.5, -0.9, -0.3], roll: -60 });
          p.grip(side, { up: dir, fwd: [0, -0.15, 1] });
        }
        p.fingers('both', 1);
        p.foot('L', { x: 0.13, z: d + 0.18, yaw: 10, pitch: -22 });
        p.foot('R', { x: -0.13, z: d + 0.18, yaw: 10, pitch: -22 });
      };
    })(),
  },

  Wring: {
    label: 'Wring out a cloth',
    group: 'Work',
    duration: 3,
    loop: true,
    fn: (() => {
      // a wet cloth gathered to a rope between the two fists before the belly: twisted hard, eased, twisted again,
      // and shaken out once
      const tw = curve([[0, 0], [0.1, 0], [0.3, 1], [0.4, 1], [0.5, 0.2], [0.68, 1], [0.78, 1], [0.92, 0], [1, 0]], true);
      const weight = shifts(3, [0.15, 0.35], [1.6, -0.35]);
      return (p: Pose, _t: number, u: number) => {
        const k = clamp(tw(u), 0, 1), sh = pulse(u, 0.84, 0.88, 0.94, 0.99) * Math.sin(u * TAU * 10);
        const w = weight(u), way = u < 0.5 ? 1 : -1;
        // (the whole of it goes into the twist: the shoulders turn with the one fist and the hips against them)
        p.hips(0, -0.03 - 0.025 * k, -0.02, 5 + 2 * k, -3 * way * k, 0);
        p.spine(9 + 7 * k, 7 * way * k, 3 * way * k);
        p.head(20 - 4 * k, -4 * way * k, 0);
        for (const [side, s] of [['L', 1], ['R', -1]] as const) {
          p.arm(side, { ...REST, shrug: 3 + 5 * k });
          p.reach(side, { at: [0.15 - 0.015 * k, -0.12 - 0.01 * k + 0.025 * sh, 0.27], space: 'body', elbow: [0.9, -0.5 - 0.2 * k, -0.2], roll: -60 + s * 40 * k });
        }
        p.fingers('both', 1);
        p.foot('L', { x: 0.11, z: 0.03, yaw: 12 });
        p.foot('R', { x: -0.11, z: -0.03, yaw: 14 });
        shiftWith(p, w);
      };
    })(),
  },

  Chainsaw: {
    label: 'Cut with a chainsaw',
    group: 'Work',
    duration: 3.6,
    loop: true,
    fn: (() => {
      // feet wide, the saw before the right hip with its bar ahead and a little down: it goes down through a log
      // 0.7 m ahead, shaking in the hands while it cuts, and is lifted back with a look at the cut
      const down = curve([[0, 0], [0.1, 0.05], [0.6, 1], [0.68, 1], [0.82, 0.1], [1, 0]], true);
      return (p: Pose, t: number, u: number) => {
        const k = down(u), cuts = pulse(u, 0.08, 0.14, 0.6, 0.68), buzz = cuts * Math.sin(t * TAU * 9), big = Math.max(0, tall(p));
        p.hips(0.01, -0.07 - 0.045 * k - 0.02 * big, -0.03, 8 + 5 * k, -8, 0);
        weigh(p, 0.15 + 0.1 * k);
        p.spine(11 + 7 * k + 3 * big, -6, 0);
        p.head(16 + 4 * k - 8 * pulse(u, 0.72, 0.8, 0.9, 0.98), 5, 0);
        const R: V3 = [-0.17, 0.96 - 0.17 * k + 0.002 * buzz, 0.21 + 0.02 * k];
        // the way the bar points, what is up for the saw (square to the bar, in the upright plane) and its left side
        const F = unit([0.1, -0.2 - 0.12 * k, 1]), U = unit([-F[1] * F[0], 1 - F[1] * F[1], -F[1] * F[2]]);
        const X: V3 = [U[1] * F[2] - U[2] * F[1], U[2] * F[0] - U[0] * F[2], U[0] * F[1] - U[1] * F[0]];
        const L: V3 = [R[0] + CHAINSAW.up * U[0] + CHAINSAW.ahead * F[0], R[1] + CHAINSAW.up * U[1] + CHAINSAW.ahead * F[1], R[2] + CHAINSAW.up * U[2] + CHAINSAW.ahead * F[2]];
        p.arm('R', { ...REST, shrug: 3 });
        p.reach('R', { at: at('R', R, p.size), space: 'world', point: 'grip', elbow: [0.8, -0.5, -0.6] });
        p.grip('R', { up: U, fwd: F });
        // the left fist on top of the hoop, the thumb to the right
        p.arm('L', { ...REST, shrug: 4 });
        p.reach('L', { at: at('L', L, p.size), space: 'world', point: 'grip', elbow: [0.8, -0.6, -0.2] });
        p.grip('L', { up: [-X[0], -X[1], -X[2]], fwd: F });
        p.fingers('both', 1);
        p.foot('L', { x: 0.16, z: 0.14, yaw: 10 });
        p.foot('R', { x: -0.16, z: -0.1, yaw: 24 });
      };
    })(),
  },

  Drill: {
    label: 'Drill a hole',
    group: 'Work',
    duration: 3,
    loop: true,
    fn: (() => {
      // at a wall half a metre ahead: the left hand flat on it, the drill at the height of the chest and square to
      // the wall; the weight goes in behind it while the bit goes in, and it is drawn out
      const into = curve([[0, 0], [0.12, 0.1], [0.6, 1], [0.7, 1], [0.82, 0], [1, 0]], true);
      return (p: Pose, t: number, u: number) => {
        const k = into(u), buzz = pulse(u, 0.1, 0.16, 0.7, 0.76) * Math.sin(t * TAU * 9);
        p.hips(0, -0.03, -0.03 + 0.03 * k, 3 + 3 * k, -10, 0);
        weigh(p, lerp(-0.1, 0.3, k));
        p.spine(4 + 4 * k, -8, 0);
        p.head(5, -6, 0);
        p.arm('L', { ...REST, wrist: [-60, 0, 0], shrug: 3 });
        p.reach('L', { at: at('L', [0.2, 1.3, 0.45], p.size), space: 'world', point: 'grip', elbow: [0.9, -0.6, -0.2], roll: -20 });
        p.arm('R', { ...REST, shrug: 3 + 3 * k });
        p.reach('R', { at: at('R', [-0.12, 1.2 + 0.0015 * buzz, 0.21 + 0.07 * k], p.size), space: 'world', point: 'grip', elbow: [0.6, -0.8, -0.4] });
        p.grip('R', { up: [0, 1, 0], fwd: [0, 0, 1] });
        p.fingers('R', 1).fingers('L', 0.08);
        p.foot('L', { x: 0.12, z: 0.12, yaw: 8 });
        p.foot('R', { x: -0.14, z: -0.1, yaw: 22 });
      };
    })(),
  },

  Jackhammer: {
    label: 'Break ground with a jackhammer',
    group: 'Work',
    duration: 2.8,
    loop: true,
    fn: (() => {
      // feet apart over the breaker, both fists on its bar with the backs of the hands up, the arms nearly straight
      // and the weight on it: it hammers and sinks a hand into the ground, is heaved out and set down a little on
      const sink = curve([[0, 0], [0.08, 0], [0.62, 1], [0.7, 1], [0.84, -0.6], [0.94, 0], [1, 0]], true);
      return (p: Pose, t: number, u: number) => {
        const k = sink(u), runs = pulse(u, 0.06, 0.1, 0.64, 0.7), buzz = runs * Math.sin(t * TAU * 9), big = Math.max(0, tall(p));
        const y = 0.98 - 0.06 * k + 0.004 * buzz;
        p.hips(0, -0.06 - 0.04 * Math.max(0, k) - 0.03 * big + 0.003 * buzz, -0.05, 9 + 3 * big, 0, 0);
        p.spine(13 + 5 * Math.max(0, k) + 3 * big, 0, 0);
        p.head(20 + 1.5 * buzz, 0, 0);
        for (const [side, s] of [['L', 1], ['R', -1]] as const) {
          p.arm(side, { ...REST, shrug: 5 + 3 * runs + 1.5 * buzz });
          p.reach(side, { at: at(side, [s * JACKHAMMER.apart / 2, y, 0.3], p.size), space: 'world', point: 'grip', elbow: [0.9, -0.3, -0.4] });
          p.grip(side, { up: [-s, 0, 0], fwd: [0, 0, 1] });
        }
        p.fingers('both', 1);
        p.foot('L', { x: 0.17, z: 0.02, yaw: 16 });
        p.foot('R', { x: -0.17, z: -0.02, yaw: 16 });
      };
    })(),
  },

  Thresh: {
    label: 'Thresh with a flail',
    group: 'Work',
    duration: 1.7,
    loop: true,
    fn: (() => {
      // the staff goes up and back over the right shoulder, slowly, and is brought down with the back and the knees:
      // it stops short over the floor and the beater at its end lies down flat on the sheaves, 1.2 to 1.7 m ahead
      const sw = curve([[0, 0], [0.4, 1], [0.5, 1.03], [0.59, 0.72], [0.66, 0], [0.74, 0.07], [0.86, 0]], true);
      // (the trunk goes down evenly; the fists gather speed into the blow)
      const trunk = curve([[0, 0], [0.4, 1], [0.5, 1.03], [0.66, 0], [0.74, 0.07], [0.86, 0]], true);
      const give = curve([[0, 0], [0.62, 0], [0.7, 1], [0.88, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        // the legs and the back lead, the fists follow, the staff is a little behind them
        const body = clamp(trunk(u + 0.025), 0, 1.03), h = clamp(sw(u), 0, 1.03), hl = clamp(sw(u - 0.03), 0, 1.03), big = tall(p);
        p.hips(0, -0.1 * (1 - body) - 0.025 * give(u) - 0.03 * Math.max(0, big), -0.05 * (1 - body), 4 + 15 * (1 - body) + 3 * big, -5 * body, 0);
        weigh(p, lerp(0.3, -0.2, body));
        p.spine(lerp(30, -8, body) + 5 * big, -6 * body, 0);
        p.head(lerp(-14, 8, body), 4 * body, 0);
        const a = lerp(-37, 118, hl) * DEG, dir: V3 = [-0.03 * hl, Math.sin(a), Math.cos(a)];
        const R: V3 = mix3([-0.05, 0.7, 0.34], [-0.04, 1.5, 0.16], h);
        R[2] += 0.12 * Math.sin(Math.PI * clamp(h, 0, 1)); // out round the chest on the way up, so the lower fist is not driven behind the ribs
        p.arm('R', { ...REST, shrug: 12 * h });
        p.arm('L', { ...REST, shrug: 10 * h });
        const pole: V3 = [lerp(0.5, 1, h), lerp(-1, 0.2, h), lerp(0, 0.3, h)];
        p.reach('R', { at: at('R', R, p.size), space: 'world', point: 'grip', elbow: pole });
        p.reach('L', { at: at('L', [R[0] - 0.24 * dir[0], R[1] - 0.24 * dir[1], R[2] - 0.24 * dir[2]], p.size), space: 'world', point: 'grip', elbow: pole });
        p.grip('R', swung(unit(dir), [1, 0, 0]));
        p.fingers('both', 1);
        p.foot('L', { x: 0.11, z: 0.12, yaw: 12 });
        p.foot('R', { x: -0.11, z: -0.1, yaw: 24 });
      };
    })(),
  },

  Lay: {
    label: 'Lay bricks',
    group: 'Work',
    duration: 4,
    loop: true,
    fn: (() => {
      // at a wall 0.9 m up and 0.46 m ahead: the trowel spreads a bed of mortar along its top; the brick, held from
      // above in the left hand, is set down on it and worked home; the trowel cuts off what is squeezed out of the joint
      const spread = curve([[0, 0], [0.06, 0], [0.3, 1], [0.4, 1], [0.52, 0.5], [1, 0.5]], false);
      const down = curve([[0, 0], [0.3, 0], [0.5, 1], [0.84, 1], [0.97, 0], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const s = spread(u), d = down(u), work = pulse(u, 0.5, 0.56, 0.62, 0.7), scrape = pulse(u, 0.52, 0.6, 0.86, 0.96), run = smoothstep(0.62, 0.82, u);
        const dy = clamp((p.work ?? {}).height ?? 0.9, 0.6, 1.2) - 0.9, big = bent(p, -dy);
        p.hips(0.012 * d - 0.01 * (1 - s), -0.03 - 0.02 * d - 0.03 * Math.max(0, big), -0.015 * big, 5 + 3 * d + 3 * big, 3 * d - 4 * (1 - d) * s, 0);
        weigh(p, lerp(-0.2, 0.25, d));
        p.spine(10 + 5 * d + 7 * big, 4 * d - 5 * (1 - d) * s, 0);
        p.head(16 + 2 * d, lerp(-10, 10, d) , 0);
        // the brick: waiting by the left hip, then down on the bed, pressed and wriggled
        const wr = work * Math.sin(u * 4 * Math.PI * 12);
        p.arm('L', { ...REST, shrug: 2 });
        p.reach('L', { at: at('L', mix3([0.33, 1.08 + dy, 0.2], [0.17 + 0.004 * wr, 1.0 + dy - 0.008 * work, 0.48], d), p.size), space: 'world', point: 'grip', elbow: [0.8, -0.3, -0.5] });
        p.grip('L', { up: [0, -0.12, 1], fwd: [-1, 0.1 * (1 - d), 0] });
        p.fingers('L', 0.35);
        // the trowel: its blade flat along the top, from the right to the middle; then up on edge against the face under the brick
        const flat: V3 = mix3([-0.34, 0.99 + dy, 0.24], [-0.1, 0.985 + dy, 0.26], s), edge: V3 = [lerp(-0.3, -0.04, run), 0.9 + dy, 0.37];
        const a = lerp(28, 40, s) * DEG;
        p.arm('R', { ...REST, shrug: 3 });
        p.reach('R', { at: at('R', mix3(flat, edge, scrape), p.size), space: 'world', point: 'grip', elbow: [0.8, -0.6, -0.3] });
        p.grip('R', { up: unit(mix3([Math.sin(a), -0.1, Math.cos(a)], [1, 0.12, 0.1], scrape)), fwd: unit(mix3([0, -1, -0.1], [0, 0, 1], scrape)) });
        p.fingers('R', 1);
        p.foot('L', { x: 0.1, z: 0.04, yaw: 14 });
        p.foot('R', { x: -0.11, z: -0.04, yaw: 20 });
      };
    })(),
  },

  Snip: {
    label: 'Cut cloth with scissors',
    group: 'Work',
    duration: 3.2,
    loop: true,
    fn: (() => {
      // at a table 0.9 m up: the left hand flat on the cloth, the scissors under the right going away from the cutter
      // along a line, four bites of a hand's width; then the cut piece is smoothed and the scissors come back
      const BITES = [0.3, 0.75, 1.2, 1.65];
      return (p: Pose, t: number, u: number) => {
        const shut = BITES.reduce((s, c) => s + dip(t, c, 0.12), 0);
        const on = BITES.reduce((s, c) => s + smoothstep(c - 0.2, c + 0.1, t), 0) / BITES.length, back = smoothstep(0.66, 0.92, u);
        const go = on * (1 - back), smooth = pulse(u, 0.6, 0.7, 0.84, 0.95);
        const dy = tableAt(p.work), big = bent(p, -dy);
        p.hips(-0.006, -0.04 - 0.03 * Math.max(0, big), -0.015 - 0.02 * big + 0.012 * go, 4 + 3 * big + 2 * go, 0, 0);
        p.spine(11 + 4 * go + 8 * big, -3 + 4 * smooth, 0);
        p.head(24 - 3 * go, 2 - 8 * smooth, 0);
        p.arm('L', { ...REST, wrist: [-24, 0, 0], shrug: 3 });
        p.reach('L', { at: at('L', [0.13 + 0.05 * smooth, 0.945 + dy, 0.36 + 0.08 * Math.sin(Math.PI * smooth)], p.size), space: 'world', point: 'grip', elbow: [0.8, -0.6, -0.2], roll: -80 });
        p.fingers('L', 0.12);
        // the lower blade slides on the table; the fist opens and shuts on the loops
        p.arm('R', { ...REST, shrug: 3 });
        p.reach('R', { at: at('R', [-0.06, 0.955 + dy + 0.006 * (1 - shut), lerp(0.2, 0.4, go)], p.size), space: 'world', point: 'grip', elbow: [0.9, -0.6, -0.4] });
        p.grip('R', { up: [0.06, -0.06, 1], fwd: [-1, 0, 0.06] });
        p.fingers('R', 0.7 + 0.3 * shut);
        p.foot('L', { x: 0.09, z: 0.04, yaw: 12 });
        p.foot('R', { x: -0.09, z: -0.03, yaw: 16 });
      };
    })(),
  },

  Pump: {
    label: 'Work a pump handle',
    group: 'Work',
    duration: 1.8,
    loop: true,
    fn: (() => {
      // the handle of a pump or a smith's bellows: a bar that comes toward the figure from a pivot 1.05 m up and 1 m
      // ahead, a bar across its end going between 1.3 m and 0.8 m up; borne down with the back, let up easier, a fist on
      // each end of the bar, the backs of the hands up
      const dn = curve([[0, 0], [0.34, 1], [0.44, 1.02], [0.86, 0.04], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const k = dn(u), kb = late1(dn, u, -0.03), a = lerp(25, -27, k) * DEG, d: V3 = [0, -Math.sin(a), Math.cos(a)], big = tall(p);
        const on = (r: number): V3 => [0, 1.05 - r * d[1], 1 - r * d[2]];
        p.hips(0, -0.03 - 0.07 * kb - 0.03 * Math.max(0, big), -0.02 * kb, 4 + 8 * kb + 3 * big, 0, 0);
        p.spine(6 + 15 * kb + 5 * big, 0, 0);
        p.head(8 - 4 * kb, 0, 0);
        const e: V3 = [0.8, -0.7, -0.3];
        p.arm('R', { ...REST, shrug: 8 * (1 - k) });
        p.arm('L', { ...REST, shrug: 8 * (1 - k) });
        const end = on(0.6);
        for (const [side, s] of [['L', 1], ['R', -1]] as const) {
          p.reach(side, { at: at(side, [s * 0.14, end[1], end[2]], p.size), space: 'world', point: 'grip', elbow: e });
          p.grip(side, { up: [-s, 0, 0], fwd: d });
        }
        p.fingers('both', 1);
        p.foot('L', { x: 0.1, z: 0.1, yaw: 10 });
        p.foot('R', { x: -0.11, z: -0.08, yaw: 22 });
      };
    })(),
  },

  Barrow: {
    label: 'Wheel a barrow',
    group: 'Move',
    duration: 1.1,
    loop: true,
    speed: 0.9,
    fn: (() => {
      const ST = 0.62;
      const z = stride(ST, 0.28, 0.44, [[0.8, 0.04], [0.93, 0.3]]);
      const y = curve([[0, 0], [ST, 0], [0.72, 0.06], [0.82, 0.05], [0.93, 0.025]], true);
      const pitch = curve([[0, -10], [0.09, 0], [0.33, 0], [0.5, 16], [ST, 46], [0.72, 28], [0.86, -4], [0.95, -12]], true);
      const along: V3 = [0, -Math.sin(BARROW.slope), Math.cos(BARROW.slope)], under: V3 = [0, -Math.cos(BARROW.slope), -Math.sin(BARROW.slope)];
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU, big = tall(p);
        // the handles lifted at arm's length beside the hips and held level there: the wheel stays on the ground, so
        // the hands do not go up and down with the steps; the back leans into it a little, the eyes are on the way ahead
        p.hips(0.025 * Math.sin(a - 0.3), -0.05 - 0.01 * Math.cos(2 * a - 0.35) - 0.03 * Math.max(0, big), -0.02, 7 + 3 * big, -4 * Math.cos(a), 3 * Math.sin(a));
        p.spine(8 + 4 * big, 3 * Math.cos(a), -2 * Math.sin(a));
        p.head(-8 - 3 * big, -2 * Math.cos(a), 0);
        for (const [side, s] of [['L', 1], ['R', -1]] as const) {
          p.arm(side, { ...REST, shrug: -3 });
          p.reach(side, { at: at(side, [(s * BARROW.apart) / 2, BARROW.grip, 0.1], p.size), space: 'world', point: 'grip', elbow: [0.5, -0.2, -0.9] });
          p.grip(side, { up: along, fwd: under });
        }
        p.fingers('both', 1);
        const foot = (v: number, x: number) => ({ x, z: z(v), y: y(v), pitch: pitch(v), yaw: 10 });
        p.foot('L', foot(u, 0.07));
        p.foot('R', foot(u + 0.5, -0.07));
      };
    })(),
  },

  Milk: {
    label: 'Milk',
    group: 'Work',
    duration: 1.5,
    loop: true,
    fn: (() => {
      // on a low stool, knees wide round the pail, the head against the flank: the two fists pull in turn, each a
      // squeeze from the top of the fist down and a let go
      const pull = curve([[0, 0], [0.28, 1], [0.4, 1], [0.56, 0], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const d = 0.512, l = pull(u), r = pull(u + 0.5);
        p.hips(0, -d - 0.08, -0.07, 12, 0, 0);
        p.spine(26 + 1.5 * (l + r), 3 * (l - r), 0);
        p.head(-4, -24, 8);
        for (const [side, s, k] of [['L', 1, l], ['R', -1, r]] as const) {
          p.arm(side, { ...REST, shrug: 2 + 3 * k });
          p.reach(side, { at: at(side, [s * 0.1, 0.5 - 0.07 * k, 0.47]), space: 'world', point: 'grip', elbow: [0.9, -0.5, -0.2] });
          p.grip(side, { up: [0, 1, 0.12], fwd: [0, -0.12, 1] });
          p.fingers(side, 0.55 + 0.45 * k);
        }
        p.foot('L', { x: 0.27, z: d - 0.16, yaw: 34 });
        p.foot('R', { x: -0.27, z: d - 0.16, yaw: 34 });
      };
    })(),
  },

  HangWash: {
    label: 'Hang out the washing',
    group: 'Work',
    duration: 4,
    loop: true,
    fn: (() => {
      // a piece taken from a basket that stands at the left on something knee high, lifted to a line 1.62 m up and
      // 0.38 m ahead, held there while the other hand pegs it and smooths it along the line; then down for the next
      const up = curve([[0, 0], [0.1, 0.02], [0.36, 1], [0.7, 1], [0.92, 0.04], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const k = clamp(up(u), 0, 1), body = clamp(late1(up, u, -0.03), 0, 1), peg = pulse(u, 0.3, 0.44, 0.7, 0.84), smooth = smoothstep(0.52, 0.68, u);
        const dy = clamp((p.work ?? {}).height ?? 1.62, 1.4, 1.85) - 1.62, big = tall(p);
        p.hips(0.03 * (1 - body), -0.02 - 0.07 * (1 - body) - 0.02 * Math.max(0, big) * (1 - body), -0.02 * (1 - body), 3 + 12 * (1 - body), 8 * (1 - body), 0);
        weigh(p, lerp(0.35, 0, body));
        p.spine(lerp(22, -6, body), lerp(10, 0, body), 0);
        p.head(lerp(14, -22, k), lerp(14, 2 + 8 * smooth, k), 0);
        p.arm('R', { ...REST, shrug: 10 * k });
        p.reach('R', { at: at('R', mix3([0.2, 0.84, 0.36], [-0.13, 1.62 + dy, 0.38], k), p.size), space: 'world', point: 'grip', elbow: [0.9, -0.6, -0.2] });
        // (the palm to the line and the fingers up: the piece hangs flat from under the hand)
        p.grip('R', { up: mix3([0.3, 0.3, 0.9], [1, 0.1, 0], k), fwd: mix3([0, -1, 0.2], [0, 1, 0.15], k) });
        p.fingers('R', lerp(0.7, 0.25, pulse(u, 0.46, 0.52, 0.9, 0.98)));
        // the peg hand: up to the line beside the other, a push, and a hand's width along
        p.arm('L', { ...REST, shrug: 8 * peg });
        p.reach('L', { at: at('L', [0.12 + 0.2 * smooth, 1.63 + dy - 0.015 * pulse(u, 0.44, 0.47, 0.49, 0.53), 0.38], p.size), space: 'world', point: 'grip', elbow: [0.9, -0.6, -0.2], mix: peg });
        p.fingers('L', 0.75, 0.75, 0.3);
        p.foot('L', { x: 0.11, z: 0.05, yaw: 16 });
        p.foot('R', { x: -0.1, z: -0.03, yaw: 12 });
      };
    })(),
  },

  Cycle: {
    label: 'Ride a bicycle',
    group: 'Act',
    duration: 0.9,
    loop: true,
    speed: 5,
    fn: (p: Pose, _t: number, u: number) => {
      // on the saddle of a bicycle, leant forward onto the bar: the feet go round on the pedals, one turn of the
      // cranks to the loop, the hips rocking a little over the leg that pushes, the head up to see the road
      // (the saddle is higher than the rider's crotch is when standing: the leg is nearly straight at the bottom of the turn)
      const a = u * TAU, CRANK = BIKE.crank, BB = BIKE.bracket, BAR = BIKE.bar;
      p.hips(0.008 * Math.sin(a), 0.12, -0.06, 30, 2 * Math.sin(a), 2.5 * Math.sin(a));
      p.spine(24, -2 * Math.sin(a), -2 * Math.sin(a));
      p.head(-38, 0, 0);
      for (const [side, s] of [['L', 1], ['R', -1]] as const) {
        p.arm(side, { ...REST, shrug: 5 });
        p.reach(side, { at: at(side, [(s * BIKE.apart) / 2, BAR[1], BAR[2]]), space: 'world', point: 'grip', elbow: [0.9, -0.6, -0.1] });
        p.grip(side, { up: [-s, 0, 0], fwd: [0, 0, 1] });
        // (the right pedal is ahead and level as the loop starts, and goes down from there)
        const th = -a + (s > 0 ? Math.PI : 0);
        p.foot(side, { x: s * 0.1, y: BB[1] + CRANK * Math.sin(th), z: BB[2] + CRANK * Math.cos(th), pitch: 12 - 10 * Math.cos(th), yaw: 4 });
      }
      p.fingers('both', 1);
    },
  },

  Measure: {
    label: 'Measure and mark',
    group: 'Work',
    duration: 4.4,
    loop: true,
    fn: (() => {
      // at a table 0.9 m up: the rule laid down under the flat of the left hand, a tick of the pencil at its far end
      // and one at its middle, then the rule is lifted on a hand's width for the next and comes back
      const TICKS = [0.3, 0.5];
      const px = curve([[0, -0.16], [0.2, -0.16], [0.28, -0.25], [0.36, -0.25], [0.46, -0.06], [0.56, -0.06], [0.68, -0.16], [1, -0.16]]);
      return (p: Pose, _t: number, u: number) => {
        const down = 1 - pulse(u, 0.6, 0.7, 0.86, 0.97), on = pulse(u, 0.62, 0.74, 0.84, 0.97);
        const tick = TICKS.reduce((s, c) => s + dip(u, c, 0.035), 0), at2 = pulse(u, 0.22, 0.28, 0.54, 0.64), look = pulse(u, 0.62, 0.7, 0.82, 0.92);
        const dy = tableAt(p.work), big = bent(p, -dy);
        p.hips(0.004, -0.04 - 0.03 * Math.max(0, big), -0.015 - 0.02 * big + 0.01 * at2, 4 + 3 * big + 2 * at2, 0, 0);
        p.spine(11 + 4 * at2 + 8 * big, -4 * at2 + 3 * look, 0);
        p.head(25 - 4 * look, -6 * at2 + 8 * look, 0);
        // the hand lies on the rule: its palm down, the fingers away; the rule's face is 1.3 cm over the grip point
        p.arm('L', { ...REST, shrug: 3 });
        p.reach('L', { at: at('L', [0.13, 0.887 + dy + 0.03 * (1 - down), 0.34 + 0.07 * on], p.size), space: 'world', point: 'grip', elbow: [0.8, -0.6, -0.2] });
        p.grip('L', { up: [0, 0.02 * (1 - down), 1], fwd: [0, -1, 0] });
        p.fingers('L', 0.04);
        // the pencil's point at the rule's far edge: a short stroke towards the body at each tick
        const pen: V3 = [px(u), 0.9 + dy + 0.022 * (1 - at2) + 0.01 * at2 * (1 - tick), 0.366 - 0.012 * tick - 0.07 * (1 - at2)];
        p.arm('R', { ...REST, wrist: [-12, 8, 0], shrug: 3 });
        p.reach('R', { at: at('R', pen, p.size), space: 'world', point: 'pinch', tip: PEN, elbow: [0.9, -0.5, -0.2], roll: -35 });
        p.fingers('R', 0.8, 0.62, 0.5).hand('R', 0.85);
        p.foot('L', { x: 0.09, z: 0.04, yaw: 12 });
        p.foot('R', { x: -0.09, z: -0.03, yaw: 16 });
      };
    })(),
  },
  Pitch: {
    label: 'Pitch hay',
    group: 'Work',
    duration: 2.4,
    loop: true,
    fn: (() => {
      // a fork of a metre, held as the spade is: where the fist on its crossbar is and where its tines are, in metres
      // from the figure's place (to its left, up, ahead), round the loop. Run low into the heap ahead; pressed home; the
      // handle down beside the hip and the load up; swung up over the head and pitched on to the left; and back down
      const KEYS: [number, V3, V3][] = [
        [0, [-0.15, 0.98, 0.02], [0.03, 0.4, 0.72]],
        [0.16, [-0.13, 0.74, 0.16], [0.03, 0.07, 0.9]],
        [0.25, [-0.13, 0.72, 0.19], [0.03, 0.06, 0.93]],
        [0.4, [-0.2, 0.74, 0.03], [0.06, 0.8, 0.76]],
        [0.54, [-0.22, 0.86, 0], [0.2, 1.5, 0.52]],
        [0.63, [-0.2, 0.98, 0.05], [0.32, 1.84, 0.44]],
        [0.71, [-0.18, 1.04, 0.1], [0.34, 1.92, 0.52]],
        [0.87, [-0.16, 1.0, 0.04], [0.12, 1.0, 0.74]],
      ];
      const path = (i: 1 | 2) => [0, 1, 2].map((k) => curve(KEYS.map((key) => [key[0], key[i][k]] as [number, number]), true));
      const top = path(1), tip = path(2);
      // the other hand, down the shaft: near the top to run it in, well down it to lift and to pitch
      const apart = curve([[0, 0.3], [0.2, 0.3], [0.4, 0.42], [0.56, 0.46], [0.71, 0.46], [0.87, 0.36]], true);
      return (p: Pose, _t: number, u: number) => {
        // the fork is a metre for anyone and the heap lies on the ground: a small body has its hands lower, as high on it as on any
        const b = clamp(p.size / 0.963, 0.6, 1.12);
        const ty = tip[1](u) * lerp(1, b, smoothstep(0.2, 0.8, tip[1](u)));
        const T: V3 = [top[0](u) * b, Math.min(top[1](u) * b, ty + 0.99), top[2](u) * b];
        const dy = clamp(ty - T[1], -0.98, 0.98);
        const hx = tip[0](u) - top[0](u), hz = tip[2](u) - top[2](u), h = Math.sqrt(Math.max(0.03, 1 - dy * dy)) / hyp(hx, hz);
        const D: V3 = unit([hx * h, dy, hz * h]);
        const k = apart(u);
        const low: V3 = [T[0] + D[0] * k, T[1] + D[1] * k, T[2] + D[2] * k];
        const down = pulse(u, 0.04, 0.16, 0.27, 0.42), lift = pulse(u, 0.27, 0.42, 0.5, 0.6), toss = pulse(u, 0.46, 0.63, 0.72, 0.92);
        // the weight goes into the thrust, comes back under the load and goes up and on with the pitch
        p.hips(0.02 * toss, -0.06 - 0.12 * down - 0.05 * lift + 0.035 * toss, -0.02 + 0.05 * down - 0.04 * lift + 0.02 * toss, 7 + 20 * down + 5 * lift - 5 * toss, 10 * toss - 4 * down, 0);
        weigh(p, 0.5 * down - 0.4 * lift + 0.4 * toss);
        p.spine(9 + 16 * down + 4 * lift - 10 * toss, 14 * toss, 0);
        p.head(12 - 22 * toss, 16 * pulse(u, 0.56, 0.64, 0.76, 0.9), 0);
        p.arm('R', { ...REST, shrug: 4 + 4 * down });
        p.reach('R', { at: at('R', T, p.size), space: 'world', point: 'grip', elbow: [1, -0.3, -0.5], roll: -70 });
        p.arm('L', { ...REST, shrug: 3 + 8 * toss });
        p.reach('L', { at: at('L', low, p.size), space: 'world', point: 'grip', elbow: [0.8, -0.6, -0.2], roll: lerp(-60, 40, smoothstep(0.3, 0.5, u) * (1 - smoothstep(0.8, 0.95, u))) });
        // the crossbar level across the shaft, the thumb to the inside; at the top the tines are turned to shed the load
        const turn = 0.8 * pulse(u, 0.62, 0.69, 0.75, 0.88);
        p.grip('R', { fwd: D, up: unit([D[2] + 0.2, turn, -D[0]]), lead: 'fwd' });
        p.fingers('both', 1);
        p.foot('L', { x: 0.11, z: 0.14, yaw: 14 });
        p.foot('R', { x: -0.11, z: -0.12, yaw: 30 });
      };
    })(),
  },
  ThrowSpear: {
    label: 'Throw a spear',
    group: 'Ranged',
    duration: 1.5,
    loop: false,
    fn: (() => {
      // the spear lies in the upturned hand beside the ear, its point at the mark: drawn back over the rear foot with
      // the other arm out at the mark, then the hips come round, the chest after them and the arm last, over a step;
      // the hand lets go high and ahead and goes on down across the body
      const REL = 0.66;
      const hx = curve([[0, -0.25], [0.34, -0.33], [0.5, -0.35], [REL, -0.17], [0.78, 0.02], [1.0, 0.04], [1.5, -0.26]]);
      const hy = curve([[0, 1.5], [0.34, 1.55], [0.5, 1.56], [REL, 1.74], [0.78, 1.3], [1.0, 0.98], [1.5, 0.79]]);
      const hz = curve([[0, 0.08], [0.34, -0.3], [0.5, -0.36], [REL, 0.6], [0.78, 0.68], [1.0, 0.5], [1.5, 0.1]]);
      const yaw = curve([[0, 0], [0.34, -40], [0.5, -48], [0.62, 30], [0.72, 44], [1.0, 36], [1.5, 0]]);
      const lunge = curve([[0, 0], [0.28, -0.07], [0.42, -0.08], [0.78, 0.18], [1.0, 0.17], [1.5, 0]]);
      const drop = curve([[0, -0.03], [0.44, -0.07], [0.74, -0.12], [1.0, -0.1], [1.5, -0.03]]);
      const step = curve([[0, 0.02], [0.42, 0.02], [0.63, 0.44], [1.12, 0.44], [1.4, 0.02], [1.5, 0.02]]);
      const lift = curve([[0, 0], [0.42, 0], [0.53, 0.08], [0.63, 0], [1.12, 0], [1.26, 0.05], [1.4, 0], [1.5, 0]]);
      return (p: Pose, t: number) => {
        const yw = yaw(t), hyw = yaw(t + 0.04), lg = lunge(t), k = clamp(lg / 0.2, 0, 1), back = clamp(-lg / 0.08, 0, 1);
        const gone = smoothstep(REL, REL + 0.2, t), done = smoothstep(1.05, 1.45, t);
        p.hips(0, drop(t), lg, 4 + 0.22 * hyw, hyw * 0.45, -0.05 * hyw);
        p.spine(5 + 0.28 * yw, yw * 0.75, -0.1 * yw);
        p.head(-6 + 6 * gone, -(hyw * 0.45 + yw * 0.75) * 0.8, 0);
        // palm up under the shaft, the knuckles to the head, the thumb at the mark; the elbow out and high
        p.arm('R', { ...REST, shrug: 8 * back + 5 * pulse(t, 0.56, 0.66, 0.76, 1.0) });
        p.reach('R', { at: at('R', [hx(t), hy(t), hz(t)], p.size), space: 'world', point: 'grip', elbow: [lerp(1, 0.3, done), lerp(0.1, -0.8, gone), lerp(lerp(-0.5, -0.2, gone), -1, done)] });
        // (let go, it turns over to hang as a hand does: the thumb ahead, the knuckles down)
        p.grip('R', { up: unit([lerp(0.02, 0.3, gone) * (1 - done), lerp(0.2, -0.6, gone) * (1 - 0.6 * done), 1]), fwd: unit([1 - gone * (0.5 + 0.5 * done), lerp(0.15, -0.8, gone) - 0.2 * done, 0]) });
        // the other arm out at the mark, then pulled in to the chest as the throw comes through
        p.arm('L', mixArm(mixArm(REST, { raise: -8, fwd: 70, elbow: 10, twist: 0 }, back), { raise: -50, swing: -40, elbow: 62, twist: -10 }, k * (1 - done)));
        p.fingers('L', 0.4).fingers('R', lerp(1, 0.3, smoothstep(REL - 0.03, REL + 0.05, t)));
        p.foot('L', { x: 0.06, z: step(t), y: lift(t), yaw: 8 });
        p.foot('R', { x: -0.07, z: -0.04 - 0.14 * back, y: 0, pitch: 40 * k * (1 - done), yaw: 30 });
      };
    })(),
  },
  Curl: {
    label: 'Curl dumbbells',
    group: 'Act',
    duration: 2.6,
    loop: true,
    fn: (p, _t, u) => {
      // a weight in each fist, the elbows at the ribs: one comes up to the shoulder as the palm turns up, slowly down again
      // while the other comes up; the trunk leans a little away from the weight that rises and the knees give
      const up = curve([[0, 0], [0.06, 0], [0.3, 1], [0.38, 1], [0.72, 0], [1, 0]], true);
      const r = up(u), l = up((u + 0.5) % 1), b = r - l;
      p.hips(0.008 * b, -0.02 - 0.008 * (r + l), -0.012 * (r + l), 1 - 2 * (r + l), 2 * b, 1.2 * b);
      p.spine(2 - 3 * (r + l), 3 * b, -1.5 * b);
      p.head(2, -4 * b, 0);
      for (const [side, k] of [['R', r], ['L', l]] as const) {
        const e = smoothstep(0, 1, k);
        p.arm(side, { raise: -76 + 3 * e, swing: 2 + 8 * e, elbow: 24 + 118 * e, twist: -8, shrug: 2 + 5 * e, wrist: [10 * e, 0, 75 * smoothstep(0, 0.6, e)] });
      }
      p.fingers('both', 1);
      p.foot('L', { x: 0.13, z: 0.01, yaw: 12 });
      p.foot('R', { x: -0.13, z: -0.01, yaw: 12 });
    },
  },
  Wipe: {
    label: 'Wipe',
    group: 'Work',
    duration: 3.6,
    loop: true,
    body: 0, // (it leans on the other hand)
    fn: (p, _t, u) => {
      const a = u * TAU;
      // a cloth under the flat of the hand, taken in long ovals over a table top, with the other hand leaned on it;
      // then one spot is rubbed at, short and hard, before the ovals go on
      const rub = pulse(u, 0.56, 0.64, 0.82, 0.92);
      const wide = 1 - rub;
      const dy = tableAt(p.work);
      const cloth: V3 = [-0.16 - wide * 0.15 * sin(2 * a) - rub * (0.05 + 0.03 * sin(12 * a)), 0.918 + dy, 0.4 + wide * 0.05 * cos(2 * a) + rub * (0.02 + 0.018 * cos(12 * a))];
      // the body goes after the hand, and bears down on the spot
      const big = bent(p, -dy);
      p.hips(0.02 * wide * sin(2 * a), -0.045 - 0.012 * rub - 0.03 * Math.max(0, big), -0.02 - 0.02 * big, 4 + 2 * rub + 3 * big, 3 * wide * sin(2 * a), 0);
      p.spine(11 + 6 * rub + 2 * wide * cos(2 * a) + 8 * big, 6 * wide * sin(2 * a) + 4 * rub, 2 * wide * sin(2 * a));
      p.head(20 + 6 * rub, 8 * wide * sin(2 * a - 0.4) + 6 * rub, 0);
      p.arm('L', { ...REST, wrist: [-60, 0, 0], shrug: 6 + 3 * rub });
      p.reach('L', { at: at('L', [0.2, 0.93 + dy, 0.4], p.size), space: 'world', point: 'grip', elbow: [0.9, -0.5, -0.3], roll: -85 });
      p.arm('R', { ...REST, wrist: [-38, 0, 0], shrug: 3 + 4 * rub });
      p.reach('R', { at: at('R', cloth, p.size), space: 'world', point: 'grip', elbow: [0.8, -0.7, -0.3], roll: -85 });
      p.fingers('R', 0.12).fingers('L', 0.1);
      p.foot('L', { x: 0.1, z: 0.05, yaw: 16 });
      p.foot('R', { x: -0.1, z: -0.05, yaw: 20 });
    },
  },

  Write: {
    label: 'Write',
    group: 'Work',
    duration: 6,
    loop: true,
    fn: (p, t, u) => {
      const d = 0.512; // thigh length in leg lengths, as in Sit
      // seated at a desk: one hand flat on the paper, the other writing three lines across it, with a look up to think before the last
      const LINE = [0, 0.3, 0.68, 1];
      const line = u < LINE[1] ? 0 : u < LINE[2] ? 1 : 2;
      const from = LINE[line];
      const to = LINE[line + 1];
      // a line is written over most of its time, and the hand comes back to the margin in the rest; before the third it waits
      const think = pulse(u, 0.56, 0.6, 0.66, 0.7);
      const span = (to - from) * (line === 1 ? 0.72 : 0.86);
      const along = clamp((u - from) / span, 0, 1);
      const home = smoothstep(from + span, to, u);
      const col = along * (1 - home);
      const row = line === 2 ? 2 - 2 * home : line + home;
      const marks = (1 - home) * (along > 0 && along < 1 ? 1 : 0) * (1 - think);
      const b = sin(u * TAU * 2);
      // the desk as high as the clip was drawn at, or as the character was told: the back bends to a low one and is straighter at a high one
      const dy = deskAt(p.work, p.size) - 0.74;
      p.hips(0, -d + 0.03, -0.07, 2, 0, 0);
      p.spine(17 - 60 * dy - 6 * think - 0.8 * b, -3 + 3 * col + 2 * think, 2);
      p.head(24 - 30 * dy - 26 * think + 0.6 * b, 2 - 8 * col + 14 * think, -3 + 4 * think);
      p.arm('L', { ...REST, wrist: [-35, 0, 0], shrug: 4 + 30 * Math.max(0, dy) });
      p.reach('L', { at: at('L', [0.14, 0.765 + dy, 0.41]), space: 'world', point: 'grip', elbow: [0.9, -0.5, -0.2], roll: -80 });
      // the pen is in the fingertips and its point on the paper: a small quick hand, lifted a finger's breadth to come back
      const pen: V3 = [0.04 - 0.11 * col - 0.004 * marks * sin(t * TAU * 3.1), 0.744 + dy + 0.018 * sin(Math.PI * home) + 0.02 * think, 0.4 - 0.014 * row + 0.006 * marks * sin(t * TAU * 5.3)];
      p.arm('R', { ...REST, wrist: [-12, 8, 0], shrug: 4 + 30 * Math.max(0, dy) });
      p.reach('R', { at: at('R', pen), space: 'world', point: 'pinch', tip: PEN, elbow: [0.9, -0.5, -0.2], roll: -35 });
      p.fingers('R', 0.8, 0.62, 0.5).hand('R', 0.85).fingers('L', 0.08);
      p.foot('L', { x: 0.11, z: d - 0.16, yaw: 12 });
      p.foot('R', { x: -0.1, z: d - 0.04, yaw: 8 });
    },
  },

  TakeNotes: {
    label: 'Take notes',
    group: 'Work',
    duration: 5.2,
    loop: true,
    fn: (() => {
      // a board before the belly, tipped to the eyes with its top a little to the right: where its top, its face and its right
      // edge go as the one who holds it has them (the left grip's +Y, +Z and +X), and its middle from the chest
      const U: V3 = [-0.21, 0.57, 0.79];
      const F: V3 = [0.15, 0.82, -0.55];
      const X: V3 = [-0.96, 0, -0.26];
      const MID: V3 = [-0.02, -0.04, 0.285];
      // the pen's point: over the head of a line while the eyes are up, along the line, then a tick under it and back
      const px = curve([[0, -0.04], [0.4, -0.04], [0.78, 0.05], [0.86, 0.0], [0.9, 0.008], [0.95, 0.032], [1, -0.04]]);
      const py = curve([[0, 0.03], [0.78, 0.03], [0.86, -0.035], [0.9, -0.048], [0.95, -0.022], [1, 0.03]]);
      const pz = curve([[0, 0.02], [0.36, 0.02], [0.41, 0], [0.78, 0], [0.82, 0.016], [0.87, 0.014], [0.895, 0], [0.92, 0], [0.96, 0.02], [1, 0.02]]);
      return (p: Pose, t: number, u: number) => {
        const a = u * TAU;
        /** A place on the board, which has its own size: `x` to its right and `y` up it from the middle, `z` off the paper. */
        const on = (x: number, y: number, z = 0): V3 => [MID[0] + (X[0] * x + U[0] * y + F[0] * z) / p.size, MID[1] + (X[1] * x + U[1] * y + F[1] * z) / p.size, MID[2] + (X[2] * x + U[2] * y + F[2] * z) / p.size];
        // standing with a board on the left hand: a look up at what is noted, the eyes back down, a line written, a tick, and up again
        const look = pulse(u, 0.02, 0.1, 0.26, 0.36);
        const write = pulse(u, 0.41, 0.44, 0.75, 0.78);
        const tick = pulse(u, 0.86, 0.9, 0.92, 0.97);
        const b = sin(a * 2);
        p.hips(0.035, -0.035, -0.01, 1, 4, 2.5);
        weigh(p, 0.45);
        p.spine(5 + 3 * write - 3 * look - 0.8 * b, 5 - 4 * look, -2);
        p.head(22 - 30 * look + 2 * write, 8 - 14 * look, 2);
        // the board lies on the flat of the left hand, which is under its left half
        // (the palm is 1.8 cm under the grip point, the board's back on it, its paper 1 cm under the point: the wrist bent
        // and the forearm turned until the palm faces the way the board does, within a few degrees all the way through)
        p.arm('L', { ...REST, wrist: [45, 0, 0], shrug: 3 });
        p.reach('L', { at: at('L', on(-0.05, -0.02, 0.0096)), space: 'body', point: 'grip', elbow: [0.7, -1, -0.1], roll: 88 });
        p.grip('L', { up: U, fwd: F });
        const pen = on(px(u) + 0.003 * write * sin(t * TAU * 3.3), py(u) + 0.005 * write * sin(t * TAU * 5.1), pz(u));
        // (the hand turned onto its edge: the little finger lies on the paper, and does not go through the board to show on its back)
        p.arm('R', { ...REST, wrist: [35, -10, -10], shrug: 3 + 2 * write + 2 * tick });
        p.reach('R', { at: at('R', pen), space: 'body', point: 'pinch', tip: PEN, elbow: [0.8, -0.9, -0.1], roll: -60 });
        // (the fingers under the board lie straight along its back: curled at all, their tips come up through its face)
        p.fingers('R', 0.8, 0.62, 0.5).hand('R', 0.85).fingers('L', 0, null, 0.2);
        p.foot('L', { x: 0.07, z: 0.02, yaw: 18 });
        p.foot('R', { x: -0.09, z: -0.03, yaw: 24 });
      };
    })(),
  },

  Lever: {
    label: 'Lever',
    group: 'Work',
    duration: 3.6,
    loop: true,
    fn: (() => {
      // a bar across the front of the body, its claw under the edge of a thing at the left and both hands on its long end:
      // seated with a wiggle, borne down on, let up to bite deeper, and borne down on with the whole weight until the
      // thing gives; then let up. How steeply the bar comes down to its claw, in degrees:
      const slope = curve([[0, 50], [0.05, 52.5], [0.1, 50], [0.145, 53], [0.21, 38], [0.245, 40], [0.3, 39], [0.37, 46], [0.425, 50], [0.5, 27], [0.535, 30.5], [0.58, 28.5], [0.7, 29], [0.82, 47], [0.92, 51]], true);
      const TIP: V3 = [0.36, 0.55, 0.42]; // where the claw is, and stays
      const HEAD = [0.88, 0.47]; // the way the bar goes over the floor, from the fists to the claw
      const REACH = 0.724, HOOK = 0.098; // the claw from the fist that has the bar's end: along the bar, and up off its line
      // square to the bar and level: where the knuckles of a hand laid on top of it face
      const ACROSS: V3 = [-HEAD[1], 0, HEAD[0]];
      return (p: Pose, t: number, u: number) => {
        const big = tall(p);
        const bear = (50 - slope(u)) / 23;
        const hold = pulse(u, 0.5, 0.56, 0.68, 0.74);
        // (for a small body the bar lies flatter: its end is no higher than can be borne down on)
        const A = (slope(u) + 0.5 * hold * sin(t * TAU * 7) - 10 * Math.max(0, -big)) * DEG;
        const c = cos(A), s = sin(A);
        const D: V3 = [HEAD[0] * c, -s, HEAD[1] * c];
        const N: V3 = [HEAD[0] * s, c, HEAD[1] * s];
        const end: V3 = [TIP[0] - REACH * D[0] - HOOK * N[0], TIP[1] - REACH * D[1] - HOOK * N[1], TIP[2] - REACH * D[2] - HOOK * N[2]];
        const k = 0.27;
        const mid: V3 = [end[0] + k * D[0], end[1] + k * D[1], end[2] + k * D[2]];
        // the trunk square to the bar and over it: the weight goes down onto the hands, and the seat back from them
        p.hips(-0.01, -0.045 - 0.085 * bear - 0.03 * Math.max(0, big), -0.02 - 0.05 * bear - 0.02 * big, 7 + 9 * bear + 3 * big, -9, 0);
        weigh(p, 0.25 + 0.3 * bear);
        p.spine(9 + 15 * bear + 7 * big, -9, -2 * bear);
        p.head(14 + 5 * bear - 6 * hold, 30 - 8 * hold, 0);
        // both hands on top of it, thumbs to each other, the elbows out
        p.arm('R', { ...REST, shrug: 4 + 7 * bear });
        p.reach('R', { at: at('R', end, p.size), space: 'world', point: 'grip', elbow: [1, -0.3, -0.5], roll: -60 });
        p.grip('R', { up: D, fwd: ACROSS });
        p.arm('L', { ...REST, shrug: 4 + 7 * bear });
        p.reach('L', { at: at('L', mid, p.size), space: 'world', point: 'grip', elbow: [1, -0.3, -0.3], roll: -60 });
        p.grip('L', { up: [-D[0], -D[1], -D[2]], fwd: ACROSS });
        p.fingers('both', 1);
        p.foot('L', { x: 0.13, z: 0.13, yaw: 22 });
        p.foot('R', { x: -0.12, z: -0.09, yaw: 14, pitch: 12 * clamp(bear, 0, 1) });
      };
    })(),
  },

  Pour: { label: 'Pour', group: 'Act', duration: 4.6, loop: false, fn: pour(false) },
  PourJug: { label: 'Pour from a jug', group: 'Act', duration: 4.6, loop: false, fn: pour(true) },
  Spyglass: {
    label: 'Look through a spyglass',
    group: 'Act',
    duration: 5.8,
    loop: false,
    fn: (() => {
      // a hand telescope in the right fist, carried at the side with its eyepiece forward. The eyes have found something far
      // off to the right; the hips turn to it, the chest and the head after them, and the glass comes up last, to the eye.
      // A long look, leant into; then the whole trunk goes slowly round to the left with the glass at the eye, along the
      // far line, and stops on a second thing, nearer in to it still. The head comes off the glass before the arm takes it down.
      const up = curve([[0, 0], [0.32, 0], [1.0, 1], [4.5, 1], [5.35, 0], [5.8, 0]]);
      const aim = curve([[0, 0], [0.1, 0], [0.7, -11], [2.3, -11], [3.6, 15], [4.5, 15], [5.4, 0], [5.8, 0]]);
      const chest = late(aim, 0.07), head = late(aim, 0.13);
      const lean = curve([[0, 0], [0.4, 0], [1.15, 1], [2.4, 1], [3.5, 0.85], [3.95, 1.5], [4.4, 1.5], [5.1, 0], [5.8, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        // the fist before the eye: the eyepiece stops a finger short of it, or at the lens of what is worn before it
        const OUT = TELESCOPE.eye + Math.max(0.012, p.beforeEye() + 0.002);
        const v = clamp(up(t), 0, 1), l = lean(t);
        p.headLevel = v;
        const off = pulse(t, 4.42, 4.6, 5.0, 5.4); // the head comes away from the glass and looks on with the bare eye
        const arrive = settle(t - 1.0, 2.6, 6);
        // leant into the look, the seat going back as the chest goes forward and the neck out after it; the weight onto
        // the foot of the side that is looked to. (The lean is the back's, so that laid over a gait, whose hips are
        // its own, the glass still looks level.)
        p.hips(0, -0.03 - 0.008 * l, -0.03 * l, 1.5 * l, 0.26 * aim(t), 0);
        weigh(p, 0.022 * aim(t - 0.04));
        p.spine(11.5 * l, 0.36 * chest(t), -0.03 * chest(t));
        p.head(-11.5 * l - 2 * v + 5 * off, 0.38 * head(t), -3 * v);
        // the other hand to the hip as the glass goes up, and down again after it
        const hip = clamp(up(t - 0.14), 0, 1);
        p.arm('L', { ...REST, wrist: [30 * hip, 0, 0] });
        p.reach('L', { at: [0.2, 0.0, 0.02], space: 'hips', elbow: [1, -0.2, -0.7], mix: hip });
        p.arm('R', { ...REST, shrug: 7 * v + 3 * arrive });
        p.reach('R', { at: [0, 0, OUT / p.size], space: 'eye', point: 'grip', elbow: [1, -0.25 + 0.12 * arrive, 0.25], roll: 20, mix: v });
        p.grip('R', { up: 'eye', mix: smoothstep(0.2, 0.8, v) });
        p.fingers('R', 0.66).hand('R', 1, 0, 0.35).fingers('L', lerp(0.45, 0.6, hip));
      };
    })(),
  },
  ReadGauge: {
    label: 'Hold up a gauge and read it',
    group: 'Act',
    duration: 5.8,
    loop: false,
    fn: (() => {
      // a hand gauge in the right fist: held up over the head into whatever it measures and watched there, turned a
      // little to either side to find it; brought down before the face and peered at, shaken once (is it stuck?),
      // read again, nodded at, and let down. Its dial is turned to the eye the whole time (`fwd: 'eye'`)
      const up = curve([[0, 0], [0.28, 0], [1.1, 1], [4.75, 1], [5.55, 0], [5.8, 0]]);
      const down = curve([[0, 0], [2.35, 0], [3.05, 1], [5.8, 1]]);
      const turn = curve([[0, 0], [0.9, 0], [1.5, 7], [2.1, -5], [2.6, 0], [5.8, 0]]);
      const chest = late(turn, 0.06), head = late(turn, 0.12);
      const UP: V3 = [0.15, 0.55, 0.41], READ: V3 = [0.05, 0.24, 0.39];
      return (p: Pose, t: number) => {
        stand(p);
        const v = clamp(up(t), 0, 1), d = clamp(down(t), 0, 1), high = v * (1 - d);
        // the shake: three quick flicks of the wrist, and the hand comes to rest after them
        const wag = sin((t - 3.42) * TAU * 5.5) * pulse(t, 3.42, 3.48, 3.82, 3.96);
        const arrive = settle(t - 1.1, 2.4, 5) + 0.7 * settle(t - 3.05, 2.6, 6);
        const nod = pulse(t, 4.3, 4.45, 4.5, 4.7);
        // the arm goes up and the seat goes back under it; the weight comes onto the foot on the other side
        p.hips(0, -0.03 - 0.006 * high, -0.022 * high - 0.008 * v * d, 0, 0.2 * turn(t), 0);
        weigh(p, 0.3 * high);
        p.spine(-6 * high + 5 * v * d, 0.4 * chest(t), -2.5 * high);
        p.head(-17 * high + 3 * v * d + 6 * nod - 3 * Math.abs(wag), 0.4 * head(t), -4 * high + 5 * pulse(t, 3.1, 3.3, 3.9, 4.1));
        p.headLevel = v;
        const at = mix3(UP, READ, d);
        p.arm('L', { ...REST, swing: -5 - 7 * high, raise: -68 + 3 * high });
        p.arm('R', { ...REST, shrug: 9 * high + 3 * arrive });
        p.reach('R', { at: [at[0] + 0.016 * wag, at[1] + 0.012 * arrive, at[2] - 0.006 * Math.abs(wag)], point: 'grip', elbow: [1, -0.5 - 0.3 * d, -0.1], roll: lerp(15, 40, d), mix: v });
        p.grip('R', { fwd: 'eye', face: GAUGE.face, up: [0.3 * wag, 1, 0], lead: 'fwd', mix: smoothstep(0.15, 0.75, v) });
        p.fingers('R', 0.8).fingers('L', 0.42);
      };
    })(),
  },
  Examine: {
    label: 'Hold a thing up and look closely at it',
    group: 'Act',
    duration: 5.2,
    loop: false,
    fn: (() => {
      // a glass, a vial or a flask in the right fist: brought up before the face and the head goes in to it; it is taken
      // slowly to one side and back as the eyes follow, tilted once (what is that?), nodded at, and let down. Its face
      // is turned to the eye the whole time (`fwd: 'eye'`)
      const up = curve([[0, 0], [0.2, 0], [0.95, 1], [4.2, 1], [4.95, 0], [5.2, 0]]);
      const pan = curve([[0, 0], [1.2, 0], [2.0, 1], [2.9, -0.7], [3.5, 0], [5.2, 0]]);
      const chest = late(pan, 0.08), head = late(pan, 0.05);
      return (p: Pose, t: number) => {
        stand(p);
        const v = clamp(up(t), 0, 1), s = pan(t);
        const arrive = settle(t - 0.95, 2.4, 5);
        const tilt = pulse(t, 3.45, 3.65, 3.85, 4.05), nod = pulse(t, 3.95, 4.1, 4.15, 4.35);
        // the body goes in to the thing: the seat back a little under a chest that leans to it
        p.hips(0, -0.03 - 0.004 * v, -0.012 * v, 0, 1.2 * s * v, 0);
        weigh(p, 0.25 * v);
        p.spine(8 * v, 2.5 * chest(t) * v, 0);
        p.head(3 * v + 6 * nod, 4 * head(t) * v, 7 * tilt);
        p.arm('L', mixArm(REST, { raise: -62, swing: -12, elbow: 34, twist: -8 }, v));
        p.arm('R', { ...REST, shrug: 5 * v + 3 * arrive });
        p.reach('R', { at: [0.04 + 0.06 * s, 0.33 + 0.01 * arrive, 0.33], point: 'grip', elbow: [1, -0.8, -0.1], roll: 40, mix: v });
        p.grip('R', { fwd: 'eye', face: MAGNIFIER.face, up: [0.25 * tilt - 0.1 * s, 1, 0], lead: 'fwd', mix: smoothstep(0.15, 0.75, v) });
        p.fingers('R', 0.8).fingers('L', lerp(0.42, 0.5, v));
      };
    })(),
  },

  Inject: {
    label: 'Give oneself an injection',
    group: 'Act',
    duration: 4.4,
    loop: false,
    fn: (() => {
      // the left arm comes forward and in, its shoulder turned to the hand; the syringe in the right fist goes over to
      // it point first, waits a breath, goes in at the upper arm, is pressed home, comes out, and both arms go down
      const ready = curve([[0, 0], [0.8, 1], [3.4, 1], [4.2, 0], [4.4, 0]]);
      const into = curve([[0, 0], [1.15, 0], [1.45, 1], [2.75, 1], [3.0, 0], [4.4, 0]]);
      // (which way the needle points, and where its point goes in: the outside of the left upper arm, a hand under the shoulder)
      const DIR: V3 = unit([-0.8, -0.2, -0.55]), IN: V3 = [-0.25, 0.17, 0.06];
      return (p: Pose, t: number) => {
        stand(p);
        const r = clamp(ready(t), 0, 1), k = clamp(into(t), 0, 1), press = pulse(t, 1.6, 2.3, 2.4, 2.7), wince = pulse(t, 1.35, 1.5, 1.7, 2.2);
        weigh(p, -0.25 * r);
        p.hips(0, -0.03, 0, 0, -3 * r, 0);
        p.spine(4 * r + 1.5 * wince, 7 * r, -2 * r);
        p.head(14 * r - 4 * wince, 24 * r, 5 * r);
        p.arm('L', mixArm(REST, { raise: -62, swing: 8, elbow: 44, twist: 14 }, r));
        p.fingers('L', lerp(0.42, 0.85 + 0.1 * wince, r));
        // the fist is the needle's length back from where its point is, and a hand's width further while it waits
        const back = SYRINGE.tip + 0.055 * (1 - k) - 0.004 * press;
        p.arm('R', { ...REST, shrug: 4 * r });
        p.reach('R', { at: [IN[0] - DIR[0] * back, IN[1] - DIR[1] * back, IN[2] - DIR[2] * back], point: 'grip', elbow: [1, -0.6, 0.2], roll: 20, mix: r });
        // (a reach has its x out to the hand's own side, a grip to the body's left)
        p.grip('R', { up: [-DIR[0], DIR[1], DIR[2]], mix: smoothstep(0.2, 0.8, r) });
        p.fingers('R', 0.9);
      };
    })(),
  },

  Binoculars: {
    label: 'Look through binoculars',
    group: 'Act',
    duration: 5.6,
    loop: false,
    fn: (() => {
      // field glasses in the right fist; the left comes to its barrel as they go up to the eyes, the elbows out. A long look,
      // leant into, then the whole trunk goes slowly round along the far line and stops; they come down and the arms let go
      const up = curve([[0, 0], [0.25, 0], [0.95, 1], [4.4, 1], [5.2, 0], [5.6, 0]]);
      const aim = curve([[0, 0], [1.6, 0], [3.2, 16], [4.4, 16], [5.3, 0], [5.6, 0]]);
      const chest = late(aim, 0.07), head = late(aim, 0.13);
      const lean = curve([[0, 0], [0.4, 0], [1.1, 1], [4.3, 1], [5.1, 0], [5.6, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        // the fists before the eyes: the eyepieces stop a finger short of them, or at the lenses of what is worn before them
        const OUT = BINOCULARS.eye + Math.max(0.012, p.beforeEye() + 0.002);
        const v = clamp(up(t), 0, 1), l = lean(t), arrive = settle(t - 0.95, 2.6, 6);
        p.headLevel = v;
        p.hips(0, -0.03 - 0.006 * l, -0.025 * l, 1.5 * l, 0.26 * aim(t), 0);
        weigh(p, 0.02 * aim(t - 0.04));
        p.spine(8 * l, 0.36 * chest(t), 0);
        p.head(-8 * l - 2 * v, 0.38 * head(t), 0);
        // (each fist is round a barrel, and a barrel is further out than the eyepiece that is stepped in from it)
        for (const side of ['R', 'L'] as const) {
          p.arm(side, { ...REST, shrug: 6 * v + 3 * arrive });
          p.reach(side, { at: [BINOCULARS.inset / p.size, 0, OUT / p.size], space: 'eye', point: 'grip', elbow: [1, -0.3 + 0.1 * arrive, 0.2], roll: 20, mix: v });
          p.fingers(side, 0.62).hand(side, 1, 0, 0.35);
        }
        // (their +Z is up when they are level: that is what puts the other barrel, at their +X, before the left eye,
        // and the knuckles of the fist over the barrel it is round)
        p.grip('R', { up: 'eye', face: BINOCULARS.face, fwd: [0, 1, 0], mix: smoothstep(0.2, 0.8, v) });
      };
    })(),
  },

  ReadCompass: {
    label: 'Read a compass',
    group: 'Act',
    duration: 5,
    loop: false,
    fn: (() => {
      // the compass comes up on the open palm before the belly and the head goes down to it; the whole body turns a little
      // one way and back the other until the needle sits, then the head comes up along the heading and the hand goes down
      const up = curve([[0, 0], [0.7, 1], [4.0, 1], [4.7, 0], [5, 0]]);
      const turn = curve([[0, 0], [1.0, 0], [1.9, -9], [2.9, 7], [3.5, 4], [4.4, 4], [5, 0]]);
      const chest = late(turn, 0.07);
      return (p: Pose, t: number) => {
        stand(p);
        const v = clamp(up(t), 0, 1), look = pulse(t, 0.3, 0.8, 3.4, 3.8), ahead = pulse(t, 3.6, 4.0, 4.4, 4.8);
        p.hips(0, -0.025, 0, 0, 0.3 * turn(t), 0);
        weigh(p, 0.02 * turn(t));
        p.spine(5 * look, 0.4 * chest(t), 0);
        p.head(24 * look - 4 * ahead, 0.3 * chest(t) + 6 * ahead, 0);
        p.arm('R', { ...REST, wrist: [-8 * v, 0, 0] });
        p.reach('R', { at: [0.07, -0.1, 0.3], elbow: [0.3, -1, 0], roll: 80, mix: v });
        p.fingers('R', lerp(0.45, 0.14, v));
        p.arm('L', mixArm(REST, { raise: -64, swing: -8, elbow: 30, twist: -6 }, v));
      };
    })(),
  },

  Swig: {
    label: 'Swig from a bottle',
    group: 'Act',
    duration: 4.1,
    loop: false,
    fn: (() => {
      // a bottle by its neck in the right fist, hanging at the side with the wrist cocked so that it does not spill. It comes
      // up the front of the body with a glance down at it; its mouth goes to the lips with the belly still low, then the head
      // goes back and the foot of the bottle up after it, the elbow rising high, for two swallows. It comes down before the
      // chest, a breath is let out, what is left is looked at, and it goes back to the side. The mouth of the bottle is at
      // this body's own lips (`space: 'mouth'`), and the fist is laid along the bottle wherever that points (`along`)
      const held = curve([[0, 0], [0.16, 0], [0.7, 1], [3.3, 1], [3.92, 0], [4.1, 0]]);
      const lips = curve([[0, 0], [0.42, 0], [0.9, 1], [2.3, 1], [2.8, 0], [4.1, 0]]);
      const tip = curve([[0, 0], [0.9, 0], [1.3, 0.82], [1.62, 0.9], [1.95, 1], [2.05, 1], [2.45, 0], [4.1, 0]]);
      const OUT = BOTTLE.mouth + 0.004; // the fist from the lips, along the bottle
      // which way the fist is from the lips, in the head's own frame: the bottle low as it comes to them, and tipped
      // (out to the hand's side as it tips: a forearm that comes in from the side has the neck across it, and the wrist is left alone)
      const LOW: V3 = [0.2, -0.35, 0.93], HIGH: V3 = [0.4, 0.36, 0.93];
      return (p: Pose, t: number) => {
        stand(p);
        const h = clamp(held(t), 0, 1), m = clamp(lips(t), 0, 1), k = clamp(tip(t), 0, 1);
        // a swallow lifts the chest and lets it go: two of them
        const gulp = pulse(t, 1.36, 1.46, 1.5, 1.62) + pulse(t, 1.72, 1.82, 1.86, 1.98);
        const seen = pulse(t, 0.05, 0.28, 0.5, 0.8), out = pulse(t, 2.6, 2.85, 2.95, 3.25), left = pulse(t, 2.95, 3.2, 3.45, 3.7);
        // the weight settles onto one foot; the seat goes forward a little under a back that leans away from the bottle
        weigh(p, -0.4 * h);
        p.hips(0, -0.03 - 0.004 * out, 0.012 * k, 0, 0, 0);
        p.spine(-7 * k - 1.2 * gulp + 4 * out, 0, 0);
        p.head(-21 * k + 10 * seen + 5 * out + 13 * left, -6 * seen - 9 * left, 0);
        p.arm('L', mixArm(REST, { raise: -64, swing: -10, elbow: 38, twist: -8 }, h));
        p.arm('R', { ...REST, shrug: 3 * h + 6 * k, wrist: [-22 * m * (1 - k), 28 * (1 - h) + 14 * m * k, 0] });
        // before the chest, upright in the fist; and from there to the lips
        // (where its mouth points while it is not at the lips: up, so that nothing runs out)
        const UP = mix3([0.2, 0.72, 0.66], [0.3, 0.85, 0.42], h);
        p.reach('R', { at: [0.17, -0.2 + 0.03 * left, 0.3], point: 'grip', along: [-UP[0], UP[1], UP[2]], elbow: [0.7, -1, 0], roll: 10, mix: h });
        const d = mix3(LOW, HIGH, k), l = hyp(d[0], d[1], d[2]) * p.size;
        p.reachOver('R', { at: [(d[0] * OUT) / l, (d[1] * OUT) / l, (d[2] * OUT) / l], space: 'mouth', point: 'grip', along: [-d[0], -d[1], -d[2]], elbow: [1, -0.75 + 0.45 * k, 0.2 + 0.1 * k], roll: 0, mix: m });
        // the bottle lies as the fist has it on the way up and down; at the lips it is turned the little the wrist has not,
        // and at the side its mouth is kept up a little more than a hanging fist has it
        p.grip('R', { up: 'mouth', free: UP, freed: 1 - smoothstep(0.4, 0.6, m), mix: 1 - smoothstep(0.02, 0.25, m) * (1 - smoothstep(0.75, 0.98, m)) });
        p.fingers('R', 0.9).fingers('L', lerp(0.45, 0.55, h));
      };
    })(),
  },
  PourOut: {
    label: 'Pour out',
    group: 'Act',
    duration: 4.4,
    loop: false,
    fn: (() => {
      // `Pour` with the cup somewhere else: on a table, or in the hand of somebody who holds it out. The kettle is
      // brought out over it, the trunk going after it and the free arm back for the weight; tipped, the stream drawn
      // out a little as the cup fills and cut off with a flick; and the kettle comes back to the side
      const over = curve([[0, 0], [0.2, 0], [1.15, 1], [3.15, 1], [4.2, 0], [4.4, 0]]);
      const tilt = curve([[0, 0], [1.1, 0], [1.25, 6], [1.5, 31], [2.2, 35], [2.8, 39], [3.0, 12], [3.12, -4], [3.3, 0], [4.4, 0]]);
      const PSI = 25 * DEG; // the spout points across to the cup, this far left of straight ahead
      const AHEAD = 0.165, UNDER = 0.11; // the tip of the spout from the fist: out along the handle, and down under it
      return (p: Pose, t: number) => {
        stand(p);
        const w = clamp(over(t), 0, 1), th = tilt(t) * DEG, c = cupAt(p.work), low = bent(p, CUP.held - c.foot);
        const run = smoothstep(1.1, 1.5, t) * (1 - smoothstep(2.9, 3.2, t));
        const drawn = 0.035 * pulse(t, 1.6, 2.3, 2.6, 2.95);
        const psi = PSI * smoothstep(0, 0.7, w);
        const H: V3 = [sin(psi), 0, cos(psi)];
        const Y: V3 = [H[0] * cos(th), -sin(th), H[2] * cos(th)];
        const Z: V3 = [-H[0] * sin(th), -cos(th), -H[2] * sin(th)];
        // the tip of the spout comes to just short of the middle of the cup's mouth and a hand's breadth over it
        const back = 0.02 + 0.05 * (1 - run);
        const tip: V3 = [CUP.x - back * H[0], c.mouth + 0.045 + 0.04 * (1 - run) + drawn, CUP.z - back * H[2]];
        const G: V3 = [tip[0] - AHEAD * Y[0] - UNDER * Z[0], tip[1] - AHEAD * Y[1] - UNDER * Z[1], tip[2] - AHEAD * Y[2] - UNDER * Z[2]];
        // a weight held out before the body in one hand: the seat goes back, the weight onto the other foot, and a
        // tall body or a low table bends the back and the knees to it
        p.hips(0, -0.03 - 0.01 * w - 0.03 * w * Math.max(0, low), -0.03 * w - 0.02 * w * Math.max(0, low), (3 + 4 * Math.max(0, low)) * w, -4 * w, 0);
        weigh(p, 0.4 * w);
        p.spine((7 + 7 * Math.max(0, low)) * w + 3 * run, -5 * w, 0);
        p.head(9 * w + 5 * run - 5 * pulse(t, 3.3, 3.6, 3.9, 4.2), -4 * w, 0);
        p.arm('L', mixArm(REST, { ...REST, raise: -70, swing: -18, elbow: 34 }, w));
        p.arm('R', { ...REST, shrug: 9 * w });
        p.reach('R', { at: at('R', G, p.size), space: 'world', point: 'grip', elbow: mix3([0.7, -1, -0.2], [0.9, -0.5, -0.3], smoothstep(0.2, 0.8, w)), mix: w });
        // (the elbow out to the side and under the shoulder: the wrist bends over the handle and the kettle hangs under the fist)
        p.grip('R', { fwd: Z, up: Y, lead: 'fwd' });
        p.fingers('L', 0.5).fingers('R', 1);
      };
    })(),
  },
  OfferCup: {
    label: 'Hold a cup out',
    group: 'Act',
    duration: 4.4,
    loop: false,
    fn: (() => {
      // a cup held out to be filled: out and level, steady while the water comes and giving a little under it, a
      // look into it and a nod over it as it is drawn back
      const out = curve([[0, 0], [0.75, 1], [3.3, 1], [4.4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = clamp(out(t), 0, 1), run = smoothstep(1.3, 1.7, t) * (1 - smoothstep(3.1, 3.4, t)), nod = pulse(t, 3.45, 3.7, 3.85, 4.15);
        // the cup is held where the spout comes, at one height for anybody: whoever would have to straighten the arm down
        // to it stoops by as much as it is under where a bent arm has a hand, knees and back (a tall body, or a cup held
        // low for a small pourer)
        const C = cupOffered(p.work), low = Math.max(0, 0.96 - C[1] / p.size);
        p.hips(0, -0.03 - (0.006 + 0.6 * low) * v, -(0.012 + 0.25 * low) * v, (2 + 40 * low) * v, 3 * v, 0);
        weigh(p, -0.3 * v);
        p.spine((4 + 75 * low) * v + 2 * run, 4 * v, 0);
        p.head(15 * v + 5 * run - 12 * pulse(t, 3.2, 3.45, 3.6, 3.9) + 9 * nod, 2 * v, 0);
        p.arm('L', mixArm(REST, { ...REST, raise: -72, swing: -8, elbow: 22 }, v));
        p.arm('R', REST);
        p.reach('R', { at: at('R', [C[0], C[1] - 0.008 * run, C[2]], p.size), space: 'world', point: 'grip', elbow: [0.8, -1, -0.1], mix: v });
        p.grip('R', { up: [0, 1, 0], fwd: [0, 0, 1] });
        p.fingers('R', lerp(0.45, 0.7, smoothstep(0, 0.2, t)));
      };
    })(),
  },
  Prune: {
    label: 'Prune',
    group: 'Work',
    duration: 3.6,
    loop: true,
    fn: (() => {
      // two shoots that a hedge, a bush or a trained tree sends out toward the pruner: each is taken by its tip in the left
      // hand and cut behind that by the shears in the right, which come up onto it from below and the side; the cutting is
      // dropped to the left. Nothing of the plant is nearer than its cuts, so no arm goes through it
      const CUTS: V3[] = [[0.06, 1.04, 0.43], [-0.03, 1.18, 0.43]];
      const SHOOT = unit([0, -0.25, 0.97]); // the way a shoot lies, from its tip back into the plant: the blades lie across it
      // and point across to the other hand, square to it
      const square = (v: V3): V3 => {
        const d = v[0] * SHOOT[0] + v[1] * SHOOT[1] + v[2] * SHOOT[2];
        return unit([v[0] - d * SHOOT[0], v[1] - d * SHOOT[1], v[2] - d * SHOOT[2]]);
      };
      const DROP: V3 = [0.36, 0.9, 0.16];
      const CUT = 0.08; // from the fist to where the blades cross
      // (keyed in seconds, round the loop)
      const round = (keys: [number, number][]) => curve(keys.map(([at, v]) => [at / 3.6, v] as [number, number]), true);
      const second = round([[0, 0.12], [0.3, 0], [1.05, 0], [1.7, 1], [2.7, 1]]); // the shears at the second shoot
      const off = round([[0, 1], [0.42, 1], [0.7, 0], [0.92, 0], [1.12, 1], [2.05, 1], [2.34, 0], [2.58, 0], [2.78, 1]]); // back from a shoot, the jaws clear of it
      const a = round([[0, 0.7], [0.36, 1], [0.95, 1], [1.45, 0], [3.2, 0]]); // the left hand on the first shoot
      const b = round([[0, 0], [1.62, 0], [2.06, 1], [2.6, 1], [3.1, 0]]); // and on the second
      const hold = (c: V3): V3 => [c[0] - 0.075 * SHOOT[0], c[1] - 0.075 * SHOOT[1], c[2] - 0.075 * SHOOT[2]];
      const TIP: V3 = [-SHOOT[0], -SHOOT[1], -SHOOT[2]];
      const H1 = hold(CUTS[0]), H2 = hold(CUTS[1]);
      return (p: Pose, t: number, u: number) => {
        const big = Math.max(0, tall(p)), small = clamp((0.963 - p.size) / 0.3, 0, 1);
        const s = clamp(second(u), 0, 1), k = clamp(off(u), 0, 1), la = clamp(a(u), 0, 1), lb = clamp(b(u), 0, 1), ld = Math.max(0, 1 - la - lb);
        const snip = dip(t, 0.85, 0.05) + dip(t, 2.5, 0.05);
        const open = pulse(t, 1.4, 1.5, 1.68, 1.9) + pulse(t, 3.05, 3.15, 3.33, 3.55);
        const glance = pulse(t, 1.25, 1.45, 1.6, 1.85);
        const C = mix3(CUTS[0], CUTS[1], s);
        // the fist: the crossing of the blades on the cut, or back along them and a little to the body; they close with a turn about the shoot
        const J = square([0.72, 0.7 - 0.2 * snip, 0]);
        const back = CUT + 0.07 * k;
        const G: V3 = [C[0] - back * J[0], C[1] - back * J[1], C[2] - back * J[2] - 0.04 * k];
        // the other hand on the shoot's end, from above; with the cutting, off it, over and down to the side
        const L: V3 = [la * H1[0] + lb * H2[0] + ld * DROP[0], la * H1[1] + lb * H2[1] + ld * DROP[1] + 0.06 * sin(Math.PI * ld), la * H1[2] + lb * H2[2] + ld * DROP[2]];
        // the weight goes to the side that is cut at; a tall body bends to it, a small one stands up to the higher shoot
        // and keeps its face back from the ends of them; the head is down as far as the hands are below the eyes
        const lean = 5 + 6 * big - 3 * s - 3 * small;
        const down = (Math.atan2(1.66 * p.size - C[1], 0.3) * 180) / Math.PI;
        p.hips(0.012 - 0.03 * s, -0.03 - 0.035 * big + 0.03 * small * s, 0.01 - 0.02 * big + 0.03 * small * (1 + s), 3 + 4 * big - 2 * small, 4 - 9 * s + 5 * ld, 0);
        weigh(p, 0.3 - 0.6 * s);
        p.spine(lean, 5 - 11 * s + 7 * ld, 0);
        p.head(0.62 * down - lean - 6 - 14 * glance, 5 - 11 * s + 22 * glance, 0);
        p.arm('R', { ...REST, shrug: 3 + 6 * s });
        p.reach('R', { at: at('R', G, p.size), space: 'world', point: 'grip', elbow: [0.6, -1, -0.3] });
        p.grip('R', { fwd: SHOOT, up: J, lead: 'fwd' });
        p.arm('L', { ...REST, shrug: 3 + 4 * (la + lb) });
        p.reach('L', { at: at('L', L, p.size), space: 'world', point: 'grip', elbow: [0.5, -1, -0.2] });
        p.grip('L', { up: TIP, fwd: [-0.75, -0.66, 0], mix: 1 - ld });
        p.fingers('R', 1).fingers('L', lerp(0.9, 0.15, clamp(open, 0, 1)));
        p.foot('L', { x: 0.1, z: 0.08, yaw: 10, pitch: 14 * small * s });
        p.foot('R', { x: -0.1, z: -0.04, yaw: 16, pitch: 14 * small * s });
      };
    })(),
  },
  StrikeLight: {
    label: 'Strike a light',
    group: 'Work',
    duration: 3.2,
    loop: true,
    fn: (() => {
      // down on one knee over the tinder: the flint held still in the left hand a hand above it, the steel in the right
      // struck down its edge three times, each stroke from the shoulder and stopped short; then the head goes down to
      // the tinder and a long breath is blown into it
      const stroke = (u: number, at: number) => pulse(u, at - 0.07, at - 0.012, at, at + 0.05) - 0.55 * pulse(u, at - 0.16, at - 0.09, at - 0.07, at - 0.02);
      const blow = curve([[0, 0], [0.66, 0], [0.76, 1], [0.92, 1], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const k = stroke(u, 0.14) + stroke(u, 0.34) + stroke(u, 0.54), b = clamp(blow(u), 0, 1), br = sin(u * TAU * 2);
        p.hips(-0.01, -0.515 - 0.003 * br - 0.02 * b, 0.02 * b, 8 + 10 * b, -6, 0);
        p.spine(18 + 12 * b + 1.5 * k, -4 + 2 * k, 0);
        p.head(14 + 10 * b, -6 * (1 - b), 0);
        p.arm('L', { ...REST, shrug: 3 });
        p.arm('R', { ...REST, shrug: 4 + 3 * Math.max(0, -k) });
        p.reach('L', { at: [-0.07, -0.25, 0.4], space: 'hips', elbow: [0.8, -0.3, -0.4], roll: 30 });
        p.reach('R', { at: [0.2 - 0.01 * k, -0.15 - 0.075 * k, 0.41 + 0.035 * k], space: 'hips', point: 'grip', elbow: [0.9, -0.2, -0.5] });
        p.grip('R', { up: [0.9, 0.1, 0.4], fwd: [0.1, -0.8 - 0.2 * k, 0.6], mix: 0.7 });
        p.fingers('L', 0.75).fingers('R', 1);
        p.foot('L', { x: 0.02, z: 0.47, yaw: 6 });
        p.foot('R', { x: -0.02, z: -0.65, pitch: 75, yaw: 4 });
      };
    })(),
  },

  Spray: {
    label: 'Spray an extinguisher',
    group: 'Work',
    duration: 3,
    loop: true,
    fn: (p: Pose, _t: number, u: number) => {
      // an extinguisher at a fire low and two metres ahead: the bottle hung from the right fist before the hip, the left
      // hand on the horn ahead of it and under it, the knees bent and the chest over the work. The hips turn first and
      // the horn sweeps the foot of the fire from side to side after them; the head keeps back from the heat
      const hip = sin(u * TAU), aim = 20 * DEG * sin(u * TAU - 0.55), b = sin(2 * u * TAU + 0.4);
      stand(p);
      p.hips(0, -0.075 - 0.004 * b, -0.02, 5, 7 * hip, 0);
      weigh(p, 0.2 * hip);
      p.spine(9, 5 * sin(u * TAU - 0.3), 0);
      p.head(-2, 6 * sin(u * TAU - 0.7), 0);
      // (in metres to the figure's left: the fist, and the horn's grip from it along the aim, to its left and under it)
      const d: V3 = [sin(aim), 0, cos(aim)], R: V3 = [-0.15 + 0.04 * sin(aim) / 0.34, 0.0 + 0.006 * b, 0.3];
      const [hx, hy, hz] = EXTINGUISHER.horn, down = EXTINGUISHER.drop - hy;
      const L: V3 = [R[0] + d[0] * hz + d[2] * hx, R[1] - down, R[2] + d[2] * hz - d[0] * hx];
      p.arm('R', { ...REST, shrug: 4 });
      p.arm('L', REST);
      p.reach('R', { at: [-R[0], R[1], R[2]], space: 'body', point: 'grip', elbow: [0.7, -0.4, -0.6] });
      p.grip('R', { fwd: [0, -1, 0], up: d, lead: 'fwd' });
      p.reach('L', { at: L, space: 'body', point: 'grip', elbow: [0.6, -0.5, -0.4] });
      p.grip('L', { up: d, fwd: [0.5, -0.85, 0], mix: 0.6 }); // (the palm in over the horn, as far as the wrist turns)
      p.fingers('R', 1);
      p.fingers('L', 1);
    },
  },
  CarryHung: {
    label: 'Carry at the side',
    group: 'Act',
    duration: 4,
    loop: true,
    body: 0, // (it is taken up and set down as it stands at the start of the loop: nothing may be laid under it there)
    fn: (() => {
      const look = looks(4, [0.9, -12, -3], [2.2, 9, 1], [3.0, 0, 0]), weight = shifts(4, [0.7, 0.42], [2.3, 0.22]);
      return (p: Pose, _t: number, u: number) => {
      // a pail, a basket or a lantern hung from the right fist: the arm long and far enough out for what hangs to clear the
      // knee (a pail's half-width is the same beside a child's leg, so the arm is out by an angle that knows the body's size),
      // the shoulder drawn down by it, the trunk a little off it and the other arm out for the balance. Over a gait, as a
      // gesture, it is the arm alone; the fist keeps the thing hanging straight down
      const a = 0.5 + 0.5 * breath(u, 1), b = sin(2 * u * TAU + 0.6);
      // (the fist 15 cm clear of the thigh: the thigh's side is about 0.2 of the body's size out, the shoulder 0.185, the arm 0.62 long)
      const out = Math.asin(clamp((0.15 + 0.0175 * p.size) / (0.62 * p.size), 0.1, 0.5)) / DEG;
      stand(p);
      p.hips(0.008, -0.034 - 0.003 * a, 0, 0, -2, 0);
      shiftWith(p, weight(u), 0.008);
      p.spine(1 + 0.5 * a, 2, -4 - 0.5 * a);
      p.head(-1, -2, 3);
      p.arm('L', { ...REST, raise: -65 + 1.5 * a, elbow: 26, swing: -2 });
      p.arm('R', { raise: -80 + out, swing: 2 + 1.2 * b, elbow: 9, twist: -6, shrug: -9 });
      p.grip('R', { fwd: [0, -1, 0], up: [0, 0, 1], lead: 'fwd' });
      p.fingers('R', 1);
        lookWith(p, look(u), 0.2, 0);
      };
    })(),
  },
  CarryCrook: {
    label: 'Carry on the arm',
    group: 'Act',
    duration: 4,
    loop: true,
    body: 0, // (it is taken up and set down as it stands at the start of the loop: nothing may be laid under it there)
    fn: (() => {
      const look = looks(4, [0.8, -10, -8], [2.0, 10, 0], [3.0, 0, 0]), weight = shifts(4, [0.7, 0.4], [2.3, 0.2]);
      return (p: Pose, _t: number, u: number) => {
      // a basket by its hoop in the crook of the right elbow: the elbow out from the side and a little forward, far enough
      // for the basket to hang clear of the hip (its half-width is the same beside a child, so the reach is not all the
      // body's), the forearm up and in before the ribs with the hand loosely shut, the trunk a little off the weight
      // and the other arm easy. Over a gait, as a gesture, it is the arm alone; the basket hangs plumb from the forearm
      const a = 0.5 + 0.5 * breath(u, 1), b = sin(2 * u * TAU + 0.6), wide = 0.03 * (1 / p.size - 1);
      stand(p);
      p.hips(0.01, -0.03 - 0.003 * a, 0, 0, -2, 0);
      shiftWith(p, weight(u), 0.008);
      p.spine(1 + 0.4 * a, 3, -3 - 0.4 * a);
      p.head(-1, -3, 2);
      p.arm('L', { ...REST, raise: -67 + 1.2 * a, elbow: 28, swing: -3 });
      p.arm('R', { raise: -62, swing: 22, elbow: 100, twist: -20, shrug: -5, wrist: [0, 12, 0] });
      p.reach('R', { at: [0.2 + wide, 0.04 + 0.004 * b, 0.285 + 0.003 * a], space: 'chest', elbow: [1, -0.75, -0.1] });
      p.fingers('R', 0.45);
        lookWith(p, look(u), 0.2, 0);
      };
    })(),
  },
  CarryArms: {
    label: 'Carry in both arms',
    group: 'Act',
    duration: 4,
    loop: true,
    body: 0, // (it is taken up and set down as it stands at the start of the loop: nothing may be laid under it there)
    fn: (() => {
      const look = looks(4, [0.9, 8, 0], [2.6, -6, 2], [3.0, 0, 0]), weight = shifts(4, [0.6, 0.2], [2.2, 0]);
      return (p: Pose, _t: number, u: number) => {
      // a full sack upright against the belly, in no hand: it is borne on the chest (`SACK_BORNE`), its foot before the
      // belt on the left forearm and the right arm round its side, the trunk leant back from it and the head clear of
      // its top. Over a gait, as a gesture, it is both arms, and the sack goes as the chest does
      const a = 0.5 + 0.5 * breath(u, 1), b = sin(2 * u * TAU + 0.6);
      stand(p);
      p.hips(0, -0.036 - 0.004 * a, -0.022, -5, 0, 0);
      p.spine(-6 + 0.6 * a, 0, 0);
      p.head(7, 0, 0);
      p.arm('L', { ...REST, wrist: [8, 0, 0], shrug: 5 + 1.5 * a });
      p.arm('R', { ...REST, wrist: [10, 0, 0], shrug: 4 + 1.5 * a });
      // (the load comes down on the arms and is taken up again)
      p.reach('L', { at: [-0.035, -0.46 + 0.004 * b, 0.3], elbow: [0.7, -0.5, -0.5], roll: 80 });
      p.reach('R', { at: [0.2, -0.26 + 0.004 * b, 0.345], elbow: [0.9, -0.5, -0.2], roll: 20 });
      p.fingers('L', 0.3).fingers('R', 0.38);
        shiftWith(p, weight(u), 0.008);
        lookWith(p, look(u), 0.2, 0);
      };
    })(),
  },
  ShoulderSack: {
    label: 'Sack onto the shoulder',
    group: 'Act',
    duration: 2.6,
    loop: false,
    fn: (() => {
      // down to a sack that stands before the feet, a hand on its neck and a moment gathered over it; then the heave:
      // the legs first and the back after them, the sack swung up round the arm's own side and landing on the
      // shoulder, where the body gives under it and comes up into `CarryShoulder`
      const down = curve([[0, 0], [0.5, 0.92], [0.74, 1], [1.02, 0.46], [1.34, 0.03], [1.58, 0.2], [1.98, 0.03], [2.6, 0]]);
      const bow = curve([[0, 0], [0.5, 0.9], [0.8, 1], [1.14, 0.52], [1.46, 0.05], [1.64, 0.2], [2.08, 0.02], [2.6, 0]]);
      const to = curve([[0, 0], [0.12, 0], [SACK_TIMES.take, 1], [2.6, 1]]);
      const out = curve([[0, 0], [0.78, 0], [1.14, 1], [2.6, 1]]);
      const up = curve([[0, 0], [1.02, 0], [1.48, 1], [2.6, 1]]);
      const round = curve([[0, 180], [0.8, 180], [1.0, 152], [1.22, 80], [1.44, 12], [1.56, 0], [2.6, 0]]);
      const on = curve([[0, 0], [1.3, 0], [1.62, 1], [2.6, 1]]);
      const twist = curve([[0, 0], [0.5, -12], [0.8, -15], [1.2, -3], [1.46, 7], [1.85, 0], [2.6, 0]]);
      return (p: Pose, t: number) => {
        const d = down(t), b = bow(t), c = on(t), grab = smoothstep(SACK_TIMES.take - 0.12, SACK_TIMES.take, t), w = twist(t);
        stand(p);
        p.hips(0.006 * c - 0.02 * d, -0.03 - sackDeep(p) * d, -0.14 * d - 0.018 * c, 24 * b + 7 * c, 0.4 * w, 0);
        weigh(p, 0.1 * c - 0.3 * clamp(d, 0, 1));
        p.spine(38 * b + 2 * c, 0.6 * w, -2.5 * c);
        p.head(-24 * b + 16 * pulse(t, 0, 0.2, 0.5, 0.78) - 5.5 * c, 3 * c, -2 * c);
        p.arm('L', mixArm(mixArm(REST, { raise: -46, swing: -30, elbow: 40, twist: 0 }, clamp(b, 0, 1)), { ...REST, raise: -66, swing: 4.85, elbow: 28 }, c));
        p.reach('R', { at: at('R', SACK_STANDS.at, p.size), space: 'world', point: 'grip', elbow: [0.6, -0.5, -0.6], mix: to(t) });
        p.reachOver('R', { at: [0.4, 0.98, 0.14], space: 'world', point: 'grip', elbow: [0.9, -0.6, 0.1], mix: out(t) });
        p.reachOver('R', { at: [0.112, 0.179, 0.208], space: 'chest', point: 'grip', elbow: [0.25, -1, -0.15], mix: up(t) });
        sackGrip(p, round(t), c, 24 * pulse(t, 0.92, 1.14, 1.24, 1.5));
        p.fingers('R', lerp(lerp(0.45, 0.2, smoothstep(0.1, 0.36, t)), 1, grab));
      };
    })(),
  },
  SetDownSack: {
    label: 'Sack off the shoulder',
    group: 'Act',
    duration: 2.4,
    loop: false,
    fn: (() => {
      // out of `CarryShoulder`: a hitch up to free it, then the sack swung down round the arm's own side as the knees
      // and the back give, stood on the floor before the feet, the hand off its neck and the body up again
      const down = curve([[0, 0], [0.22, -0.06], [0.5, 0.1], [1.02, 0.96], [1.26, 1], [1.5, 0.82], [1.95, 0.06], [2.4, 0]]);
      const bow = curve([[0, 0], [0.26, -0.05], [0.6, 0.16], [1.08, 0.96], [1.3, 1], [1.56, 0.8], [2.02, 0.05], [2.4, 0]]);
      const off = curve([[0, 0], [0.26, 0], [0.7, 1], [2.4, 1]]);
      const low = curve([[0, 0], [0.58, 0], [1.08, 1], [2.4, 1]]);
      const round = curve([[0, 0], [0.3, 0], [0.52, 38], [0.78, 118], [1.0, 172], [1.1, 180], [2.4, 180]]);
      const twist = curve([[0, 0], [0.4, 8], [0.75, -6], [1.1, -14], [1.4, -12], [1.9, 0], [2.4, 0]]);
      return (p: Pose, t: number) => {
        const d = down(t), b = bow(t), c = 1 - smoothstep(0.24, 0.6, t), has = t < SACK_TIMES.leave, gone = smoothstep(SACK_TIMES.leave + 0.05, 1.86, t), w = twist(t);
        stand(p);
        p.hips(0.006 * c - 0.02 * d, -0.03 - sackDeep(p) * d, -0.14 * d - 0.018 * c, 24 * b + 7 * c, 0.4 * w, 0);
        weigh(p, 0.1 * c - 0.3 * clamp(d, 0, 1));
        p.spine(38 * b + 2 * c, 0.6 * w, -2.5 * c);
        p.head(-24 * b + 14 * pulse(t, 0.5, 0.8, 1.3, 1.7) - 5.5 * c, 3 * c, -2 * c);
        p.arm('L', mixArm(mixArm(REST, { raise: -46, swing: -30, elbow: 40, twist: 0 }, clamp(b, 0, 1)), { ...REST, raise: -66, swing: 4.85, elbow: 28 }, c));
        // (once it stands, the hand comes straight back from it: what had it on the shoulder and at the side says nothing any more)
        p.reach('R', { at: [0.112, 0.179, 0.208], space: 'chest', point: 'grip', elbow: [0.25, -1, -0.15], mix: has ? 1 : 0 });
        p.reachOver('R', { at: [0.4, 0.98, 0.14], space: 'world', point: 'grip', elbow: [0.9, -0.6, 0.1], mix: has ? off(t) : 0 });
        p.reachOver('R', { at: at('R', SACK_STANDS.at, p.size), space: 'world', point: 'grip', elbow: [0.6, -0.5, -0.6], mix: low(t) * (1 - gone) });
        sackGrip(p, round(t), c, 20 * pulse(t, 0.36, 0.58, 0.78, 1.02));
        p.fingers('R', lerp(1, 0.45, smoothstep(SACK_TIMES.leave, SACK_TIMES.leave + 0.25, t)));
      };
    })(),
  },
  SetDownPail: {
    label: 'Set a pail down',
    group: 'Act',
    duration: 2.4,
    loop: false,
    fn: (() => {
      // out of `CarryHung`: a hitch to gather it, down with the knees and the back until its foot is on the ground beside
      // the foot, a moment for the weight to come off the arm, the hand off the bail and the body up again, empty
      const down = curve([[0, 0], [0.2, -0.05], [0.5, 0.2], [0.98, 0.97], [1.22, 1], [1.46, 0.84], [2.0, 0.05], [2.4, 0]]);
      const to = curve([[0, 0], [0.16, 0], [0.92, 1], [1.5, 1], [2.05, 0], [2.4, 0]]);
      const carry = curve([[0, 1], [0.3, 1], [1.0, 0.25], [1.3, 0], [2.4, 0]]);
      return (p: Pose, t: number) => {
        const off = smoothstep(PAIL.leave, PAIL.leave + 0.3, t);
        pail(p, clamp(down(t), -0.2, 1), clamp(carry(t), 0, 1), clamp(to(t), 0, 1), 0.07 * off, 1 - smoothstep(PAIL.leave - 0.03, PAIL.leave + 0.14, t), pulse(t, 0.3, 0.7, 1.3, 1.8));
      };
    })(),
  },
  TakeUpPail: {
    label: 'Take a pail up',
    group: 'Act',
    duration: 2.4,
    loop: false,
    fn: (() => {
      // down to a pail that stands beside the foot, the hand round its bail and a moment gathered over it; then up, the
      // legs first and the back after them, the shoulder drawn down by what hangs from it, into `CarryHung`
      const down = curve([[0, 0], [0.68, 0.94], [0.92, 1], [1.2, 0.72], [1.72, 0.04], [1.94, 0.1], [2.4, 0]]);
      const to = curve([[0, 0], [0.1, 0], [PAIL.take - 0.06, 1], [1.2, 1], [1.9, 0], [2.4, 0]]);
      const carry = curve([[0, 0], [0.95, 0], [1.25, 0.3], [1.9, 1], [2.4, 1]]);
      return (p: Pose, t: number) => {
        const had = smoothstep(PAIL.take - 0.16, PAIL.take, t);
        pail(p, clamp(down(t), 0, 1), clamp(carry(t), 0, 1), clamp(to(t), 0, 1), 0.07 * (1 - smoothstep(0.3, PAIL.take - 0.06, t)), had, pulse(t, 0.1, 0.45, 0.9, 1.4));
      };
    })(),
  },
  TugSack: {
    label: 'Tug at a sack',
    group: 'Act',
    duration: 3.2,
    loop: true,
    fn: (() => {
      // down behind a tied sack that stands before the feet, a fist in the cloth of its shoulder and the weight hung
      // back off it: two heaves that get nowhere (somebody has the other shoulder), the hips thrown back and down
      // and the arm pulled straight, and between them a breath and a look at whoever it is
      const heave = (t: number) => pulse(t, 0.25, 0.6, 0.9, 1.35) + pulse(t, 1.65, 1.95, 2.3, 2.8);
      // the usual body in this stoop, reference metres: how high its hips stand, the shoulder joint from them at ease
      // and at the top of a heave (up, forward, to its side), and an arm from the joint to the fist
      const B = { tall: 1.037, up: [0.289, 0.402], fwd: [0.27, 0.097], wide: 0.25, arm: 0.63 };
      return (p: Pose, t: number) => {
        const h = heave(t), was = heave(t - 0.12), T = at('R', SACK_SHOULDER.at, p.size), deep = 0.4 + 0.62 * Math.max(0, p.size - 0.98);
        // the sack is as big and as far off for anyone: where the hips are for the fist to be on it, the arm bent
        // at ease and all but straight in a heave
        const hipsAt = (k: number): [number, number] => {
          const y = -0.03 - deep * (1 + 0.25 * k), over = B.tall + y + lerp(B.up[0], B.up[1], k) - T[1];
          return [y, T[2] - Math.sqrt(Math.max(0.0025, (B.arm * lerp(0.85, 0.92, k)) ** 2 - over * over - (B.wide - T[0]) ** 2)) - lerp(B.fwd[0], B.fwd[1], k)];
        };
        const [y, z] = hipsAt(h);
        stand(p);
        p.hips(0.012, y, z, lerp(30, 14, h), -6 - 4 * h, 0);
        weigh(p, -0.15);
        // (the trunk leans in over the arm that has it, the head to that side of the sack: whoever has the other shoulder leans the other way)
        p.spine(lerp(36, 22, was), -8 - 6 * was, 12 - 3 * was);
        p.head(-42 + 16 * was, 4, 4);
        // (sat back that far, the heels come off the floor: an ankle does not fold further)
        p.foot('L', { x: 0.14, z: 0.05, yaw: 24, pitch: 4 + 14 * h });
        p.foot('R', { x: -0.15, z: -0.05, yaw: 30, pitch: 4 + 14 * h });
        p.arm('L', mixArm({ ...REST, raise: -72, swing: -18, elbow: 46, twist: 0 }, { ...REST, raise: -64, swing: -40, elbow: 82, twist: 0 }, was));
        p.reach('R', { at: T, space: 'world', point: 'grip', elbow: [0.7, -0.6, -0.4] });
        p.fingers('both', 1);
      };
    })(),
  },
  CarryShoulder: {
    label: 'Carry over the shoulder',
    group: 'Act',
    duration: 4,
    loop: true,
    body: 0, // (it is taken up and set down as it stands at the start of the loop: nothing may be laid under it there)
    fn: (() => {
      const look = looks(4, [0.8, 11, 0], [2.4, -4, -3], [3.0, 0, 0]), weight = shifts(4, [0.7, 0.2], [2.3, 0.1]);
      return (p: Pose, _t: number, u: number) => {
      // a sack slung over the right shoulder, its neck in the fist in front of the collarbone and its weight on the back: the
      // trunk bowed under it and a little off to the other side, the head brought up again to look ahead and off the neck of
      // the sack, the elbow down by the ribs. The sack is fixed in the fist and the fist to the chest, so it lies on the back
      // however the trunk goes: over a gait, as a gesture, it is this arm
      const a = 0.5 + 0.5 * breath(u, 1), b = sin(2 * u * TAU + 0.6);
      stand(p);
      p.hips(0.006, -0.03 - 0.004 * a, -0.018, 7, 0, 0);
      shiftWith(p, weight(u), 0.008);
      p.spine(2 + 0.7 * a, 0, -2.5);
      p.head(-5.5 - 0.4 * a, 3, -2);
      p.arm('L', { ...REST, raise: -66 + 1.2 * a, swing: 4 + 1.5 * b, elbow: 28 });
      p.reach('R', { at: [0.112, 0.179, 0.208], space: 'chest', point: 'grip', elbow: [0.25, -1, -0.15] });
      // (the neck of the sack runs up from the fist and back over the shoulder, as the chest has it: `SLUNG` in props.ts)
      const chest = _chest.copy(p.q.Hips).multiply(p.q.Spine).multiply(p.q.Chest);
      p.grip('R', { up: _v.set(0, sin(SLUNG), -cos(SLUNG)).applyQuaternion(chest).toArray(), fwd: _v.set(0, cos(SLUNG), sin(SLUNG)).applyQuaternion(chest).toArray() });
      p.fingers('R', 1);
        lookWith(p, look(u), 0.2, 0);
      };
    })(),
  },
};
