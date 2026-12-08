// The others in the World view: one who stands about, one who walks a round, and the room each of the three takes.
import * as THREE from 'three';
import { BoneName, ClipName, Contact, Solid, leanTrunk, Locomotion, MeetEvent, Met, Planter, PRESETS, Room, Rooms, steer, Terrain, turnChest, turnHead } from '../../src';
import { Actor } from './actor';
import { Footing, outOfBoxes } from './footing';
import type { App } from './app';
import { Body, Impact, noEffects, Pad, Thing } from './things';

const PROBES: [BoneName, number][] = [['Head', 0.13], ['Chest', 0.19], ['Hips', 0.17], ['LeftLowerLeg', 0.11], ['RightLowerLeg', 0.11]];
/** Ways of standing about, each held a while. */
const QUIET: ClipName[] = ['StandEasy', 'HandsOnHips', 'Stand', 'ArmsCrossed', 'HandsClasped', 'Wait'];
/** The walker's round: over open ground by the start, straight through where the other one stands. A pause at some. */
const ROUND: [x: number, z: number, pause?: number][] = [[0.75, 6.4, 2], [0.5, 0.6], [-2.6, -1.3, 2.5], [-3.9, 1.2], [-2.3, 5.6]];
/** How much room it leaves on each lap: clear past, a brush, clear, a slide, not looking at all. */
const CARE = [1, 0.5, 1, 0.3, 0.8, 0];
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const turnTo = (from: number, to: number, by: number) => from + THREE.MathUtils.clamp(Math.atan2(Math.sin(to - from), Math.cos(to - from)), -by, by);
const weight = (height: number) => 70 * (height / 1.75) ** 3;

class Other {
  readonly actor: Actor;
  readonly body: Body = { pos: new THREE.Vector3(), radius: 0.28, height: 1.75, grounded: true, probes: PROBES.map(([name, r]) => ({ name, p: new THREE.Vector3(), r })) };
  readonly room: Room = { at: this.body.pos, radius: 0.28, height: 1.75, going: new THREE.Vector3(), mass: 70 };
  readonly drift = new THREE.Vector3();
  /** The wind where it stands, for what it wears. */
  readonly wind = new THREE.Vector3();
  readonly foot: Footing;
  /** Its feet held where they come down, as the player's are. */
  readonly feet: Planter;
  met!: Met;
  yaw: number;
  state: 'free' | 'hit' | 'down' | 'up' = 'free';
  /** The stander: how long the way it stands has been held, and which. The walker: where on its round, and which lap. */
  held = 0;
  quiet = 0;
  next = 0;
  lap = 0;
  pause = 0;
  look = 0;
  /** Held up by someone it did not look out for: until the next mark of its round it does. */
  stuck = 0;
  wary = false;
  readonly go: Locomotion;
  /** The stander's spot, and whether it is on its way back there. */
  readonly home = new THREE.Vector3();
  homeYaw = 0;
  homing = false;
  readonly tube = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(1, 1, 1, 16).translate(0, 0.5, 0)), new THREE.LineBasicMaterial({ color: '#f2c230' }));

  constructor(readonly name: string, preset: string, readonly walks: boolean, x: number, z: number, yaw: number, terrain: Terrain, solids: (but: Body) => Solid[]) {
    const a = (this.actor = new Actor(PRESETS[preset], 2, name));
    this.foot = new Footing(() => a, terrain, () => solids(this.body));
    this.feet = new Planter(a.flex, terrain);
    a.preset = preset;
    a.rest = null;
    this.body.pos.set(x, 0, z);
    this.home.set(x, 0, z);
    this.yaw = this.homeYaw = yaw;
    a.onEnd = (clip) => {
      if (clip === 'GetUp' || clip === 'GetUpFront') (this.foot.up(), this.free());
      else if (clip === 'Hit' || clip === 'HitHead' || clip === 'HitGut' || clip === 'Stagger' || clip === 'Stumble' || clip === 'StaggerSide') this.free();
    };
    this.go = new Locomotion(a.flex, { play: (clip, opts) => a.play(clip, opts) });
    if (!walks) a.play(QUIET[0]);
  }

  free(): void {
    this.state = 'free';
    this.go.reset();
    this.homing = false;
    if (!this.walks) this.actor.play(QUIET[this.quiet], { fade: 0.3 });
  }

  /** Knocked: taken standing, staggered, or down, as its balance has it. */
  struck(c: Contact): void {
    if (this.state === 'down' || this.state === 'up') return;
    const up = this.foot.hit(c, this.walks && this.state === 'free' ? 0.4 : 1, this.yaw);
    if (!up || up.kind === 'lean') return;
    this.go?.reset();
    this.state = up.kind === 'fall' ? 'down' : 'hit';
  }

  /** Where it means to go this frame, with the others in view; gives what it asks of its legs, metres a second. */
  think(sim: number, seen: Room[], out: THREE.Vector3): number {
    out.set(0, 0, 0);
    if (this.state !== 'free') return 0;
    if (!this.walks) {
      // moved off its spot (shoved, knocked down, carried by the belt): it walks back, and turns the way it stood
      const p = this.body.pos;
      _v.set(this.home.x - p.x, 0, this.home.z - p.z);
      const far = _v.length();
      if (far > (this.homing ? 0.12 : 0.45)) {
        this.homing = true;
        steer(this.room, seen, _v.multiplyScalar(this.go.speedOf('Walk') / far), 1, 1.6, out);
        return out.length();
      }
      if (this.homing) (this.homing = false), this.go.reset(), this.actor.play(QUIET[this.quiet], { fade: 0.3 });
      // a way of standing is held a while, then another
      if ((this.held += sim) > 7) (this.held = 0), this.actor.play(QUIET[(this.quiet = (this.quiet + 1) % QUIET.length)], { fade: 0.5 });
      return 0;
    }
    if (this.pause > 0) return (this.pause -= sim), 0;
    const [x, z, pause] = ROUND[this.next], p = this.body.pos;
    _v.set(x - p.x, 0, z - p.z);
    const left = _v.length();
    if (left < 0.4) {
      this.next = (this.next + 1) % ROUND.length;
      if (!this.next) this.lap++;
      this.pause = pause ?? 0;
      this.wary = false;
      return 0;
    }
    // every third lap at a jog
    const pace = this.go.speedOf(this.lap % 3 === 2 ? 'Jog' : 'Walk');
    if (this.met.slow < 0.5 ? (this.stuck += sim) > 0.5 : ((this.stuck = 0), false)) this.wary = true;
    steer(this.room, seen, _v.multiplyScalar(pace / left), this.wary ? 1 : CARE[this.lap % CARE.length], 1.6, out);
    return out.length();
  }
}

export class Others {
  on = true;
  /** The room each takes, drawn. */
  room = false;
  readonly rooms = new Rooms();
  /** What the player met this frame: for whatever answers a blow. */
  told: MeetEvent[] = [];
  /** How much of its speed the player keeps (a slide, a bump). */
  slow = 1;
  private list: Other[] = [];
  private mine: Room = { at: new THREE.Vector3(), radius: 0.28, height: 1.75, going: new THREE.Vector3(), mass: 70 };
  private me: Met;
  private asked = 0;
  private met = false;
  private shove = new THREE.Vector3();
  private nudge = new THREE.Vector3();
  private marks = new THREE.Group();
  private tube = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.CylinderGeometry(1, 1, 1, 16).translate(0, 0.5, 0)), new THREE.LineBasicMaterial({ color: '#f2c230' }));
  private root: THREE.Object3D | null = null;
  private crate: Room = { at: new THREE.Vector3(), radius: 0.62, height: 0.8, going: new THREE.Vector3(), mass: Infinity };

  constructor(private app: App, private things: () => Thing[], private floorAt: (x: number, z: number) => number, private crateAt: () => THREE.Vector3, private solids: (but: Body) => Solid[]) {
    this.me = this.rooms.add(this.mine, 'you');
    this.marks.userData.noInk = true;
    this.marks.add(this.tube);
  }

  private terrain: Terrain = { ground: (x, z, from) => ((h) => (from !== undefined && h > from + 0.36 ? 0 : h))(this.floorAt(x, z)) };
  private make(): void {
    this.list = [new Other('stander', 'Mechanic', false, 0.6, 3.5, Math.PI, this.terrain, this.solids), new Other('walker', 'Hiker', true, ROUND[4][0], ROUND[4][1], 0, this.terrain, this.solids)];
    for (const o of this.list) this.marks.add(o.tube);
  }

  /** Into the world, and out of it. They are built the first time they are wanted. */
  enter(root: THREE.Object3D): void {
    this.root = root;
    root.add(this.marks);
    this.set(this.on);
  }
  leave(): void {
    this.set(false, true);
    this.root?.remove(this.marks);
    this.root = null;
  }
  set(on: boolean, leaving = false): void {
    if (!leaving) this.on = on;
    if (on && !this.list.length) this.make();
    for (const o of this.list) {
      if (on && !o.actor.root.parent) (this.root?.add(o.actor.root), (o.met = this.rooms.add(o.room, o.name)), (o.met.planted = !o.walks));
      else if (!on && o.actor.root.parent) (o.actor.root.removeFromParent(), this.rooms.remove(o.met));
      o.tube.visible = on;
    }
    if (!on) (this.slow = 1), this.shove.set(0, 0, 0);
  }

  /** What the player asks of its legs, less what a meeting takes of it. */
  ask(speed: number): number {
    this.asked = speed;
    return speed * this.slow;
  }

  /**
   * Once a frame, before the player moves: everyone means to go somewhere, the others go, and the three are kept out
   * of each other. Gives how far the player is to be moved by it, metres; `slow`, `told` and the chest's turn (`after`) follow.
   */
  meet(sim: number, body: Body, yaw: number, speed: number, down = false): THREE.Vector3 {
    this.met = true;
    this.told = [];
    const r = this.mine, K = body.height / 1.75;
    r.at.copy(body.pos);
    // lying, it is not walked into but walked round: nobody is pushed by it, and it takes more room in whoever steers
    r.radius = down ? 0.65 * K : body.radius;
    this.me.away = down;
    r.height = body.height;
    r.mass = weight(body.height);
    // held against someone it still means to go: that is what keeps it held
    const v = Math.max(speed, Math.min(this.asked, 0.3 * K));
    r.going.set(Math.sin(yaw) * v, 0, Math.cos(yaw) * v);
    this.me.yaw = yaw;
    this.asked = 0;
    this.nudge.set(0, 0, 0);
    if (!this.on || sim <= 0) return this.nudge;
    const things = this.things();
    this.crate.at.copy(this.crateAt());
    for (const o of this.list) {
      const a = o.actor, b = o.body, k = a.height / 1.75;
      b.height = o.room.height = a.height;
      b.radius = 0.28 * k;
      o.room.radius = (o.state === 'down' ? 0.65 : 0.28) * k;
      o.room.mass = weight(a.height);
      // the world does to them what it does to anyone: wind, a belt, a bar
      const fx = noEffects();
      for (const t of things) if (!(t instanceof Pad)) t.affect?.(b, fx, sim);
      for (const imp of fx.impacts) this.struck(o, imp);
      o.wind.copy(fx.push);
      const want = o.think(sim, [r, this.crate, ...this.list.filter((x) => x !== o).map((x) => x.room)], _v);
      const asks = want * o.met.slow;
      if (want > 0.1) o.yaw = turnTo(o.yaw, Math.atan2(_v.x, _v.z), 5 * sim);
      else if (!o.walks && o.state === 'free') o.yaw = turnTo(o.yaw, o.homeYaw, 1.2 * sim);
      o.yaw += fx.spin * sim + o.met.pivot;
      const pace = o.state === 'free' && (o.walks || o.homing) ? o.go.update(sim, asks) : 0;
      const go = Math.max(pace, Math.min(want, 0.3 * k));
      o.room.going.set(Math.sin(o.yaw) * go, 0, Math.cos(o.yaw) * go);
      o.met.yaw = o.yaw;
      o.met.planted = !o.walks && o.state === 'free' && !o.homing;
      o.met.away = o.state === 'down';
      o.drift.addScaledVector(fx.push, sim).multiplyScalar(Math.exp(-2.6 * sim));
      o.foot.balance.shove(fx.push, -0.3 * sim);
      const { carry, stepped } = o.foot.update(sim);
      if (stepped && o.state === 'free') ((o.state = 'hit'), o.go?.reset(), a.play('Stagger', { fade: 0.1 }));
      this.move(b, (Math.sin(o.yaw) * pace + fx.carry.x + o.drift.x + carry.x) * sim, (Math.cos(o.yaw) * pace + fx.carry.z + o.drift.z + carry.z) * sim);
    }
    this.rooms.update(sim);
    for (const o of this.list) {
      this.move(o.body, o.met.push.x, o.met.push.z);
      o.drift.addScaledVector(o.met.shove, 0.5);
      // run into, it is a blow like any; walked into, it gives to it and no more
      for (const e of o.met.events) if (e.kind === 'bump') o.struck(e.contact.blow!.speed > 1.6 ? e.contact : { ...e.contact, blow: { ...e.contact.blow!, speed: e.contact.blow!.speed * 0.5 } });
    }
    this.told = this.me.events;
    for (const e of this.told) this.app.hud.tick(`${e.kind} · ${String(e.with.who)}  ${e.speed.toFixed(1)} m/s`, e.kind === 'bump' ? 'hit' : 'note');
    this.slow = this.me.slow;
    this.shove.multiplyScalar(Math.exp(-sim / 0.15)).add(this.me.shove);
    return this.nudge.copy(this.me.push).addScaledVector(this.shove, sim);
  }

  /** A step over the ground, as the player's: stopped by what is too high to step onto and by the world's edge, each way by itself so that it slides along. */
  private move(b: Body, dx: number, dz: number): void {
    const p = b.pos, ok = (x: number, z: number) => this.floorAt(x, z) <= p.y + 0.36 && Math.abs(x) < 34 && Math.abs(z) < 34;
    if (ok(p.x + dx, p.z)) p.x += dx;
    if (ok(p.x, p.z + dz)) p.z += dz;
    outOfBoxes(p, this.solids(b), 0.03);
    p.y = Math.max(0, this.floorAt(p.x, p.z));
  }
  /** The others who stand, as posts for a body that falls against them. */
  standing(but: Body): Solid[] {
    return this.on ? this.list.filter((o) => o.body !== but && !o.foot.limp).map((o) => ({ at: o.body.pos, radius: o.body.radius * 0.8, height: o.body.height })) : [];
  }
  /** How far the player is turned by who it ran into this frame, radians. */
  get pivot(): number {
    return this.on ? this.me.pivot : 0;
  }
  private struck(o: Other, imp: Impact): void {
    this.app.hud.tick(`${imp.by} → ${o.name}  ${imp.speed.toFixed(1)} m/s`, 'hit');
    o.struck({ bone: imp.probe as BoneName, at: imp.at, blow: { dir: imp.dir, speed: imp.speed, mass: Infinity } });
  }

  /** After the player's own frame: the others are drawn where they are, and everyone shows what a meeting made of them. */
  after(sim: number, player: Actor, body: Body, yaw: number, show: boolean): void {
    // a frame the player was not moved in (on a ladder): the others have theirs all the same
    if (!this.met) this.meet(sim, body, yaw, 0, false);
    this.met = false;
    player.root.updateWorldMatrix(true, false);
    turnChest(player.flex, player.root, this.on ? this.me.turn : 0, this.on ? this.me.lean : 0);
    this.marks.visible = this.on && (this.room || show);
    if (!this.on) return;
    for (const o of this.list) {
      const a = o.actor, b = o.body;
      if (!o.foot.limp) (a.root.position.copy(b.pos), (a.root.rotation.y = o.yaw));
      a.update(sim);
      o.feet.on = !o.foot.limp && o.state !== 'up';
      o.feet.update(sim);
      a.root.updateWorldMatrix(true, false);
      const tilt = o.foot.tilt(o.yaw);
      leanTrunk(a.flex, a.root, tilt.back, tilt.aside);
      turnChest(a.flex, a.root, o.met.turn, o.met.lean);
      // down: the doll has it, and it gets up from how it lies
      const rise = o.foot.after(sim);
      if (rise) (b.pos.copy(rise.at), (o.yaw = rise.yaw), (o.state = 'up'), o.feet.reset());
      else if (o.foot.limp) (o.foot.hips(_w), b.pos.set(_w.x, Math.max(0, this.floorAt(_w.x, _w.z)), _w.z));
      o.foot.drape(sim, o.wind);
      // the one who stands looks at whoever is near, as far as a neck goes
      let look = 0;
      if (!o.walks && o.state === 'free') {
        let near = 3.5;
        for (const x of [this.mine, ...this.list.filter((y) => y !== o).map((y) => y.room)]) {
          const d = Math.hypot(x.at.x - b.pos.x, x.at.z - b.pos.z);
          const to = turnTo(0, Math.atan2(x.at.x - b.pos.x, x.at.z - b.pos.z) - o.yaw, Math.PI) * (180 / Math.PI);
          // (not at someone behind it)
          if (d < near && Math.abs(to) < 110) (near = d), (look = THREE.MathUtils.clamp(to, -65, 65));
        }
      }
      o.look += (look - o.look) * (1 - Math.exp(-sim / 0.25));
      turnHead(a.flex, a.root, Math.abs(o.look) < 0.1 ? 0 : o.look);
      a.root.updateMatrixWorld(true);
      o.body.probes.forEach((p, i) => (a.bone(PROBES[i][0], p.p), (p.r = PROBES[i][1] * (a.height / 1.75))));
    }
    if (!this.marks.visible) return;
    this.mine.at.copy(body.pos);
    const draw = (tube: THREE.LineSegments, room: Room, m: Met) => {
      tube.position.copy(room.at);
      tube.scale.set(room.radius, room.height, room.radius);
      (tube.material as THREE.LineBasicMaterial).color.set(m.slow < 0.5 ? '#ff3a2a' : Math.abs(m.turn) > 1 ? '#ff9a2a' : '#f2c230');
    };
    draw(this.tube, this.mine, this.me);
    for (const o of this.list) draw(o.tube, o.room, o.met);
  }
}
