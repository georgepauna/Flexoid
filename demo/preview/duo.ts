// Two characters on one clock, placed against each other, with the distance between chosen points of them read out:
// the bench for what two people do together.
import * as THREE from 'three';
import { BoneName, ClipMark, ClipName, CLIP_GROUPS, CLIP_INFO, getProp, LEADS, PropId, reachEnd, reachTo, Response, RESPONSES } from '../../src';
import { PROPS } from '../props';
import type { Actor } from './actor';
import type { App, View } from './app';
import { randomise } from './filter';
import { chips, choice, stepPreset } from './lists';
import { gridFloor } from './stage';
import { anyone } from './steps';
import { Action, Block, el, Option, Page, Tool } from './ui';

/** A point of a figure to measure from or to: a hand is its grip point, the middle of the fist. */
type Point = 'handR' | 'handL' | BoneName;
const at = (a: Actor, p: Point, out: THREE.Vector3) => (p === 'handR' ? a.grip('R', out) : p === 'handL' ? a.grip('L', out) : a.bone(p, out));
const NAMES: Partial<Record<Point, string>> = { handR: 'right hand', handL: 'left hand', Head: 'head', Chest: 'chest', Hips: 'hips', RightFoot: 'right foot', LeftFoot: 'left foot' };
/** Where a blow can land, and how much room the place takes (metres on a 1.75 m figure). */
const TARGETS: [Point, number][] = [['Head', 0.12], ['Chest', 0.18], ['Hips', 0.16]];
const LIMBS: Point[] = ['handR', 'handL', 'RightFoot', 'LeftFoot'];
/** What to measure: from whom (0 is A), which point, to which point of the other. */
const MEASURES: { label: string; from: 0 | 1; a: Point; b: Point }[] = [
  { label: 'Right hand ↔ right hand', from: 0, a: 'handR', b: 'handR' },
  { label: 'Right hand ↔ left hand', from: 0, a: 'handR', b: 'handL' },
  { label: 'A right fist → B head', from: 0, a: 'handR', b: 'Head' },
  { label: 'A right fist → B chest', from: 0, a: 'handR', b: 'Chest' },
  { label: 'A right foot → B hips', from: 0, a: 'RightFoot', b: 'Hips' },
  { label: 'B right fist → A head', from: 1, a: 'handR', b: 'Head' },
  { label: 'Chest ↔ chest', from: 0, a: 'Chest', b: 'Chest' },
];
const AS: Record<Response['as'], string> = { struck: 'struck', guard: 'keeps it off', evade: 'gets away', join: 'joins in', answer: 'answers' };
type Hand = 'L' | 'R';
const HANDS: Hand[] = ['L', 'R'];
const smooth = THREE.MathUtils.smoothstep;
/**
 * When a hand of the clip that plays is where it would meet something, and how much it is on its way there now
 * (0 to 1): from the clip's `reach` mark to its `release`, or about the one there is; a blow about its `strike`.
 */
function meets(a: Actor): { hand: Hand; w: number; strike: boolean }[] {
  const marks = (a.playing?.getClip().userData.marks ?? []) as ClipMark[], t = a.time, out: { hand: Hand; w: number; strike: boolean }[] = [];
  for (const hand of HANDS) {
    const own = marks.filter((m) => m.bone === (hand === 'L' ? 'LeftHand' : 'RightHand'));
    let blow = 0;
    for (const m of own) if (m.kind === 'strike') blow = Math.max(blow, smooth(t, m.t - 0.15, m.t) * (1 - smooth(t, m.t + 0.05, m.t + 0.2)));
    if (blow > 0) out.push({ hand, w: blow, strike: true });
    const reach = own.find((m) => m.kind === 'reach'), release = own.find((m) => m.kind === 'release' && (!reach || m.t > reach.t));
    const from = (reach ?? release)?.t;
    if (from === undefined) continue;
    const to = reach && release ? release.t : from + 0.12;
    const w = smooth(t, from - 0.3, from) * (1 - smooth(t, to, to + 0.3));
    if (w > 0) out.push({ hand, w, strike: false });
  }
  return out;
}
const cm = (m: number) => `${(m * 100).toFixed(0)} cm`;

export class Duo implements View {
  name = 'duo';
  label = 'Duo';
  icon = 'duo' as const;
  place = 'play' as const;
  private open: 'does' | 'who' | 'placing' = 'does';
  private root = new THREE.Group();
  private ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.46, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f2c230', toneMapped: false }));
  private line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: '#15181c', depthTest: false }));
  private tag = el('div', 'tag');
  private spots = [{ pos: new THREE.Vector3(-0.45, 0, 0), yaw: Math.PI / 2 }, { pos: new THREE.Vector3(0.45, 0, 0), yaw: -Math.PI / 2 }];
  private facing = true;
  private loop = true;
  /** Seconds B waits after A starts. */
  private delay = 0;
  private hold = [0, 0];
  private again = 0;
  private done = [false, false];
  /** Which measure; -1: whichever limb of one is nearest to the other. */
  private measure = -1;
  /** The distance drawn between the two and told in the bar: off unless asked for. */
  private measuring = false;
  private least = { d: Infinity, t: 0 };
  private said = '';
  private clock = 0;
  /** The arms are taken the rest of the way: hands that would meet do, and a fist that would land does. */
  private reaching = true;
  private reached = new Set<string>();
  /** Which hand of each has the other's hand this frame. */
  private clasp: (Hand | null)[] = [null, null];
  /** Marks of this frame, answered once the arms are where they end up. */
  private marked: { mark: ClipMark; who: Actor }[] = [];
  private handed: { to: Actor; hand: Hand } | null = null;
  /** What A does, and which of the things it can bring about B does: A leads, B responds. */
  private lead: ClipName = 'Handshake';
  private pick = 0;

  constructor(private app: App) {
    this.ring.position.y = 0.008;
    this.ring.userData.noInk = this.line.userData.noInk = true;
    this.line.renderOrder = 10;
    this.line.frustumCulled = false;
    this.root.add(gridFloor(40), this.ring, this.line);
  }

  private get actors(): [Actor, Actor] {
    return [this.app.actor(0), this.app.actor(1)];
  }
  private get gap(): number {
    return this.spots[0].pos.distanceTo(this.spots[1].pos);
  }
  /** The two moved along the line between them until they are this far apart. */
  private setGap(d: number): void {
    const [a, b] = this.spots, mid = a.pos.clone().add(b.pos).multiplyScalar(0.5);
    const dir = b.pos.clone().sub(a.pos);
    if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0);
    dir.normalize();
    d = THREE.MathUtils.clamp(d, 0.15, 6);
    a.pos.copy(mid).addScaledVector(dir, -d / 2);
    b.pos.copy(mid).addScaledVector(dir, d / 2);
    this.app.changed();
  }

  enter(): void {
    const { stage, hud } = this.app;
    stage.scene.add(this.root);
    for (const a of this.actors) {
      this.root.add(a.root);
      a.rest = null;
      a.gesture(null);
      a.onEnd = (_clip, who) => (this.done[who === this.actors[0] ? 0 : 1] = true);
    }
    hud.overlay.append(this.tag);
    stage.inset = { top: 44, bottom: 52 };
    stage.scaleTo(1);
    stage.minDist = 0.6;
    stage.maxDist = 16;
    this.set(this.lead, this.pick);
    this.frame(true);
  }
  leave(): void {
    this.app.stage.scene.remove(this.root);
    this.app.stage.inset = { top: 0, bottom: 0 };
    this.giveBack();
    for (const key of this.reached) reachEnd(this.actors[+key[0]].flex, key[1] as Hand);
    this.reached.clear();
    for (const a of this.actors) {
      this.root.remove(a.root);
      a.root.position.set(0, 0, 0);
      a.root.rotation.set(0, 0, 0);
      a.rest = 'Idle';
      a.onEnd = null;
      if (!CLIP_INFO[a.clip].loop) a.play('Idle');
    }
  }

  private frame(snap = false): void {
    const { stage } = this.app, [a, b] = this.actors, h = Math.max(a.height, b.height);
    const mid = this.spots[0].pos.clone().add(this.spots[1].pos).multiplyScalar(0.5).setY(h * 0.5);
    stage.place(snap ? 0 : stage.goal.yaw, 0.12, stage.fit(this.gap + 1.1 * h, h * 1.16), mid, snap);
  }

  /** B where its half of an act of two is done from, beside the one or behind (`ClipInfo.with`), where the clips say so; else the two face each other, as far apart as the response is made for. */
  private stand(): void {
    const [a, b] = this.actors, [A, B] = this.spots, K = (a.height + b.height) / 3.5, w = this.beside;
    if (!w) return this.setGap(this.response.apart * K);
    const c = Math.cos(A.yaw), s = Math.sin(A.yaw);
    B.pos.set(A.pos.x + (w.left * c + w.ahead * s) * K, A.pos.y, A.pos.z + (w.ahead * c - w.left * s) * K);
    B.yaw = A.yaw + THREE.MathUtils.degToRad(w.yaw);
    this.app.changed();
  }
  private get beside() {
    return CLIP_INFO[this.lead].with?.find((o) => o.clip === this.response.clip);
  }

  /** Both from the start of their clips, B after its wait. */
  private restart(): void {
    const [a, b] = this.actors, r = this.response;
    this.giveBack();
    // one who walked up is back where the walk began
    if (r.comes) {
      b.clip = r.clip;
      this.setGap((r.apart * (a.height + b.height)) / 3.5);
    }
    a.replay();
    b.replay();
    // under 0 it is A that waits
    this.hold = [Math.max(0, -this.delay), Math.max(0, this.delay)];
    this.done = [false, false];
    this.again = 0;
    this.clock = 0;
    this.least = { d: Infinity, t: 0 };
    this.app.pause(false);
  }
  /** What was handed over goes back to the one who came with it. */
  private giveBack(): void {
    if (!this.handed) return;
    const { to, hand } = this.handed, [a, b] = this.actors, from = to === a ? b : a;
    this.handed = null;
    to.flex.release(hand);
    from.setProps(from.props);
  }
  private get response(): Response {
    const list = RESPONSES[this.lead];
    return list[Math.min(this.pick, list.length - 1)];
  }
  /** A's clip and B's response to it, at the distance and the moment the response is made for, from the start. */
  private set(lead: ClipName, pick = 0): void {
    const [a, b] = this.actors;
    this.lead = LEADS.includes(lead) ? lead : 'Handshake';
    this.pick = Math.max(0, Math.min(pick, RESPONSES[this.lead].length - 1));
    const r = this.response;
    a.gesture(null);
    b.gesture(null);
    a.clip = this.lead;
    b.clip = r.clip;
    this.delay = r.after;
    this.stand();
    this.restart();
    this.app.changed();
  }
  private leads(): Option[] {
    const out: Option[] = [];
    for (const g of CLIP_GROUPS) {
      const of = LEADS.filter((c) => CLIP_INFO[c].group === g);
      if (of.length) out.push({ label: g, head: true }, ...of.map((c) => ({ label: CLIP_INFO[c].label, pic: `clip:${c}`, current: c === this.lead, pick: () => this.set(c) })));
    }
    return out;
  }
  private responses(): Option[] {
    return RESPONSES[this.lead].map((r, i) => ({ label: `${CLIP_INFO[r.clip].label} · ${AS[r.as]}${r.at && r.as === 'struck' ? `, ${NAMES[r.at]}` : ''}`, current: i === this.pick, pick: () => this.set(this.lead, i) }));
  }
  /** A flexoid was changed: the two go again from the start, at the distance their new sizes ask for. */
  remade(): void {
    if (this.app.view === this) this.set(this.lead, this.pick);
  }

  private stepFrame(d: number): void {
    for (const a of this.actors) a.seek(a.time + d / 30);
    this.clock += d / 30;
  }

  onMark(mark: ClipMark, _clip: ClipName, who: Actor): void {
    this.marked.push({ mark, who });
  }

  /** The arms taken the rest of the way, from where the clips have them, to where the other one is. */
  private meet(): void {
    const [a, b] = this.actors, K = (a.height + b.height) / 3.5, now = new Set<string>();
    // first every arm as its clip has it: a clip writes a bone only when its value changes, and what is measured here is the clips' own
    for (const key of this.reached) reachEnd([a, b][+key[0]].flex, key[1] as Hand);
    const plans = [a, b].map((x) => (this.reaching ? meets(x) : []));
    const reach = (k: number, hand: Hand, to: THREE.Vector3, w: number) => {
      reachTo([a, b][k].flex, hand, to, w);
      now.add(`${k}${hand}`);
    };
    // two hands on their way to each other meet between them, each going as far as it is on its way
    this.clasp = [null, null];
    let best: { ha: Hand; hb: Hand; wa: number; wb: number; d: number } | null = null;
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    for (const ma of plans[0])
      for (const mb of plans[1]) {
        if (ma.strike || mb.strike) continue;
        const d = a.grip(ma.hand, p).distanceTo(b.grip(mb.hand, q));
        if (!best || d < best.d) best = { ha: ma.hand, hb: mb.hand, wa: ma.w, wb: mb.w, d };
      }
    const near = (d: number) => 1 - smooth(d, 0.4 * K, 0.7 * K);
    const touch = this.response.touch;
    if (touch) {
      // a hand laid on the other one: the one who responds does it, and in something done together both do
      const to = new THREE.Vector3();
      plans.forEach((plan, k) => {
        if (k === 0 && this.response.as !== 'join') return;
        const me = [a, b][k], other = [a, b][1 - k], s = other.height / 1.75, yaw = this.spots[k].yaw, theirs = this.spots[1 - k].yaw;
        for (const m of plan) {
          if (m.strike) continue;
          me.grip(m.hand, p);
          if (touch === 'shoulder') {
            // the nearer shoulder, from above
            const l = other.bone('LeftUpperArm'), r = other.bone('RightUpperArm');
            to.copy(l.distanceTo(p) < r.distanceTo(p) ? l : r).y += 0.06 * s;
          } else {
            // round the side this arm is on to the back, the right arm above the left
            const side = m.hand === 'R' ? 1 : -1;
            other.bone('Chest', to);
            to.x += -Math.sin(theirs) * 0.1 * s - Math.cos(yaw) * side * 0.15 * s;
            to.z += -Math.cos(theirs) * 0.1 * s + Math.sin(yaw) * side * 0.15 * s;
            to.y += (side > 0 ? 0.06 : -0.08) * s;
          }
          reach(k, m.hand, to, m.w);
        }
      });
    } else if (best && near(best.d) > 0) {
      const n = near(best.d), wa = best.wa * n, wb = best.wb * n;
      a.grip(best.ha, p);
      b.grip(best.hb, q);
      reach(0, best.ha, q.clone().lerp(p, wb / 2), wa);
      reach(1, best.hb, p.clone().lerp(q, wa / 2), wb);
      this.clasp = [best.ha, best.hb];
    }
    // an empty fist goes to the nearest place a blow can land
    plans.forEach((plan, k) => {
      const me = [a, b][k], other = [a, b][1 - k];
      // A's fist goes where the response takes it: the place that is struck, the arm that keeps it off, nowhere if B gets away
      const r = k === 0 ? this.response : null;
      for (const m of plan) {
        if (!m.strike || me.flex.holding(m.hand) || r?.as === 'evade') continue;
        me.grip(m.hand, p);
        let least = Infinity;
        const c = new THREE.Vector3(), to = new THREE.Vector3();
        if (r?.as === 'guard') {
          for (const hand of HANDS) if (other.grip(hand, c).distanceTo(p) < least) (least = c.distanceTo(p)), to.copy(c);
        } else
          for (const [point, rad] of TARGETS) {
            if (r?.as === 'struck' && r.at && point !== r.at) continue;
            at(other, point, c);
            const R = (rad * other.height) / 1.75, d = c.distanceTo(p) - R;
            if (d < least) (least = d), to.copy(p).sub(c).setLength(R * 0.85).add(c);
          }
        if (near(Math.max(least, 0)) > 0) reach(k, m.hand, to, m.w * near(Math.max(least, 0)));
      }
    });
    this.reached = now;
  }

  /** What a moment came to, with the arms where they ended up: a blow landed or fell short, hands met, a thing changed hands. */
  private answer(mark: ClipMark, who: Actor): void {
    const [a, b] = this.actors, k = who === a ? 0 : 1, other = [a, b][1 - k], hud = this.app.hud;
    const hand: Hand | null = /Hand|Arm/.test(mark.bone) ? (mark.bone.startsWith('Left') ? 'L' : 'R') : null;
    if (mark.kind === 'strike') {
      const from = at(who, hand ? (hand === 'L' ? 'handL' : 'handR') : mark.bone, new THREE.Vector3());
      let best: Point = 'Chest', least = Infinity;
      const p = new THREE.Vector3();
      for (const [point, r] of TARGETS) {
        const d = at(other, point, p).distanceTo(from) - (r * other.height) / 1.75;
        if (d < least) (least = d), (best = point);
      }
      // a foot is measured at the ankle, and strikes with what is a hand's length ahead of it
      if (!hand) least -= (0.2 * who.height) / 1.75;
      // and what a hand holds strikes with its far end: taken for a blade's length
      else if (who.flex.holding(hand)) least -= 0.6;
      const lands = least <= 0.04, as = k === 0 ? this.response.as : 'struck';
      const said = as === 'guard' ? 'kept off' : as === 'evade' ? (lands ? 'lands all the same' : 'misses') : lands ? 'lands' : 'falls short';
      hud.tick(`${who.tag} → ${other.tag} ${NAMES[best]}: ${said}`, lands && as === 'struck' ? 'hit' : 'note');
    } else if (hand && hand === this.clasp[k] && (mark.kind === 'reach' || mark.kind === 'release')) {
      const theirs = this.clasp[1 - k]!, d = who.grip(hand).distanceTo(other.grip(theirs));
      const thing = mark.kind === 'release' || !CLIP_INFO[who.clip].marks?.some((m) => m.kind === 'release') ? who.flex.holding(hand) : null;
      if (thing && d < 0.08 && !other.flex.holding(theirs) && !this.handed) {
        who.flex.release(hand);
        other.flex.hold(thing, theirs);
        this.handed = { to: other, hand: theirs };
        hud.tick(`${who.tag} hands it to ${other.tag}`, 'hit');
      } else if (mark.kind === 'reach' && k === 0) hud.tick(d < 0.04 ? 'hands meet' : 'hands do not meet', d < 0.04 ? 'hit' : 'note');
    }
  }

  private eyed = [new THREE.Vector3(), new THREE.Vector3()];
  update(dt: number, sim: number): void {
    const { input, stage, hud } = this.app, [a, b] = this.actors, i = this.app.active, me = this.spots[i];
    // the stick moves the one that has the pad, over the floor as the camera sees it
    const cy = stage.now.yaw, v = 0.9 * dt;
    me.pos.x += (Math.cos(cy) * input.lx + Math.sin(cy) * input.ly) * v;
    me.pos.z += (-Math.sin(cy) * input.lx + Math.cos(cy) * input.ly) * v;
    if (this.facing && !this.beside && this.gap > 0.01) {
      const d = this.spots[1].pos.clone().sub(this.spots[0].pos);
      this.spots[0].yaw = Math.atan2(d.x, d.z);
      this.spots[1].yaw = this.spots[0].yaw + Math.PI;
    }
    for (const t of input.taps) {
      // a finger on a figure gives it the pad
      const near = [a, b].map((x) => stage.project(x.bone('Chest'))).map((s) => (s ? Math.hypot(s.x - t.x, s.y - t.y) : Infinity));
      const k = near[0] < near[1] ? 0 : 1;
      if (near[k] < 110 && k !== i) (this.app.active = k), this.app.changed();
    }
    // one who is called over walks up, at the pace of the walk, and stands once there
    const comes = this.response.comes;
    if (comes && sim > 0 && this.hold[1] <= 0 && b.clip === this.response.clip) {
      const want = (comes * (a.height + b.height)) / 3.5, step = (CLIP_INFO[b.clip].speed ?? 1.3) * (b.height / 1.75) * sim;
      if (this.gap - step > want) this.spots[1].pos.addScaledVector(this.spots[0].pos.clone().sub(this.spots[1].pos).normalize(), step);
      else b.play('Idle', { fade: 0.25 });
    }
    [a, b].forEach((x, k) => {
      x.root.position.copy(this.spots[k].pos);
      x.root.rotation.y = this.spots[k].yaw;
      // each has its eyes on the other's
      x.eyesOn = [b, a][k].eyes(this.eyed[k]);
      const wait = Math.min(this.hold[k], sim);
      this.hold[k] -= wait;
      x.update(sim - wait);
      x.root.updateMatrixWorld(true);
    });
    this.meet();
    for (const m of this.marked.splice(0)) this.answer(m.mark, m.who);
    this.clock += sim;
    // one-shots go round together: when every one of them has ended, both start again
    const shots = [a, b].map((x) => !CLIP_INFO[x.clip].loop && x.clip !== 'TPose');
    if (this.loop && shots.some(Boolean) && shots.every((s, k) => !s || this.done[k]) && (this.again += sim) > 0.7) this.restart();
    this.ring.position.set(me.pos.x, 0.008, me.pos.z);
    const mid = this.spots[0].pos.clone().add(this.spots[1].pos).multiplyScalar(0.5);
    stage.goal.target.x = mid.x;
    stage.goal.target.z = mid.z;

    // the distance asked for, as a line and a number
    const p = new THREE.Vector3(), q = new THREE.Vector3();
    let label = '';
    if (this.measure >= 0) {
      const m = MEASURES[this.measure], from = m.from ? b : a, to = m.from ? a : b;
      at(from, m.a, p);
      at(to, m.b, q);
      label = m.label;
    } else {
      let least = Infinity;
      const u = new THREE.Vector3(), w = new THREE.Vector3();
      for (const [from, to] of [[a, b], [b, a]])
        for (const limb of LIMBS)
          for (const target of [...TARGETS.map(([t]) => t), ...LIMBS.slice(0, 2)]) {
            const d = at(from, limb, u).distanceTo(at(to, target, w));
            if (d < least) (least = d), p.copy(u), q.copy(w), (label = `${from.tag} ${NAMES[limb]} → ${to.tag} ${NAMES[target]}`);
          }
    }
    const d = p.distanceTo(q);
    if (d < this.least.d && sim > 0) this.least = { d, t: this.clock };
    (this.line.geometry.attributes.position as THREE.BufferAttribute).setXYZ(0, p.x, p.y, p.z).setXYZ(1, q.x, q.y, q.z).needsUpdate = true;
    this.line.visible = this.measuring;
    const s = this.measuring && stage.project(p.add(q).multiplyScalar(0.5));
    this.tag.hidden = !s;
    if (s) {
      this.tag.style.left = `${s.x}px`;
      this.tag.style.top = `${s.y - 16}px`;
      this.tag.textContent = cm(d);
    }
    this.said = this.measuring ? `   ·   ${label} ${cm(d)}  ·  least ${cm(this.least.d)} at ${this.least.t.toFixed(2)} s` : '';
    void hud;
  }

  who(): string {
    const [a, b] = this.actors;
    const one = (x: Actor) => `${x.tag} ${x.preset ?? 'custom'} · ${CLIP_INFO[x.clip].label} ${x.time.toFixed(2)}`;
    return this.measuring ? `${one(a)}   |   ${one(b)}${this.said}` : '';
  }

  actions(): Action[] {
    const app = this.app, me = this.actors[app.active];
    return [
      { keys: ['a'], label: app.paused ? 'Play' : 'Pause', run: () => app.pause(), on: app.paused },
      { keys: ['b'], label: `Has the pad: ${me.tag}`, run: () => ((app.active = 1 - app.active), app.changed()) },
      { keys: ['y'], label: 'Both from the start', run: () => this.restart() },
      { keys: ['x'], label: 'Random', run: () => randomise(me) },
      { keys: ['l1'], label: `A: ${CLIP_INFO[this.lead].label}`, run: () => this.set(LEADS[(LEADS.indexOf(this.lead) + 1) % LEADS.length]) },
      { keys: ['r1'], label: `B: ${CLIP_INFO[this.response.clip].label}`, run: () => this.set(this.lead, (this.pick + 1) % RESPONSES[this.lead].length) },
      app.paused ? { keys: ['left', 'right'], label: 'Frame', repeat: true, run: (d) => this.stepFrame(d) } : { keys: ['left', 'right'], label: `Preset of ${me.tag}`, repeat: true, run: (d) => stepPreset(me, d) },
      { keys: ['down', 'up'], label: 'Nearer, further', repeat: true, run: (d) => this.setGap(this.gap + d * 0.02) },
      { keys: ['l3'], label: `Speed ${app.speed}×`, run: () => app.slower(), on: app.speed !== 1 },
      { keys: ['r3'], label: 'Frame both', run: () => this.frame() },
      { pad: 'L stick', label: `Move ${me.tag}` },
      { pad: 'R stick', label: 'Camera' },
    ];
  }

  resized(): void {
    this.frame();
  }
  deck(): { label: string; at: number } {
    const [a, b] = this.actors;
    return { label: `${CLIP_INFO[this.lead].label} · ${CLIP_INFO[this.response.clip].label}`, at: Math.min(1, this.clock / Math.max(a.duration, b.duration + Math.max(0, this.delay), 0.1)) };
  }
  /** Both at a moment of what they do together. */
  scrub(u: number): void {
    const [a, b] = this.actors, t = u * Math.max(a.duration, b.duration + Math.max(0, this.delay));
    a.seek(Math.max(0, t + Math.min(0, this.delay)));
    b.seek(Math.max(0, t - Math.max(0, this.delay)));
    this.hold = [0, 0];
    this.clock = t;
  }
  tools(): Tool[] {
    const app = this.app;
    return [
      { icon: 'again', label: 'Both from the start', run: () => this.restart() },
      { icon: 'dice', label: 'Two new people', run: () => this.actors.forEach(randomise) },
      { icon: 'whole', label: 'Both in the picture', run: () => this.frame() },
      { icon: 'spin', label: 'Go round together', on: this.loop, run: () => ((this.loop = !this.loop), app.changed()) },
    ];
  }

  page(): Page {
    const app = this.app, me = this.actors[app.active], spot = this.spots[app.active], o = this.open, to = (x: typeof o) => () => void (this.open = x);
    const flip = (label: string, on: boolean, run: () => void, note?: string): Block => ({ kind: 'toggle', label, note, on, flip: () => (run(), app.changed()) });
    const which = chips('Of the two', [0, 1], app.active, (i) => ((app.active = i), app.changed()), (i) => `${'AB'[i]}: ${this.actors[i].preset ?? 'their own'}`);
    const things = ['', ...Object.keys(PROPS)];
    const blocks: Block[] =
      o === 'who' ? [which, ...anyone(app, me)]
      : o === 'placing' ? [
        { kind: 'range', label: 'Apart', value: +this.gap.toFixed(2), min: 0.15, max: 4, step: 0.05, set: (v) => this.setGap(v), show: (v) => cm(v) },
        { kind: 'range', label: 'B waits', value: +this.delay.toFixed(2), min: -1, max: 2.5, step: 0.05, set: (v) => ((this.delay = v), app.changed()), show: (v) => `${v.toFixed(2)} s` },
        flip('Hands meet, blows land', this.reaching, () => (this.reaching = !this.reaching), 'The arms go the rest of the way'),
        flip('Go round together', this.loop, () => (this.loop = !this.loop)),
        // (the two of an act done side by side stand as their clips say)
        ...(this.beside ? [] : [flip('Face each other', this.facing, () => (this.facing = !this.facing))]),
        which,
        ...(this.facing && !this.beside ? [] : [{ kind: 'range', label: `Turn ${me.tag}`, value: Math.round(THREE.MathUtils.radToDeg(spot.yaw)), min: -180, max: 180, step: 5, set: (v: number) => ((spot.yaw = THREE.MathUtils.degToRad(v)), app.changed()), show: (v: number) => `${v}°` } as Block]),
        { kind: 'pick', label: `Right hand of ${me.tag}`, value: me.props.R ? (getProp(me.props.R as PropId)?.label ?? me.props.R) : 'Empty', step: (d) => this.give(me, things[(things.indexOf(me.props.R ?? '') + d + things.length) % things.length]), list: () => things.map((p) => ({ label: p ? (getProp(p as PropId)?.label ?? p) : 'Empty', pic: p ? `thing:${p}` : undefined, current: (me.props.R ?? '') === p, pick: () => this.give(me, p) })) },
        flip('Show a distance', this.measuring, () => (this.measuring = !this.measuring)),
        ...(this.measuring ? [choice('Measure', [-1, ...MEASURES.map((_, i) => i)], this.measure, (i) => ((this.measure = i), (this.least = { d: Infinity, t: 0 }), app.changed()), (i) => (i < 0 ? 'Whatever is nearest' : MEASURES[i].label))] : []),
      ]
      : [
        { kind: 'chips', label: `A: ${CLIP_INFO[this.lead].label}. What B does`, options: this.responses() },
        { kind: 'tiles', shape: 'square', options: this.leads() },
      ];
    return { title: 'Duo', strip: [{ label: 'What they do', current: o === 'does', pick: to('does') }, { label: 'Who they are', current: o === 'who', pick: to('who') }, { label: 'How they stand', current: o === 'placing', pick: to('placing') }], blocks };
  }
  private give(a: Actor, thing: string): void {
    a.setProps({ ...a.props, R: thing || undefined });
    this.restart();
    this.app.changed();
  }
}
