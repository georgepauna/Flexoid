// The test ground: one character walked about with the stick, among things that move it, push it and hit it.
import * as THREE from 'three';
import { BoneName, ClipMark, ClipName, CLIP_INFO, Locomotion, Solid } from '../../src';
import type { Actor } from './actor';
import type { App, View } from './app';
import { randomise } from './filter';
import { stepPreset } from './lists';
import { floorLabel, gridFloor, SKY } from './stage';
import { Ledges, Load, Tower } from './climb';
import { Doing } from './doing';
import { Footing, outOfBoxes } from './footing';
import { Others } from './others';
import { Body, Crate, Deck, Effects, Fan, Impact, noEffects, Pad, Pendulum, Platform, Sweeper, Thing, Treadmill, Turntable } from './things';
import { anyone } from './steps';
import type { Action, Block, Page, Tool } from './ui';

/** The bones a blow can land on, and the room each takes (metres on a 1.75 m figure). */
const PROBES: [BoneName, number][] = [['Head', 0.13], ['Chest', 0.19], ['Hips', 0.17], ['LeftHand', 0.07], ['RightHand', 0.07], ['LeftLowerLeg', 0.11], ['RightLowerLeg', 0.11], ['LeftFoot', 0.08], ['RightFoot', 0.08]];
/** What the feet take in one stride without a jump, up and down. */
const STEP = 0.36;
const _shin = new THREE.Vector3();
const EDGE = 34;
/** What an outfit may keep: taken out, put back, and gone about with. */
const DRAWS: [ClipName, ClipName, ClipName?][] = [
  ['DrawSword', 'SheatheSword', 'CarryBlade'], ['DrawDaggers', 'SheatheDaggers'], ['DrawDagger', 'SheatheDagger', 'CarryBlade'], ['DrawAxe', 'StowAxe', 'CarryBlade'], ['DrawBack', 'SheatheBack', 'CarryBlade'],
  ['DrawStaff', 'StowStaff', 'CarryStaff'], ['DrawCrossbow', 'StowCrossbow', 'CarryCrossbow'], ['DrawShield', 'StowShield', 'CarryShield'], ['DrawPistol', 'HolsterPistol'],
];
const turnTo = (from: number, to: number, by: number) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + THREE.MathUtils.clamp(d, -by, by);
};

type State = 'free' | 'jump' | 'fall' | 'land' | 'hit' | 'down' | 'up';

export class World implements View {
  name = 'world';
  label = 'World';
  icon = 'world' as const;
  place = 'play' as const;
  walks = true;
  fold = 'shut' as const;
  private open: 'who' | 'way' | 'things' = 'way';
  private root = new THREE.Group();
  private marks = new THREE.Group();
  private things: Thing[] = [];
  private fan = new Fan(5, 3, 0);
  private mill = new Treadmill(-5, 6);
  private ball = new Pendulum(0, 11);
  private bars = new Sweeper(-9, -4);
  private slab = new Platform(new THREE.Vector3(4, 0, -5), new THREE.Vector3(10, 0, -5));
  private disc = new Turntable(0, -7);
  private raft = new Deck(10, 14);
  private crate = new Crate(-2, 2.5);
  private tower = new Tower(-11, 11);
  private ledges = new Ledges(8, -12);
  private loads = [new Load('tin', 1.6, -2.4, 0.22, 0.26, 0.22, 3, 'tin'), new Load('pail', 2.4, -2.4, 0.3, 0.32, 0.3, 9, 'pail'), new Load('box', 3.4, -2.4, 0.46, 0.36, 0.36, 12), new Load('big box', 4.6, -2.4, 0.75, 0.62, 0.5, 9), new Load('sack', 5.8, -2.4, 0.5, 0.3, 0.34, 28, 'sack'), new Load('heavy crate', 7, -2.4, 0.52, 0.48, 0.44, 40)];
  /** What it does with the ground, the stairs, the ladder, the ledges and the loads. */
  private others: Others;
  private does = new Doing(() => this.actor, () => this.things, (x, z) => this.floorAt(x, z), (text) => this.app.hud.tick(text, 'note'));
  /** For a look at it without a pad: the stick held where this says. */
  auto: { lx: number; ly: number } | null = null;
  private t = 0;

  // the one who walks
  private body: Body = { pos: new THREE.Vector3(), radius: 0.28, height: 1.75, grounded: true, probes: PROBES.map(([name, r]) => ({ name, p: new THREE.Vector3(), r })) };
  private yaw = 0;
  private speed = 0;
  private vy = 0;
  private air = 0;
  private fellFrom = 0;
  /** Its balance, and the rag doll it is when that is lost. */
  private foot = new Footing(() => this.actor, { ground: (x, z, from) => this.under(x, z, from) }, () => this.solids(this.body));
  /** What the wind and the blows have added to the walk, dying away. */
  private drift = new THREE.Vector3();
  private phase: State = 'free';
  private gait: ClipName | '' = '';
  private leapt = false;
  /** The legs: every speed from a stroll to a sprint in step, and the jumps and rolls taken out of them. */
  private go: Locomotion | null = null;
  private crouch = false;
  private sprint = false;
  /** Whether the fastest of it opens into leaps, and how high a jump is (metres; 0: as high as its gait leaps by itself). */
  private leaps = true;
  private high = 0;
  private pushing = 0;
  private armed: (typeof DRAWS)[number] | null = null;
  private fx: Effects = noEffects();
  private pace = 0;
  private show = false;
  private arrows = { carry: new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, '#3d8bff'), push: new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, '#59e0ff'), go: new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, '#f2c230') };
  private dots: THREE.Mesh[] = [];
  private tube: THREE.LineSegments;
  private blows: { arrow: THREE.ArrowHelper; left: number }[] = [];

  constructor(private app: App) {
    this.others = new Others(app, () => this.things, (x, z) => this.floorAt(x, z), () => this.crate.pos, (but) => this.solids(but));
    const pads = [
      new Pad(3.2, 2.2, 'fan', () => this.fan.on, () => this.flip(this.fan)),
      new Pad(-3.4, 3.4, 'belt speed', () => this.mill.on, () => this.beltSpeed()),
      new Pad(-2.6, 9.4, 'ball', () => this.ball.on, () => this.flip(this.ball)),
      new Pad(-5.2, -1.6, 'bars', () => this.bars.on, () => this.flip(this.bars)),
    ];
    this.things = [this.mill, this.fan, this.ball, this.bars, this.slab, this.disc, this.raft, this.crate, this.tower, this.ledges, ...this.loads, ...pads];
    this.root.add(gridFloor(80), floorLabel('start', 0, -0.9, 0.4), floorLabel('platform', 7, -3.3), floorLabel('crate', -2, 1.6, 0.4), floorLabel('to carry', 4.3, -1.5, 0.4), this.marks);
    this.marks.userData.noInk = true;
    this.marks.visible = false;
    for (const t of this.things) {
      this.root.add(t.object);
      if (t.debug) this.marks.add(t.debug);
    }
    for (const a of Object.values(this.arrows)) this.marks.add(a);
    const dot = new THREE.SphereGeometry(1, 10, 8), dotMat = new THREE.MeshBasicMaterial({ color: '#ff5a4a', wireframe: true });
    for (const [, r] of PROBES) {
      const m = new THREE.Mesh(dot, dotMat);
      m.scale.setScalar(r);
      this.dots.push(m);
      this.marks.add(m);
    }
    this.tube = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(1, 1, 1, 16).translate(0, 0.5, 0)), new THREE.LineBasicMaterial({ color: '#f2c230' }));
    this.marks.add(this.tube);
  }

  private get actor(): Actor {
    return this.app.actor();
  }
  private flip(t: Thing): void {
    t.on = !t.on;
    this.app.hud.tick(`${t.name} ${t.on ? 'on' : 'off'}`, 'note');
    this.app.changed();
  }
  /** The pad by the belt: a walk, a run, the other way, stopped. */
  private beltSpeed(): void {
    const speeds = [1.28, 3.5, -1.28, 0], i = (speeds.indexOf(this.mill.on ? this.mill.speed : 0) + 1) % speeds.length;
    this.mill.on = speeds[i] !== 0;
    if (this.mill.on) this.mill.speed = speeds[i];
    this.app.hud.tick(`belt ${speeds[i]} m/s`, 'note');
    this.app.changed();
  }

  enter(): void {
    const { stage, input } = this.app, a = this.actor;
    stage.scene.add(this.root);
    stage.scene.fog = new THREE.Fog(SKY, 30, 75);
    stage.scaleTo(1);
    Object.assign(stage.key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11 });
    stage.key.shadow.camera.updateProjectionMatrix();
    stage.inset = { top: 44, bottom: 0 };
    this.root.add(a.root);
    this.others.enter(this.root);
    a.rest = null;
    a.gesture(null);
    this.phase = 'free';
    this.gait = '';
    this.armed = null;
    stage.minDist = 2;
    stage.maxDist = 26;
    stage.place(this.yaw + Math.PI, 0.24, 7, this.body.pos.clone().setY(this.body.pos.y + a.height * 0.6), true);
    input.thumb = true;
  }
  leave(): void {
    const { stage, input } = this.app, a = this.actor;
    stage.scene.remove(this.root);
    stage.scene.fog = null;
    stage.inset = { top: 0, bottom: 0 };
    stage.scaleTo(1);
    this.root.remove(a.root);
    this.others.leave();
    a.root.position.set(0, 0, 0);
    a.root.rotation.set(0, 0, 0);
    a.gesture(null);
    a.rest = 'Idle';
    a.play('Idle');
    input.thumb = false;
  }

  private home(): void {
    this.body.pos.set(0, 0, 0);
    this.yaw = this.speed = this.vy = 0;
    this.drift.set(0, 0, 0);
    this.does.struck();
    this.does.reset();
    this.foot.reset();
    this.foot.moved();
    this.free();
  }
  private free(): void {
    this.phase = 'free';
    this.gait = '';
    this.go?.reset();
  }
  private legs(): Locomotion {
    const a = this.actor;
    if (!this.go || this.goFor !== a.flex) (this.go = new Locomotion(a.flex, { play: (name, opts) => a.play(name, opts) })), (this.goFor = a.flex);
    return this.go;
  }
  private goFor: unknown = null;

  /** What a body that is down can lie against: the loads on the ground, and whoever stands. */
  private solids(but: Body): Solid[] {
    const out: Solid[] = this.loads.filter((l) => !l.carried).map((l) => ({ at: l.object.position.clone().setY(l.object.position.y - l.size.y / 2), size: l.size, yaw: l.object.rotation.y }));
    if (but !== this.body && !this.foot.limp) out.push({ at: this.body.pos, radius: this.body.radius * 0.8, height: this.body.height });
    return out.concat(this.others.standing(but));
  }
  /** The ground for a body that lies: what stands more than a step above it is a wall to it. */
  private under(x: number, z: number, from?: number): number {
    const h = this.floorAt(x, z);
    return from !== undefined && h > from + STEP ? 0 : h;
  }
  private floorAt(x: number, z: number): number {
    let h = 0;
    for (const t of this.things) if (t.floor) h = Math.max(h, t.floor(x, z));
    return h;
  }

  // ---- what the pad asks -------------------------------------------------------------

  private jump(): void {
    if (this.phase !== 'free' || !this.body.grounded || this.pushing > 0 || this.does.busy || this.does.carrying) return;
    this.crouch = false;
    this.legs().jump(this.high ? (this.high * this.actor.height) / 1.75 : undefined);
  }
  /** Over the shoulders and up again, without stopping. */
  private roll(): void {
    if (this.phase !== 'free' || !this.body.grounded || this.speed < 1 || this.does.busy || this.does.carrying) return;
    this.crouch = false;
    this.legs().roll();
  }
  /** A gesture's arms over whatever the legs are doing. */
  private wave(name: ClipName): void {
    if (this.phase === 'free') this.actor.gesture(this.actor.flex.gesturing === name ? null : name);
  }
  /** What the outfit keeps comes out, and goes back: a sword, a blade on the back, a pistol, whichever it has first. */
  private draw(): void {
    if (this.phase !== 'free') return;
    const f = this.actor.flex;
    if (this.armed) {
      f.gesture(this.armed[1]);
      this.armed = null;
      return;
    }
    const pair = DRAWS.find(([take]) => (f.getClip(take).userData.carry as { given?: boolean; point: string } | undefined)?.given && f.carry[(f.getClip(take).userData.carry as { point: keyof typeof f.carry }).point]);
    if (pair) {
      f.gesture(pair[0]);
      this.armed = pair;
    } else {
      this.app.hud.toast('This outfit keeps nothing to draw');
      this.wave('Point');
    }
  }

  /** Footfalls are not told: a walk would be nothing else. */
  hears(mark: ClipMark): boolean {
    return mark.kind !== 'step';
  }
  onMark(_mark: ClipMark): void {}

  /** A blow: it is noted, shown, and taken as its weight and the place it lands make of it. `mass`: of what struck, the world's own if left out. */
  private struck(imp: Impact, mass = Infinity): void {
    const { hud } = this.app, a = this.actor;
    hud.tick(`${imp.by} → ${imp.probe.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}  ${imp.speed.toFixed(1)} m/s`, 'hit');
    const arrow = new THREE.ArrowHelper(imp.dir, imp.at.clone().addScaledVector(imp.dir, -0.25 * imp.speed), 0.25 * imp.speed, '#ff3a2a', 0.18, 0.12);
    arrow.userData.noInk = true;
    this.root.add(arrow);
    this.blows.push({ arrow, left: 1.6 });
    if (this.phase === 'down' || this.phase === 'up') return;
    // set for it standing still, less so in its stride, not at all in the air
    const up = this.foot.hit({ bone: imp.probe as BoneName, at: imp.at, blow: { dir: imp.dir, speed: imp.speed, mass } }, this.air > 0 ? 0 : this.speed > 0.5 ? 0.4 : 1, this.yaw);
    // taken standing: the trunk gives and comes back, nothing else changes
    if (!up || up.kind === 'lean') return;
    this.speed = 0;
    this.armed = null;
    this.does.struck();
    a.gesture(null);
    this.go?.reset();
    this.phase = up.kind === 'fall' ? 'down' : 'hit';
    this.gait = up.kind === 'step' ? up.clip : '';
  }

  private ended(clip: ClipName): void {
    if (clip === 'GetUp' || clip === 'GetUpFront') (this.foot.up(), this.free());
    else if (clip === 'Hit' || clip === 'HitHead' || clip === 'HitGut' || clip === 'Stagger' || clip === 'Stumble' || clip === 'StaggerSide' || clip === 'Land') this.free();
  }

  // ---- the frame ---------------------------------------------------------------------

  update(_dt: number, sim: number): void {
    const { input, stage } = this.app, a = this.actor, b = this.body, K = a.height / 1.75;
    a.onEnd = (clip) => this.ended(clip);
    b.height = a.height;
    b.radius = 0.28 * K;
    this.t += sim;
    for (const t of this.things) t.update(this.t, sim);

    // what the world does to the body where it is, and to the crate
    const fx = (this.fx = noEffects());
    if (sim > 0) {
      for (const t of this.things) t.affect?.(b, fx, sim);
      const cfx = noEffects();
      for (const t of this.things) if (!(t instanceof Pad) && t !== this.crate) t.affect?.(this.crate.body, cfx, sim);
      const c = this.crate;
      c.vel.addScaledVector(cfx.push, 0.4 * sim).multiplyScalar(Math.exp(-5 * sim));
      c.pos.addScaledVector(cfx.carry, sim).addScaledVector(c.vel, sim);
      c.pos.y = 0;
      for (const t of this.things) if (t.floor && t !== this.crate) c.pos.y = Math.max(c.pos.y, t.floor(c.pos.x, c.pos.z));
    }
    for (const imp of fx.impacts) this.struck(imp);
    // a wind is leaned into (it is the drift that moves the body); what a blow gave and has not been caught carries it along
    this.foot.balance.shove(fx.push, -0.3 * sim);
    const { carry, stepped } = this.foot.update(sim);
    if (stepped && this.phase === 'free' && !this.does.busy) {
      this.phase = 'hit';
      this.gait = 'Stagger';
      this.speed = 0;
      this.go?.reset();
      a.play('Stagger', { fade: 0.1 });
    }

    // what the stick asks, in the camera's frame
    const cy = stage.now.yaw, lx = this.auto?.lx ?? input.lx, ly = this.auto?.ly ?? input.ly;
    const wx = Math.cos(cy) * lx + Math.sin(cy) * ly, wz = -Math.sin(cy) * lx + Math.cos(cy) * ly;
    // on a ladder or a ledge it is where the climb has it: the stick only says up or down
    if (this.does.before(sim, this.phase === 'free' ? -ly : 0)) {
      b.pos.copy(this.does.at);
      this.yaw = this.does.yaw;
      this.speed = this.air = this.vy = 0;
      this.gait = '';
      b.grounded = true;
      this.after(sim);
      return;
    }
    const mag = Math.min(1, Math.hypot(wx, wz));
    let want = 0;
    let quick = false;
    if (this.phase === 'free') {
      const go = this.legs(), top = go.speedOf(!this.sprint ? 'Run' : this.leaps ? 'Soaring' : 'Sprint');
      go.top = this.leaps ? 'leaps' : 'sprint';
      let gait: ClipName | '' = '', scale = 1;
      if (go.busy || this.does.busy || this.does.carrying) gait = '';
      else if (this.pushing > 0 && mag > 0.1) gait = 'Push';
      else if (this.crouch) (gait = mag > 0.1 ? 'Sneak' : 'Crouch'), (scale = mag > 0.1 ? THREE.MathUtils.clamp(mag / 0.6, 0.6, 1.4) : 1);
      if (gait) {
        // not the legs' own: a push, a crouch
        if (gait !== this.gait) {
          a.play(gait, { fade: 0.22 });
          go.reset();
        }
        this.gait = gait;
        if (a.playing) a.playing.timeScale = scale;
        want = (CLIP_INFO[gait].speed ?? 0) * K * scale;
      } else {
        // the stick is the speed: a stroll at a touch, the top of the run (or the sprint) at the rim
        // (picking a thing up or putting it down, the legs are that clip's)
        want = this.does.busy ? (go.reset(), 0) : go.update(sim, this.does.asks(go, this.others.ask(mag > 0.1 ? Math.max(go.speedOf('Walk') * 0.5, top * mag ** 1.5) : 0), b.pos));
        this.gait = go.clip;
        this.leapt = go.airborne;
        quick = true;
      }
      if (mag > 0.1 && !(go.busy && go.speed === 0) && !this.does.busy) this.yaw = turnTo(this.yaw, Math.atan2(wx, wz), (go.airborne ? 2 : 9) * sim);
    }
    // the legs' own speed is what the feet are drawn for: the body is held to it closely, or they would slide
    this.speed += (want - this.speed) * (1 - Math.exp(-sim * (quick ? 30 : want > this.speed ? 7 : 11)));
    this.pushing = Math.max(0, this.pushing - sim);

    // the way: its own legs, the ground's motion, the wind, and what a blow has given it
    this.drift.addScaledVector(fx.push, sim).multiplyScalar(Math.exp(-2.6 * sim));
    this.yaw += fx.spin * sim;
    const from = b.pos.clone();
    // the others: kept out of each other and of this one, and a bump at a run is a blow like any
    const met = this.others.meet(sim, b, this.yaw, this.speed, this.phase === 'down');
    this.yaw += this.others.pivot;
    for (const e of this.others.told) {
      if (e.kind !== 'bump' || this.phase === 'down' || this.phase === 'up') continue;
      const blow = e.contact.blow!;
      if (blow.speed > 1.6) this.struck({ at: e.at, dir: blow.dir, speed: blow.speed, probe: e.contact.bone, by: String(e.with.who) }, blow.mass);
      // walked into: given to and no more
      else this.foot.balance.hit({ ...e.contact, blow: { ...blow, speed: blow.speed * 0.5 } }, 1);
    }
    this.move((Math.sin(this.yaw) * this.speed + fx.carry.x + this.drift.x + carry.x) * sim + met.x, (Math.cos(this.yaw) * this.speed + fx.carry.z + this.drift.z + carry.z) * sim + met.z);
    if (sim > 0) this.pace += (b.pos.distanceTo(from) / sim - this.pace) * 0.2;

    // up and down: the ground is followed over a step's height, past that it is a fall
    const ground = this.does.slope(b.pos, this.floorAt(b.pos.x, b.pos.z));
    if (b.pos.y - ground > (this.air > 0 ? 0.01 : STEP)) {
      if (this.air === 0) this.fellFrom = b.pos.y;
      this.air += sim;
      this.vy -= 9.81 * sim;
      b.pos.y = Math.max(ground, b.pos.y + this.vy * sim);
      if (this.air > 0.1 && this.phase === 'free') {
        this.phase = 'fall';
        this.gait = 'Fall';
        a.play('Fall', { fade: 0.15 });
      }
    } else {
      if (this.air > 0 && this.phase === 'fall') {
        // come down at a run, a fall is rolled out of; standing, it is taken in the knees; from too high it is neither
        const how = this.foot.land(this.fellFrom - ground, this.speed, new THREE.Vector3(Math.sin(this.yaw) * this.speed, this.vy * 0.35, Math.cos(this.yaw) * this.speed));
        if (how === 'roll') (this.free(), this.legs().roll());
        else if (how === 'knees') {
          this.phase = 'land';
          this.gait = 'Land';
          this.speed = 0;
          a.play('Land', { fade: 0.06 });
        } else if (how === 'down') {
          this.phase = 'down';
          this.gait = '';
          this.speed = 0;
          this.does.struck();
          this.go?.reset();
          this.app.hud.tick(`fell ${(this.fellFrom - ground).toFixed(1)} m`, 'hit');
        } else this.free();
      }
      this.air = this.vy = 0;
      b.pos.y += (ground - b.pos.y) * Math.min(1, 16 * sim);
    }
    b.grounded = this.air === 0 && !(this.phase === 'free' && this.leapt);
    this.after(sim);
  }

  /** The character where the frame has put it, its feet and hands onto what they are on, and what follows from where it is. */
  private after(sim: number): void {
    const { stage } = this.app, a = this.actor, b = this.body, K = a.height / 1.75;
    // (lying, it is where the doll has it)
    if (!this.foot.limp) (a.root.position.copy(b.pos), (a.root.position.y += this.phase === 'free' ? (this.go?.rise ?? 0) : 0), (a.root.rotation.y = this.yaw));
    // what was drawn is carried as such a thing is, whenever the arms have nothing else to do
    if (this.armed?.[2] && this.phase === 'free' && !a.flex.gesturing && !this.does.busy && !this.does.carrying) a.flex.gesture(this.armed[2]);
    a.update(sim);
    this.does.tilt = this.foot.tilt(this.yaw);
    // a climb that is over leaves it standing where it ends
    if (this.does.after(sim, this.phase === 'free' && this.leapt)) (b.pos.copy(this.does.at), a.root.position.copy(b.pos), this.free());
    // down: the doll has the body until it has lain long enough, and it gets up from how it lies
    const rise = this.foot.after(sim);
    if (rise) (b.pos.copy(rise.at), (this.yaw = rise.yaw), (this.phase = 'up'), (this.gait = rise.clip));
    else if (this.foot.limp) (this.foot.hips(_shin), b.pos.set(_shin.x, this.floorAt(_shin.x, _shin.z), _shin.z));
    this.foot.drape(sim, this.fx.push);
    this.others.after(sim, a, b, this.yaw, this.show);
    a.root.updateMatrixWorld(true);
    PROBES.forEach(([name, r], i) => {
      a.bone(name, b.probes[i].p);
      // a lower leg is hit along the shin, not at the knee where its bone starts
      if (name.endsWith('LowerLeg')) b.probes[i].p.lerp(a.bone(name.replace('LowerLeg', 'Foot') as BoneName, _shin), 0.5);
      b.probes[i].r = r * K;
    });
    stage.goal.target.set(b.pos.x, b.pos.y + a.height * 0.6, b.pos.z);
    this.mark(sim);
  }

  /** A step over the ground: stopped by what is too high to step onto, and pushing the crate ahead. */
  private move(dx: number, dz: number): void {
    const p = this.body.pos, r = this.body.radius;
    const ok = (x: number, z: number) => this.floorAt(x, z) <= p.y + STEP && Math.abs(x) < EDGE && Math.abs(z) < EDGE;
    if (ok(p.x + dx, p.z + dz)) (p.x += dx), (p.z += dz);
    else if (ok(p.x + dx, p.z)) p.x += dx;
    else if (ok(p.x, p.z + dz)) p.z += dz;
    if (this.phase !== 'down' && !this.does.busy) outOfBoxes(p, this.solids(this.body), 0.03);
    const c = this.crate, h = c.size / 2;
    if (p.y > c.pos.y + c.size - 0.1) return;
    const nx = THREE.MathUtils.clamp(p.x, c.pos.x - h, c.pos.x + h), nz = THREE.MathUtils.clamp(p.z, c.pos.z - h, c.pos.z + h);
    let ox = p.x - nx, oz = p.z - nz;
    const d = Math.hypot(ox, oz);
    if (d >= r) return;
    if (d < 1e-5) (ox = Math.sin(this.yaw)), (oz = Math.cos(this.yaw));
    else (ox /= d), (oz /= d);
    // the crate gives way along the side it is pushed on, and the one who pushes is slowed to a push
    const over = r - d;
    if (Math.abs(ox) > Math.abs(oz)) c.pos.x -= Math.sign(ox) * over;
    else c.pos.z -= Math.sign(oz) * over;
    this.pushing = 0.2;
    this.speed = Math.min(this.speed, (CLIP_INFO.Push.speed ?? 0.7) * (this.body.height / 1.75));
  }

  /** What cannot be seen, drawn: the room the body takes, where it can be hit, and what moves it. */
  private mark(sim: number): void {
    for (const blow of this.blows) if ((blow.left -= sim) <= 0) this.root.remove(blow.arrow);
    this.blows = this.blows.filter((x) => x.left > 0);
    this.marks.visible = this.show;
    if (!this.show) return;
    const b = this.body, mid = b.pos.clone().setY(b.pos.y + b.height * 0.5);
    this.dots.forEach((d, i) => (d.position.copy(b.probes[i].p), d.scale.setScalar(b.probes[i].r)));
    this.tube.position.copy(b.pos);
    this.tube.scale.set(b.radius, b.height, b.radius);
    const set = (arrow: THREE.ArrowHelper, v: THREE.Vector3, scale: number, y: number) => {
      const len = v.length() * scale;
      arrow.visible = len > 0.03;
      if (!arrow.visible) return;
      arrow.position.copy(mid).setY(b.pos.y + y);
      arrow.setDirection(v.clone().normalize());
      arrow.setLength(len, Math.min(0.2, len * 0.4), 0.1);
    };
    set(this.arrows.carry, this.fx.carry, 0.6, 0.05);
    set(this.arrows.push, this.fx.push, 0.15, b.height * 0.55);
    set(this.arrows.go, new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(this.speed), 0.6, b.height * 0.3);
  }

  who(): string {
    const a = this.actor;
    return `${a.preset ?? 'custom'}  ·  ${this.gait || 'Idle'} ${this.pace.toFixed(1)} m/s${this.fx.on.length ? '  ·  ' + this.fx.on.join(', ') : ''}${this.does.who() ? '  ·  ' + this.does.who() : ''}`;
  }

  actions(): Action[] {
    const a = this.actor;
    return [
      { keys: ['a'], label: 'Jump', run: () => this.jump() },
      { keys: ['b'], label: this.speed > 1 ? 'Roll' : 'Crouch', run: () => (this.speed > 1 ? this.roll() : (this.crouch = !this.crouch)), on: this.crouch },
      this.use() ?? { keys: ['x'], label: this.armed ? 'Put away' : 'Draw', run: () => this.draw(), on: !!this.armed },
      { keys: ['y'], label: 'Sprint', run: () => (this.sprint = !this.sprint), on: this.sprint },
      { keys: ['up'], label: 'Salute', run: () => this.wave('Salute') },
      { keys: ['left'], label: 'Point', run: () => this.wave('Point') },
      { keys: ['right'], label: 'Thumbs up', run: () => this.wave('ThumbsUp') },
      { keys: ['down'], label: 'Wave', run: () => this.wave('Wave'), on: a.flex.gesturing === 'Wave' },
      { keys: ['l1', 'r1'], label: 'Preset', repeat: true, run: (d) => (stepPreset(a, d), (this.armed = null)) },
      { keys: ['l3'], label: 'To the start', run: () => this.home() },
      { keys: ['r3'], label: 'Forces', run: () => (this.show = !this.show), on: this.show },
      { pad: 'L stick', label: 'Walk, run' },
      { pad: 'R stick', label: 'Camera' },
    ];
  }

  /** What the button does where it stands: a ladder, a ledge, a thing to pick up, or the thing carried put down. */
  private use(): Action | null {
    if (this.phase !== 'free' || !this.body.grounded) return null;
    const offer = this.does.offer(this.body.pos, this.yaw, (pos, yaw) => (this.body.pos.copy(pos), (this.yaw = yaw), (this.speed = 0)));
    return offer && { keys: ['x'], label: offer.label, run: offer.run };
  }

  /** The buttons under the right thumb where there is no pad: what is done most is biggest. */
  glass(): Action[] {
    const of = this.actions(), by = (k: string) => of.find((a) => a.keys?.[0] === k)!;
    return [by('y'), by('x'), by('b'), by('a'), by('down'), by('up')];
  }
  tools(): Tool[] {
    return [
      { icon: 'dice', label: 'Surprise me', run: () => randomise(this.actor) },
      { icon: 'again', label: 'To the start', run: () => this.home() },
    ];
  }

  page(): Page {
    const app = this.app, o = this.open, to = (x: typeof o) => () => void (this.open = x);
    const flip = (label: string, on: boolean, run: () => void, note?: string): Block => ({ kind: 'toggle', label, note, on, flip: () => (run(), app.changed()) });
    const thing = (label: string, t: Thing, note?: string) => flip(label, t.on, () => this.flip(t), note);
    const blocks: Block[] =
      o === 'who' ? anyone(app, this.actor)
      : o === 'things' ? [
        thing('Fan', this.fan, 'A wind to lean into'),
        { kind: 'range', label: 'Wind', value: this.fan.strength, min: 0, max: 24, step: 1, set: (v) => ((this.fan.strength = v), app.changed()) },
        thing('Treadmill', this.mill),
        { kind: 'range', label: 'Belt speed', value: this.mill.speed, min: -3, max: 6, step: 0.25, set: (v) => ((this.mill.speed = v), app.changed()), show: (v) => `${v.toFixed(2)} m/s` },
        thing('Swinging ball', this.ball, 'Knocks over whoever stands in its way'),
        thing('Bars that go round', this.bars),
        thing('Moving platform', this.slab),
        thing('Turntable', this.disc),
        { kind: 'do', label: 'Bring the crate back', run: () => this.crate.pos.set(-2, 0, 2.5) },
      ]
      : [
        { kind: 'note', label: 'Walk with the left thumb on the picture, look about with the right. Stairs, a ladder, ledges, loads to carry and people to bump into are all around.' },
        { kind: 'range', label: 'Jump height', value: this.high, min: 0, max: 1.5, step: 0.05, set: (v) => ((this.high = v), app.changed()), show: (v) => (v ? `${v.toFixed(2)} m` : 'its own') },
        flip('Sprint opens into leaps', this.leaps, () => (this.leaps = !this.leaps)),
        flip('Feet held to the ground', this.does.planted, () => (this.does.planted = !this.does.planted)),
        flip('Other flexoids', this.others.on, () => this.others.set(!this.others.on), 'They walk about, make way and answer'),
        flip('Show the forces', this.show, () => (this.show = !this.show), 'What pushes, carries and can be hit'),
        flip('Show the room they keep', this.others.room, () => (this.others.room = !this.others.room)),
        { kind: 'do', label: 'Back to the start', run: () => this.home() },
      ];
    return { title: 'World', strip: [{ label: 'The ground', current: o === 'way', pick: to('way') }, { label: 'Things', current: o === 'things', pick: to('things') }, { label: 'Who walks', current: o === 'who', pick: to('who') }], blocks };
  }
}
