// Two characters on one clock, placed against each other, with the distance between chosen points of them read out:
// the bench for what two people do together.
import * as THREE from 'three';
import { BoneName, ClipMark, ClipName, CLIP_INFO, reachEnd, reachTo } from '../../src';
import { PROPS } from '../props';
import type { Actor } from './actor';
import type { App, View } from './app';
import { choice, clipItem, presetItem, randomise, stepClip, stepPreset } from './lists';
import { gridFloor } from './stage';
import { Action, el, Item, Menu } from './ui';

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
/** Clips to put against each other, how far apart, and how long B waits. */
const PAIRS: [string, ClipName, ClipName, number, number][] = [
  ['Handshake', 'Handshake', 'Handshake', 0.75, 0],
  ['High five', 'HighFive', 'HighFive', 0.85, 0],
  ['Punch and hit', 'Punch', 'Hit', 0.8, 0.3],
  ['Kick and knockdown', 'Kick', 'Knockdown', 1.05, 0.4],
  ['Give and catch', 'Give', 'Catch', 0.95, 0.6],
  ['Attack and block', 'Attack', 'Block', 1.1, 0],
  ['Talk and nod', 'Talk', 'Nod', 1.1, 1],
];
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
  private root = new THREE.Group();
  private ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.46, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f2c230', toneMapped: false }));
  private line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: '#15181c', depthTest: false }));
  private tag = el('div', 'tag');
  private place = [{ pos: new THREE.Vector3(-0.45, 0, 0), yaw: Math.PI / 2 }, { pos: new THREE.Vector3(0.45, 0, 0), yaw: -Math.PI / 2 }];
  private facing = true;
  private loop = true;
  /** Seconds B waits after A starts. */
  private delay = 0;
  private hold = [0, 0];
  private again = 0;
  private done = [false, false];
  /** Which measure; -1: whichever limb of one is nearest to the other. */
  private measure = -1;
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
    return this.place[0].pos.distanceTo(this.place[1].pos);
  }
  /** The two moved along the line between them until they are this far apart. */
  private setGap(d: number): void {
    const [a, b] = this.place, mid = a.pos.clone().add(b.pos).multiplyScalar(0.5);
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
    stage.minDist = 0.6;
    stage.maxDist = 16;
    this.restart();
    this.frame(true);
  }
  leave(): void {
    this.app.stage.scene.remove(this.root);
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
    const mid = this.place[0].pos.clone().add(this.place[1].pos).multiplyScalar(0.5).setY(h * 0.5);
    stage.place(snap ? 0 : stage.goal.yaw, 0.12, h * 2.5 + this.gap, mid, snap);
  }

  /** Both from the start of their clips, B after its wait. */
  private restart(): void {
    const [a, b] = this.actors;
    this.giveBack();
    a.replay();
    b.replay();
    this.hold = [0, this.delay];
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
  private pair(i: number): void {
    const [, ca, cb, gap, delay] = PAIRS[i], [a, b] = this.actors;
    a.clip = ca;
    b.clip = cb;
    this.delay = delay;
    this.setGap((gap * (a.height + b.height)) / 3.5);
    this.restart();
    this.frame();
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
    if (best && near(best.d) > 0) {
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
      for (const m of plan) {
        if (!m.strike || me.flex.holding(m.hand)) continue;
        me.grip(m.hand, p);
        let least = Infinity;
        const c = new THREE.Vector3(), to = new THREE.Vector3();
        for (const [point, r] of TARGETS) {
          at(other, point, c);
          const R = (r * other.height) / 1.75, d = c.distanceTo(p) - R;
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
      let best = '', least = Infinity;
      const p = new THREE.Vector3();
      for (const [point, r] of TARGETS) {
        const d = at(other, point, p).distanceTo(from) - (r * other.height) / 1.75;
        if (d < least) (least = d), (best = NAMES[point] ?? point);
      }
      const lands = least <= 0.04;
      hud.tick(`${who.tag} → ${other.tag} ${best}: ${lands ? 'lands' : cm(least) + ' short'}`, lands ? 'hit' : 'note');
    } else if (hand && hand === this.clasp[k] && (mark.kind === 'reach' || mark.kind === 'release')) {
      const theirs = this.clasp[1 - k]!, d = who.grip(hand).distanceTo(other.grip(theirs));
      const thing = mark.kind === 'release' || !CLIP_INFO[who.clip].marks?.some((m) => m.kind === 'release') ? who.flex.holding(hand) : null;
      if (thing && d < 0.08 && !other.flex.holding(theirs) && !this.handed) {
        who.flex.release(hand);
        other.flex.hold(thing, theirs);
        this.handed = { to: other, hand: theirs };
        hud.tick(`${who.tag} hands it to ${other.tag}`, 'hit');
      } else if (mark.kind === 'reach' && k === 0) hud.tick(d < 0.04 ? 'hands meet' : `hands ${cm(d)} apart`, d < 0.04 ? 'hit' : 'note');
    }
  }

  update(dt: number, sim: number): void {
    const { input, stage, hud } = this.app, [a, b] = this.actors, i = this.app.active, me = this.place[i];
    // the stick moves the one that has the pad, over the floor as the camera sees it
    const cy = stage.now.yaw, v = 0.9 * dt;
    me.pos.x += (Math.cos(cy) * input.lx + Math.sin(cy) * input.ly) * v;
    me.pos.z += (-Math.sin(cy) * input.lx + Math.cos(cy) * input.ly) * v;
    if (this.facing && this.gap > 0.01) {
      const d = this.place[1].pos.clone().sub(this.place[0].pos);
      this.place[0].yaw = Math.atan2(d.x, d.z);
      this.place[1].yaw = this.place[0].yaw + Math.PI;
    }
    for (const t of input.taps) {
      // a finger on a figure gives it the pad
      const near = [a, b].map((x) => stage.project(x.bone('Chest'))).map((s) => (s ? Math.hypot(s.x - t.x, s.y - t.y) : Infinity));
      const k = near[0] < near[1] ? 0 : 1;
      if (near[k] < 110 && k !== i) (this.app.active = k), this.app.changed();
    }
    [a, b].forEach((x, k) => {
      x.root.position.copy(this.place[k].pos);
      x.root.rotation.y = this.place[k].yaw;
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
    const mid = this.place[0].pos.clone().add(this.place[1].pos).multiplyScalar(0.5);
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
    const s = stage.project(p.add(q).multiplyScalar(0.5));
    this.tag.hidden = !s;
    if (s) {
      this.tag.style.left = `${s.x}px`;
      this.tag.style.top = `${s.y - 16}px`;
      this.tag.textContent = cm(d);
    }
    this.said = `${label} ${cm(d)}  ·  least ${cm(this.least.d)} at ${this.least.t.toFixed(2)} s`;
    void hud;
  }

  who(): string {
    const [a, b] = this.actors;
    const one = (x: Actor) => `${x.tag} ${x.preset ?? 'custom'} · ${CLIP_INFO[x.clip].label} ${x.time.toFixed(2)}`;
    return `${one(a)}   |   ${one(b)}   ·   ${this.said}`;
  }

  actions(): Action[] {
    const app = this.app, me = this.actors[app.active];
    return [
      { keys: ['a'], label: app.paused ? 'Play' : 'Pause', run: () => app.pause(), on: app.paused },
      { keys: ['b'], label: `Has the pad: ${me.tag}`, run: () => ((app.active = 1 - app.active), app.changed()) },
      { keys: ['y'], label: 'Both from the start', run: () => this.restart() },
      { keys: ['x'], label: 'Random', run: () => randomise(me) },
      app.paused ? { keys: ['l1', 'r1'], label: 'Frame', repeat: true, run: (d) => this.stepFrame(d) } : { keys: ['l1', 'r1'], label: `Clip of ${me.tag}`, repeat: true, run: (d) => (stepClip(me, d), this.restart()) },
      { keys: ['left', 'right'], label: `Preset of ${me.tag}`, repeat: true, run: (d) => stepPreset(me, d) },
      { keys: ['down', 'up'], label: `Apart ${cm(this.gap)}`, repeat: true, run: (d) => this.setGap(this.gap + d * 0.02) },
      { keys: ['l3'], label: `Speed ${app.speed}×`, run: () => app.slower(), on: app.speed !== 1 },
      { keys: ['r3'], label: 'Frame both', run: () => this.frame() },
      { pad: 'L stick', label: `Move ${me.tag}` },
      { pad: 'R stick', label: 'Camera' },
    ];
  }

  menu(): Menu {
    const app = this.app, me = this.actors[app.active], spot = this.place[app.active];
    const props = ['', ...Object.keys(PROPS)];
    const items: Item[] = [
      choice('Has the pad', [0, 1], app.active, (i) => ((app.active = i), app.changed()), (i) => 'AB'[i]),
      presetItem(me, `Preset of ${me.tag}`),
      clipItem(me, `Clip of ${me.tag}`),
      choice(`Right hand of ${me.tag}`, props, me.props.R ?? '', (p) => (me.setProps({ ...me.props, R: p || undefined }), app.changed()), (p) => p || 'Empty'),
      { kind: 'do', label: 'Both from the start', run: () => this.restart() },
      { kind: 'pick', label: 'Try a pair', value: '', step: () => {}, list: () => PAIRS.map(([label], i) => ({ label, pick: () => this.pair(i) })) },
      { kind: 'head', label: 'Placing' },
      { kind: 'range', label: 'Apart', value: +this.gap.toFixed(2), min: 0.15, max: 4, step: 0.05, set: (v) => this.setGap(v), show: (v) => cm(v) },
      { kind: 'range', label: 'B waits', value: this.delay, min: 0, max: 2, step: 0.05, set: (v) => ((this.delay = v), app.changed()), show: (v) => `${v.toFixed(2)} s` },
      { kind: 'toggle', label: 'Face each other', on: this.facing, flip: () => ((this.facing = !this.facing), app.changed()) },
      ...(this.facing ? [] : [{ kind: 'range', label: `Turn ${me.tag}`, value: Math.round(THREE.MathUtils.radToDeg(spot.yaw)), min: -180, max: 180, step: 5, set: (v: number) => ((spot.yaw = THREE.MathUtils.degToRad(v)), app.changed()), show: (v: number) => `${v}°` } as Item]),
      { kind: 'toggle', label: 'Hands meet, blows land', on: this.reaching, flip: () => ((this.reaching = !this.reaching), app.changed()) },
      { kind: 'toggle', label: 'Go round together', on: this.loop, flip: () => ((this.loop = !this.loop), app.changed()) },
      choice('Measure', [-1, ...MEASURES.map((_, i) => i)], this.measure, (i) => ((this.measure = i), (this.least = { d: Infinity, t: 0 }), app.changed()), (i) => (i < 0 ? 'Whatever is nearest' : MEASURES[i].label)),
      { kind: 'do', label: `Dress ${me.tag} in the wardrobe`, run: () => app.show('wardrobe') },
      app.displayMenu(),
    ];
    return { title: 'Duo', items };
  }
}
