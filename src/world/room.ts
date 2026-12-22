import { Vector3 } from 'three';
import type { BoneName } from '../core/bones';
import type { Contact, Room } from './contact';
import { hyp } from '../core/math';

/**
 * How two bodies meet. `clear`: they pass with room to spare. `brush`: their shoulders would just touch; neither slows,
 * each turns a shoulder and leans away. `slide`: a good part of each is in the other's way; they are pushed aside, the
 * lighter more, and slip past a little slower. `bump`: all but head on; they stop, and at speed it is a blow.
 */
export type Meeting = 'clear' | 'brush' | 'slide' | 'bump';

export interface Passing {
  kind: Meeting;
  /** Seconds until they are nearest (0: now, or they are parting). */
  t: number;
  /** How far apart their middles are then, metres, and how much of the room the two need side by side is missing: 0 none, 1 dead centre. */
  miss: number;
  overlap: number;
  /** How fast they are coming together, metres a second. */
  closing: number;
  /** From the first to the second as they are now, level and of unit length. */
  normal: Vector3;
  /** The same where they will be nearest: the side of the first that the second passes on. Dead centre, its right. */
  side: Vector3;
  /** They are within a hand's breadth of each other now. */
  touching: boolean;
}

/** Under this much of the room missing it is a brush, under the second a slide, past that a bump. */
export const MEETS = { brush: 0.25, bump: 0.7 };
const _d = new Vector3(), _v = new Vector3();
const passing = (): Passing => ({ kind: 'clear', t: 0, miss: 0, overlap: 0, closing: 0, normal: new Vector3(), side: new Vector3(), touching: false });

/** How two bodies will meet in the next `ahead` seconds, if each goes on as it is going. */
export function meeting(a: Room, b: Room, ahead = 0.6, out: Passing = passing()): Passing {
  const sum = a.radius + b.radius;
  _d.set(b.at.x - a.at.x, 0, b.at.z - a.at.z);
  _v.set(b.going.x - a.going.x, 0, b.going.z - a.going.z);
  const dist = _d.length(), vv = _v.lengthSq();
  // one above the other (on a deck, in the air over a head) is no meeting
  const apart = a.at.y > b.at.y + b.height || b.at.y > a.at.y + a.height;
  out.closing = dist > 1e-6 ? Math.max(0, -_d.dot(_v) / dist) : 0;
  out.t = vv > 1e-6 ? Math.min(Math.max(-_d.dot(_v) / vv, 0), ahead) : 0;
  out.side.copy(_d).addScaledVector(_v, out.t);
  out.miss = out.side.length();
  // dead centre there is no side to it: each keeps to its own left of the way they close
  if (out.miss < 1e-5) out.side.set(_v.z, 0, -_v.x);
  if (out.side.lengthSq() < 1e-10) out.side.copy(_d);
  if (out.side.lengthSq() < 1e-10) out.side.set(1, 0, 0);
  out.side.normalize();
  if (dist > 1e-6) out.normal.copy(_d).divideScalar(dist);
  else out.normal.copy(out.side);
  out.touching = !apart && dist < sum + 0.02;
  out.overlap = apart ? 0 : Math.min(Math.max(1 - out.miss / sum, 0), 1);
  // two that are not closing do not meet, however near: they stand together, or one follows the other
  const meets = out.overlap > 0 && (out.closing > 0.12 || (out.touching && vv > 0.01 && out.closing > 0.02));
  out.kind = !meets ? 'clear' : out.overlap < MEETS.brush ? 'brush' : out.overlap < MEETS.bump ? 'slide' : 'bump';
  return out;
}

/** What happened between two, told once a meeting. `normal` points from the one told to the other. */
export interface MeetEvent {
  kind: Exclude<Meeting, 'clear'>;
  with: Met;
  speed: number;
  at: Vector3;
  normal: Vector3;
  /** The same as a touch on the body, for whatever answers blows: a shoulder for a brush or a slide, the chest for a bump, with what hit it and how hard. */
  contact: Contact;
}

/** One body among the others, and what the frame makes of it. The game sets `room` (and `yaw`) before `Rooms.update` and reads the rest after. */
export class Met {
  /** Metres to move the body by this frame, level: so that no two overlap, and to slip past. */
  readonly push = new Vector3();
  /** A speed given to it by a bump, metres a second: for the game to let die away. Set in the frame of the bump only. */
  readonly shove = new Vector3();
  /** How much of its own speed it keeps, 0..1: a slide slows it, a bump stops it. Eased. */
  slow = 1;
  /** Radians to turn the whole body by this frame, + to its left: two that meet off centre roll round each other. */
  pivot = 0;
  /** What shows of it, eased in and out, degrees: the chest turned (+ to the left) and leant (+ to the left). */
  turn = 0;
  lean = 0;
  /** What it met this frame, each meeting once. */
  events: MeetEvent[] = [];
  /** Which way it faces, radians about the vertical, 0 along +z. Without it the way it is going. */
  yaw?: number;
  /** Stands its ground: it is pushed like one several times its weight (feet planted, not walking). */
  planted = false;
  /** Takes no part for now: it lies on the ground, and is stepped over. */
  away = false;
  /** @internal what it should show, before easing */
  want = { turn: 0, lean: 0, slow: 1 };
  constructor(public room: Room, public who?: unknown) {}
}

const _n = new Vector3(), _s = new Vector3(), _g = new Vector3(), _l = new Vector3();
const RANK = { clear: 0, brush: 1, slide: 2, bump: 3 };
const weigh = (m: Met) => m.room.mass * (m.planted ? 4 : 1);
/** `a`'s share of a push between two: the heavier gives less, and what cannot be moved gives nothing. */
const share = (a: Met, b: Met): number => {
  const ma = weigh(a), mb = weigh(b);
  return !isFinite(ma) ? 0 : !isFinite(mb) ? 1 : mb / (ma + mb);
};

/**
 * Bodies kept out of each other. Each frame, after every body's `room` is where it stands and how it means to go:
 * `update(dt)`, then for each `Met` move its root by `push`, turn it by `pivot`, scale its speed by `slow`, add `shove`
 * to whatever the game lets die away, show `turn` and `lean` on the chest (`turnChest`) and answer its `events`.
 */
export class Rooms {
  readonly all: Met[] = [];
  /** How far ahead a meeting is seen, seconds. */
  ahead = 0.6;
  private pairs = new Map<string, { kind: Meeting; told: boolean; apart: number }>();
  private ids = new Map<Met, number>();
  private next = 0;
  private pass = passing();

  add(room: Room, who?: unknown): Met {
    const m = new Met(room, who);
    this.all.push(m);
    this.ids.set(m, this.next++);
    return m;
  }
  remove(m: Met): void {
    const i = this.all.indexOf(m);
    if (i >= 0) this.all.splice(i, 1);
  }

  update(dt: number): void {
    const all = this.all, p = this.pass;
    for (const m of all) {
      m.push.set(0, 0, 0);
      m.shove.set(0, 0, 0);
      m.pivot = 0;
      m.events = [];
      m.want.turn = m.want.lean = 0;
      m.want.slow = 1;
    }
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const a = all[i], b = all[j];
        if (a.away || b.away) continue;
        meeting(a.room, b.room, this.ahead, p);
        const key = this.ids.get(a)! + ':' + this.ids.get(b)!;
        let pair = this.pairs.get(key);
        if (p.kind === 'clear') {
          // a meeting is over once they have been clear of each other a while: then the next one is told again
          if (pair && (pair.apart += dt) > 0.4) this.pairs.delete(key);
          continue;
        }
        if (!pair) this.pairs.set(key, (pair = { kind: p.kind, told: false, apart: 0 }));
        pair.apart = 0;
        // a meeting is the worst it has looked like being: one that was made room for is a slide all the same
        if (!pair.told && RANK[p.kind] > RANK[pair.kind]) pair.kind = p.kind;
        const kind = pair.kind as MeetEvent['kind'], near = p.touching || p.t < 0.3;
        const sa = share(a, b), sb = share(b, a);
        for (const [me, way, mine] of [[a, 1, sa], [b, -1, sb]] as const) {
          _n.copy(p.normal).multiplyScalar(way);
          _s.copy(p.side).multiplyScalar(way);
          const speed = hyp(me.room.going.x, me.room.going.z);
          // which side of it the other passes on, and whether it is in front: by the way it faces, or the way it goes
          const yaw = me.yaw ?? (speed > 0.05 ? Math.atan2(me.room.going.x, me.room.going.z) : undefined);
          const left = yaw === undefined ? 0 : Math.sign(_s.x * Math.cos(yaw) - _s.z * Math.sin(yaw)) || 1;
          const front = yaw === undefined ? 0 : _n.x * Math.sin(yaw) + _n.z * Math.cos(yaw);
          if (kind !== 'bump' && yaw !== undefined && front > -0.5) {
            // the shoulder on the other's side goes back and the body leans away from it: more the nearer, and the more there is in the way
            const much = Math.min(1, p.overlap / MEETS.bump + 0.35) * (near ? 1 : Math.max(0, 1 - (p.t - 0.3) / 0.3));
            me.want.turn += left * 24 * much;
            me.want.lean -= left * 7 * much;
          }
          if (kind === 'slide') {
            // aside, so that by the time they are level most of the room is there: each its share, and only what goes makes way
            if (speed > 0.2 && p.t > 0) me.push.addScaledVector(_s, -Math.min(((a.room.radius + b.room.radius) * p.overlap * 0.7) / Math.max(p.t, 0.12), 1.4) * mine * dt);
            if (near) me.want.slow = Math.min(me.want.slow, 1 - 0.35 * p.overlap);
            // and round each other: turned a little away from the one in the way
            if (near && speed > 0.2 && front > 0) me.pivot -= left * 0.9 * p.overlap * dt;
          }
          // a bump stops what is going at the other; to get on, it goes round
          if (kind === 'bump' && p.touching && speed > 0.05 && front > 0.3) me.want.slow = 0;
        }
        // told once: as they touch, or as they come level without
        if (!pair.told && (p.touching || p.t < 0.05)) {
          pair.told = true;
          for (const [me, other, way, mine] of [[a, b, 1, sa], [b, a, -1, sb]] as const) {
            _n.copy(p.normal).multiplyScalar(way);
            // what a bump does to each is the other's doing by its share of the weight: past what stops it, it is shoved back
            // (one that stands its ground is moved less by it, and feels it no less)
            const part = other.room.mass / (me.room.mass + other.room.mass);
            const jolt = kind === 'bump' ? p.closing * (isFinite(part) ? part : 1) : kind === 'slide' ? p.closing * (isFinite(part) ? part : 1) * 0.35 : 0;
            if (kind === 'bump') me.shove.addScaledVector(_n, -Math.max(0, p.closing * mine - Math.max(0, me.room.going.dot(_n))) * 0.8);
            const yaw = me.yaw ?? Math.atan2(me.room.going.x, me.room.going.z);
            const left = _n.x * Math.cos(yaw) - _n.z * Math.sin(yaw);
            const bone: BoneName = kind === 'bump' && Math.abs(left) < 0.5 ? 'Chest' : left > 0 ? 'LeftShoulder' : 'RightShoulder';
            const at = new Vector3().copy(me.room.at).addScaledVector(_n, me.room.radius).setY(me.room.at.y + me.room.height * 0.75);
            const normal = _n.clone().negate();
            me.events.push({ kind, with: other, speed: p.closing, at, normal: _n.clone(), contact: { bone, at, normal, blow: { dir: normal.clone(), speed: jolt, mass: other.room.mass }, by: other.who ?? other } });
          }
        }
      }
    }
    // and whatever else, no two in the same place: a few rounds, so a third between two finds its room too
    for (let round = 0; round < 4; round++) {
      let moved = false;
      for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) {
          const a = all[i], b = all[j];
          if (a.away || b.away || a.room.at.y > b.room.at.y + b.room.height || b.room.at.y > a.room.at.y + a.room.height) continue;
          _g.set(b.room.at.x + b.push.x - a.room.at.x - a.push.x, 0, b.room.at.z + b.push.z - a.room.at.z - a.push.z);
          const dist = _g.length(), into = a.room.radius + b.room.radius - dist;
          // a hair's overlap is left: two that stand touching are not shuffled about
          if (into < 0.0008) continue;
          if (dist < 1e-6) _g.set(1, 0, 0);
          else _g.divideScalar(dist);
          const sa = share(a, b), sb = share(b, a), k = sa + sb > 0 ? into / (sa + sb) : 0;
          a.push.addScaledVector(_g, -k * sa);
          b.push.addScaledVector(_g, k * sb);
          moved = true;
        }
      }
      if (!moved) break;
    }
    const ease = 1 - Math.exp(-dt / 0.07);
    for (const m of all) {
      m.turn += (Math.max(-30, Math.min(30, m.want.turn)) - m.turn) * ease;
      m.lean += (Math.max(-9, Math.min(9, m.want.lean)) - m.lean) * ease;
      // stopped at once, let go again gently
      m.slow = m.want.slow < m.slow ? m.want.slow + (m.slow - m.want.slow) * Math.exp(-dt / 0.03) : m.slow + (m.want.slow - m.slow) * (1 - Math.exp(-dt / 0.15));
      if (Math.abs(m.turn) < 0.01) m.turn = 0;
      if (Math.abs(m.lean) < 0.01) m.lean = 0;
    }
  }
}

/**
 * The way to go for one who sees the others coming: `want` (metres a second, level) bent round whoever is in the way
 * within `ahead` seconds, to the side there is more room on, and held back just before them if there is no getting
 * round. `care` 0..1 is how much room it leaves: at 1 it passes clear, at a half it brushes, at a third it slides past, at 0 it has not
 * looked. Gives `out`.
 */
export function steer(me: Room, others: Room[], want: Vector3, care = 1, ahead = 1.6, out = new Vector3()): Vector3 {
  out.copy(want);
  const speed = hyp(want.x, want.z);
  if (speed < 0.05 || care <= 0) return out;
  const self: Room = { ...me, going: want }, p = passing();
  let aside = 0, hold = 1;
  for (const o of others) {
    meeting(self, o, ahead, p);
    if (p.closing < 0.1 || me.at.y > o.at.y + o.height || o.at.y > me.at.y + me.height) continue;
    const sum = me.radius + o.radius, room = sum * (0.45 + 0.75 * care);
    // the side of the way the other will be on when they are level: go to the other one
    _l.set(want.z / speed, 0, -want.x / speed);
    const side = p.side.dot(_l) >= 0 ? 1 : -1;
    const need = room - p.miss;
    if (need <= 0) continue;
    aside -= side * (need / Math.max(p.t, 0.1));
    // no time left to get round: slower, and it is a slide or a bump
    if (p.t < 0.35 && p.overlap > MEETS.brush) hold = Math.min(hold, 0.45 + 0.55 * (p.t / 0.35));
  }
  _l.set(want.z / speed, 0, -want.x / speed);
  // it bends its way, it does not run to get round: right up against someone that is all but sideways
  aside = Math.max(-0.97, Math.min(0.97, aside / speed));
  return out.multiplyScalar(Math.sqrt(1 - aside * aside) * hold).addScaledVector(_l, aside * speed * hold);
}
