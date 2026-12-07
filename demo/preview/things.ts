// What stands in the test world, and what each thing does to a body. A thing moves by the world's clock alone
// (no physics engine: paused, slowed or stepped, it is where its formula says), and says what it does to a body
// in four ways: the ground it gives, the ground's motion, a push, and a blow.
import * as THREE from 'three';
import type { Affordance } from '../../src';
import { drawn, floorLabel } from './stage';

/** A point of a body that can be hit: a bone, with the room it takes up. */
export interface Probe {
  name: string;
  p: THREE.Vector3;
  r: number;
}
/** What the world needs to know of a body: where its feet are, how much room it takes, and where its probes are. */
export interface Body {
  pos: THREE.Vector3;
  radius: number;
  height: number;
  /** Standing on something (not in the air). */
  grounded: boolean;
  probes: Probe[];
}
export interface Impact {
  at: THREE.Vector3;
  /** Which way the thing was going, and how fast (m/s). */
  dir: THREE.Vector3;
  speed: number;
  probe: string;
  by: string;
}
/** What the things do to one body in one frame, added up. */
export interface Effects {
  /** The ground under the feet moves: metres a second, and radians a second about the body's own axis. */
  carry: THREE.Vector3;
  spin: number;
  /** Pushed without being touched (wind): metres a second squared. */
  push: THREE.Vector3;
  impacts: Impact[];
  /** What the body is on or in, for the readout. */
  on: string[];
}
export const noEffects = (): Effects => ({ carry: new THREE.Vector3(), spin: 0, push: new THREE.Vector3(), impacts: [], on: [] });

export interface Thing {
  name: string;
  object: THREE.Object3D;
  /** Shapes that show what cannot be seen (a field, a reach), drawn only when asked. */
  debug?: THREE.Object3D;
  on: boolean;
  update(t: number, dt: number): void;
  /** How high its top is at a place; -Infinity where it is not. */
  floor?(x: number, z: number): number;
  affect?(b: Body, fx: Effects, dt: number): void;
  /** What of it can be climbed, got onto or picked up. */
  afford?(): Affordance[];
}

const mat = (color: string, rough = 0.85, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const STEEL = mat('#7d8791', 0.5, 0.6), DARK = mat('#2e3338', 0.7, 0.2), HOT = mat('#e0b020'), RED = mat('#b23527'), WOOD = mat('#7a4f2e'), SLAB = mat('#4f5964');
const solid = <T extends THREE.Object3D>(o: T): T => {
  o.traverse((m) => ((m.castShadow = true), (m.receiveShadow = true)));
  return o;
};
const box = (m: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0): THREE.Mesh => {
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  return o;
};
const wire = (geo: THREE.BufferGeometry, color: string): THREE.LineSegments => {
  const o = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color }));
  o.userData.noInk = true;
  return o;
};
const inside = (x: number, z: number, cx: number, cz: number, w: number, d: number) => Math.abs(x - cx) <= w / 2 && Math.abs(z - cz) <= d / 2;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _p = new THREE.Vector3();

/** A belt that runs towards -Z: walk against it at its speed to stay where you are. */
export class Treadmill implements Thing {
  name = 'treadmill';
  object = new THREE.Group();
  on = true;
  speed = 1.28;
  private belt: THREE.CanvasTexture;
  private top = 0.08;
  constructor(private x: number, private z: number, private w = 1.4, private len = 5) {
    this.belt = drawn(64, 128, (g) => {
      g.fillStyle = '#2e3338';
      g.fillRect(0, 0, 64, 128);
      g.fillStyle = '#4a5159';
      for (let i = 0; i < 4; i++) g.fillRect(0, i * 32, 64, 6);
      g.fillStyle = '#f2c230';
      g.fillRect(28, 40, 8, 16);
    });
    this.belt.wrapS = this.belt.wrapT = THREE.RepeatWrapping;
    this.belt.repeat.set(w, len);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(w, len), new THREE.MeshStandardMaterial({ map: this.belt, roughness: 0.9 }));
    top.rotation.x = -Math.PI / 2;
    top.position.y = this.top;
    top.userData.noInk = true;
    top.receiveShadow = true;
    this.object.add(top, solid(box(DARK, w + 0.24, this.top - 0.01, len + 0.3, 0, (this.top - 0.01) / 2, 0)));
    for (const s of [-1, 1]) this.object.add(solid(box(STEEL, 0.06, 0.06, len, (s * (w + 0.1)) / 2, 0.95, 0)), solid(box(STEEL, 0.06, 0.95, 0.06, (s * (w + 0.1)) / 2, 0.475, len / 2 - 0.1)), solid(box(STEEL, 0.06, 0.95, 0.06, (s * (w + 0.1)) / 2, 0.475, -len / 2 + 0.1)));
    this.object.add(floorLabel('treadmill', 0, -(len / 2 + 0.7)));
    this.object.position.set(x, 0, z);
  }
  update(_t: number, dt: number): void {
    if (this.on) this.belt.offset.y -= this.speed * dt;
  }
  floor(x: number, z: number): number {
    return inside(x, z, this.x, this.z, this.w, this.len) ? this.top : -Infinity;
  }
  affect(b: Body, fx: Effects): void {
    if (!this.on || !b.grounded || !inside(b.pos.x, b.pos.z, this.x, this.z, this.w, this.len) || Math.abs(b.pos.y - this.top) > 0.12) return;
    fx.carry.z -= this.speed;
    fx.on.push(`belt ${this.speed.toFixed(2)} m/s`);
  }
}

/** A fan: wind along its axis, strongest at the mouth and along the middle. */
export class Fan implements Thing {
  name = 'fan';
  object = new THREE.Group();
  debug = new THREE.Group();
  on = true;
  strength = 9;
  private range = 7.5;
  private radius = 1.4;
  private blades = new THREE.Group();
  private streaks: THREE.Mesh[] = [];
  private dir: THREE.Vector3;
  private at: THREE.Vector3;
  constructor(x: number, z: number, yaw: number) {
    this.dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    this.at = new THREE.Vector3(x, 1.15, z);
    const head = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.07, 10, 40), STEEL);
    for (let i = 0; i < 4; i++) {
      const blade = box(HOT, 0.26, 0.9, 0.03, 0, 0.5, 0);
      blade.rotation.y = 0.5;
      const arm = new THREE.Group();
      arm.add(blade);
      arm.rotation.z = (i * Math.PI) / 2;
      this.blades.add(arm);
    }
    this.blades.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 16).rotateX(Math.PI / 2), DARK));
    head.add(ring, this.blades);
    head.position.y = 1.15;
    this.object.add(solid(head), solid(box(DARK, 0.14, 1.2, 0.14, -1.07, 0.6, 0)), solid(box(DARK, 0.14, 1.2, 0.14, 1.07, 0.6, 0)), solid(box(DARK, 2.5, 0.08, 0.7, 0, 0.04, 0)));
    const streak = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false });
    for (let i = 0; i < 18; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.5), streak);
      s.userData = { r: 0.25 + 0.9 * ((i * 0.618) % 1), a: i * 2.4, o: (i * 0.37) % 1 };
      s.userData.noInk = true;
      this.streaks.push(s);
      this.object.add(s);
    }
    this.object.add(floorLabel('fan', 0, -0.9));
    this.object.position.set(x, 0, z);
    this.object.rotation.y = yaw;
    // the field: a tube that widens a little
    const field = wire(new THREE.CylinderGeometry(this.radius * 1.4, this.radius, this.range, 12, 1, true).rotateX(Math.PI / 2).translate(0, 1.15, this.range / 2), '#59e0ff');
    this.debug.add(field);
    this.debug.position.copy(this.object.position);
    this.debug.rotation.y = yaw;
  }
  update(t: number, dt: number): void {
    if (this.on) this.blades.rotation.z += dt * 14;
    for (const s of this.streaks) {
      const u = (t * 0.9 + s.userData.o) % 1;
      s.visible = this.on;
      s.position.set(Math.cos(s.userData.a) * s.userData.r, 1.15 + Math.sin(s.userData.a) * s.userData.r, 0.3 + u * this.range);
      s.scale.z = 1 - u * 0.7;
    }
  }
  /** The wind's strength at a point, metres a second squared along the fan's axis. */
  wind(p: THREE.Vector3): number {
    if (!this.on) return 0;
    const along = _v.copy(p).sub(this.at).dot(this.dir);
    if (along < 0 || along > this.range) return 0;
    const off = _w.copy(p).sub(this.at).addScaledVector(this.dir, -along).length();
    const R = this.radius * (1 + (0.4 * along) / this.range);
    return off >= R ? 0 : this.strength * (1 - along / this.range) * (1 - (off / R) ** 2);
  }
  affect(b: Body, fx: Effects): void {
    const a = this.wind(_p.copy(b.pos).setY(b.pos.y + b.height * 0.55));
    if (a <= 0) return;
    fx.push.addScaledVector(this.dir, a);
    fx.on.push(`wind ${a.toFixed(1)} m/s²`);
  }
}

/** A heavy ball on a rod, swinging through the place where a body would stand. */
export class Pendulum implements Thing {
  name = 'ball';
  object = new THREE.Group();
  debug = new THREE.Group();
  on = true;
  private arm = new THREE.Group();
  private len = 3.4;
  private r = 0.36;
  private amp = 0;
  private w: number;
  readonly ball = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  private phase = 0;
  private hitAt = -1;
  private t = 0;
  constructor(private x: number, private z: number, private top = 4.25, private swing = 0.95) {
    this.w = Math.sqrt(9.81 / this.len);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(this.r, 24, 16), RED);
    ball.position.y = -this.len;
    const band = new THREE.Mesh(new THREE.TorusGeometry(this.r * 1.01, 0.03, 8, 32), DARK);
    band.position.y = -this.len;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, this.len - this.r, 8), STEEL);
    rod.position.y = -(this.len - this.r) / 2;
    this.arm.add(ball, band, rod);
    this.arm.position.y = top;
    this.object.add(solid(this.arm), solid(box(DARK, 0.16, top + 0.1, 0.16, 0, (top + 0.1) / 2, -1.3)), solid(box(DARK, 0.16, top + 0.1, 0.16, 0, (top + 0.1) / 2, 1.3)), solid(box(DARK, 0.16, 0.16, 2.76, 0, top, 0)));
    this.object.add(floorLabel('swinging ball', 0, -2.2));
    this.object.position.set(x, 0, z);
    const arc = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 33 }, (_, i) => new THREE.Vector3(Math.sin(((i / 32) * 2 - 1) * swing) * this.len, top - Math.cos(((i / 32) * 2 - 1) * swing) * this.len, 0)));
    const line = new THREE.Line(arc, new THREE.LineBasicMaterial({ color: '#ff5a4a' }));
    line.userData.noInk = true;
    this.debug.add(line);
    this.debug.position.copy(this.object.position);
  }
  update(t: number, dt: number): void {
    this.t = t;
    // switched off it swings out, switched on it swings up again
    this.amp += ((this.on ? this.swing : 0) - this.amp) * (1 - Math.exp(-dt * 0.9));
    this.phase += this.w * dt;
    const a = this.amp * Math.cos(this.phase), da = -this.amp * this.w * Math.sin(this.phase);
    this.arm.rotation.z = a;
    this.ball.set(this.x + Math.sin(a) * this.len, this.top - Math.cos(a) * this.len, this.z);
    this.vel.set(Math.cos(a) * this.len * da, Math.sin(a) * this.len * da, 0);
  }
  affect(b: Body, fx: Effects): void {
    const speed = this.vel.length();
    if (speed < 0.6 || this.t - this.hitAt < 0.5) return;
    let best: Probe | null = null, least = Infinity;
    for (const p of b.probes) {
      const d = p.p.distanceTo(this.ball) - this.r - p.r;
      if (d < least) (least = d), (best = p);
    }
    if (!best || least > 0) return;
    this.hitAt = this.t;
    fx.impacts.push({ at: best.p.clone(), dir: this.vel.clone().normalize(), speed, probe: best.name, by: this.name });
  }
}

/** A post with two bars going round: a low one to jump and a high one to duck. */
export class Sweeper implements Thing {
  name = 'bar';
  object = new THREE.Group();
  debug = new THREE.Group();
  on = true;
  private turn = new THREE.Group();
  private rate = 0.9;
  private angle = 0;
  private bars = [{ h: 0.32, len: 3.2, off: 0 }, { h: 1.5, len: 3.2, off: Math.PI }];
  private hitAt = -1;
  private t = 0;
  constructor(private x: number, private z: number) {
    for (const b of this.bars) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, b.len, 10).rotateZ(Math.PI / 2).translate(b.len / 2, 0, 0), b.h < 1 ? HOT : RED);
      bar.position.y = b.h;
      bar.rotation.y = -b.off;
      this.turn.add(bar);
      const ring = new THREE.Mesh(new THREE.RingGeometry(b.len - 0.02, b.len + 0.02, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: b.h < 1 ? '#f2c230' : '#ff5a4a' }));
      ring.position.y = b.h;
      ring.userData.noInk = true;
      this.debug.add(ring);
    }
    this.turn.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 16).translate(0, 1.5, 0), DARK));
    this.object.add(solid(this.turn), solid(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 1.75, 16).translate(0, 0.875, 0), STEEL)), solid(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 0.1, 24).translate(0, 0.05, 0), DARK)));
    this.object.add(floorLabel('jump · duck', 0, 4));
    this.object.position.set(x, 0, z);
    this.debug.position.copy(this.object.position);
  }
  update(t: number, dt: number): void {
    this.t = t;
    if (this.on) this.angle += this.rate * dt;
    this.turn.rotation.y = -this.angle;
  }
  affect(b: Body, fx: Effects): void {
    if (!this.on || this.t - this.hitAt < 0.6) return;
    for (const bar of this.bars) {
      const a = this.angle + bar.off, dx = Math.cos(a), dz = Math.sin(a);
      for (const p of b.probes) {
        const rx = p.p.x - this.x, rz = p.p.z - this.z;
        const along = THREE.MathUtils.clamp(rx * dx + rz * dz, 0.2, bar.len);
        const d = Math.hypot(rx - dx * along, p.p.y - bar.h, rz - dz * along);
        if (d > 0.06 + p.r) continue;
        this.hitAt = this.t;
        // the bar's own way at that spot: across it, the way it turns
        fx.impacts.push({ at: p.p.clone(), dir: new THREE.Vector3(-dz, 0, dx), speed: this.rate * along, probe: p.name, by: bar.h < 1 ? 'low bar' : 'high bar' });
        return;
      }
    }
  }
}

/** A slab that goes to and fro and takes along what stands on it. */
export class Platform implements Thing {
  name = 'platform';
  object = new THREE.Group();
  on = true;
  private top = 0.14;
  private s = 0;
  private vel = new THREE.Vector3();
  private at = new THREE.Vector3();
  constructor(private from: THREE.Vector3, private to: THREE.Vector3, private w = 2.2, private d = 2.2, private period = 9) {
    const slab = solid(box(SLAB, w, this.top, d, 0, this.top / 2, 0));
    const stripe = box(HOT, w - 0.2, 0.012, 0.16, 0, this.top + 0.004, d / 2 - 0.2);
    this.object.add(slab, stripe, stripe.clone().translateZ(-(d - 0.4)));
    this.at.copy(from);
  }
  update(_t: number, dt: number): void {
    if (this.on) this.s += dt / this.period;
    const u = 0.5 - 0.5 * Math.cos(this.s * Math.PI * 2), du = this.on ? (Math.PI * Math.sin(this.s * Math.PI * 2)) / this.period : 0;
    this.at.lerpVectors(this.from, this.to, u);
    this.vel.subVectors(this.to, this.from).multiplyScalar(du);
    this.object.position.copy(this.at);
  }
  floor(x: number, z: number): number {
    return inside(x, z, this.at.x, this.at.z, this.w, this.d) ? this.top : -Infinity;
  }
  affect(b: Body, fx: Effects): void {
    if (!b.grounded || !inside(b.pos.x, b.pos.z, this.at.x, this.at.z, this.w, this.d) || Math.abs(b.pos.y - this.top) > 0.12) return;
    fx.carry.add(this.vel);
    fx.on.push('platform');
  }
}

/** A disc that turns, and turns what stands on it. */
export class Turntable implements Thing {
  name = 'turntable';
  object = new THREE.Group();
  on = true;
  private top = 0.07;
  private disc: THREE.Mesh;
  constructor(private x: number, private z: number, private r = 2, private rate = 0.7) {
    const tex = drawn(256, 256, (g) => {
      g.fillStyle = '#4f5964';
      g.fillRect(0, 0, 256, 256);
      g.translate(128, 128);
      g.fillStyle = '#f2c230';
      for (let i = 0; i < 8; i++) {
        g.rotate(Math.PI / 4);
        g.fillRect(-5, 30, 10, 92);
      }
    });
    this.disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, this.top, 48), [SLAB, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), SLAB]);
    this.disc.position.y = this.top / 2;
    this.disc.receiveShadow = true;
    this.object.add(this.disc, floorLabel('turntable', 0, r + 0.6));
    this.object.position.set(x, 0, z);
  }
  update(_t: number, dt: number): void {
    if (this.on) this.disc.rotation.y += this.rate * dt;
  }
  floor(x: number, z: number): number {
    return Math.hypot(x - this.x, z - this.z) <= this.r ? this.top : -Infinity;
  }
  affect(b: Body, fx: Effects): void {
    const dx = b.pos.x - this.x, dz = b.pos.z - this.z;
    if (!this.on || !b.grounded || Math.hypot(dx, dz) > this.r || Math.abs(b.pos.y - this.top) > 0.12) return;
    fx.carry.x += this.rate * dz;
    fx.carry.z -= this.rate * dx;
    fx.spin += this.rate;
    fx.on.push('turntable');
  }
}

/** A ramp up to a deck, with stairs up its other side: heights to walk up, stand on and step off. */
export class Deck implements Thing {
  name = 'deck';
  object = new THREE.Group();
  on = true;
  readonly h = 1;
  private steps = 6;
  constructor(private x: number, private z: number, private size = 3.2, private run = 4.2) {
    const { h, steps } = this;
    this.object.add(solid(box(SLAB, size, h, size, 0, h / 2, 0)));
    // the ramp, on the -Z side, rising towards the deck
    const shape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(run, 0), new THREE.Vector2(run, h)]);
    const ramp = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 1.6, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.8, 0, -size / 2 - run), SLAB);
    this.object.add(solid(ramp));
    // the stairs, on the +X side, rising towards the deck
    const depth = 0.3;
    for (let i = 0; i < steps; i++) {
      const top = (h * (i + 1)) / steps;
      this.object.add(solid(box(i % 2 ? SLAB : STEEL, depth, top, 1.6, size / 2 + (steps - i - 0.5) * depth, top / 2, 0)));
    }
    const edge = box(HOT, size, 0.012, 0.1, 0, h + 0.004, size / 2 - 0.05);
    this.object.add(edge, floorLabel('ramp · deck · stairs', -2.6, -size / 2 - 0.6));
    this.object.position.set(x, 0, z);
  }
  update(): void {}
  afford(): Affordance[] {
    return [{ kind: 'stairs', origin: new THREE.Vector3(this.x + this.size / 2 + this.steps * 0.3, 0, this.z), dir: new THREE.Vector3(-1, 0, 0), rise: this.h / this.steps, run: 0.3, count: this.steps, width: 1.6 }];
  }
  floor(x: number, z: number): number {
    const lx = x - this.x, lz = z - this.z, s = this.size / 2;
    if (Math.abs(lx) <= s && Math.abs(lz) <= s) return this.h;
    if (Math.abs(lx) <= 0.8 && lz < -s && lz >= -s - this.run) return (this.h * (lz + s + this.run)) / this.run;
    const d = (lx - s) / 0.3;
    if (Math.abs(lz) <= 0.8 && d > 0 && d < this.steps) return (this.h * (this.steps - Math.floor(d))) / this.steps;
    return -Infinity;
  }
}

/** A crate to walk into: it slides ahead of whoever pushes it, and the belt, the wind and the platform have it too. */
export class Crate implements Thing {
  name = 'crate';
  object = new THREE.Group();
  on = true;
  readonly size = 0.8;
  readonly pos: THREE.Vector3;
  readonly vel = new THREE.Vector3();
  readonly body: Body;
  constructor(x: number, z: number) {
    this.pos = new THREE.Vector3(x, 0, z);
    const s = this.size;
    this.object.add(solid(box(WOOD, s, s, s, 0, s / 2, 0)));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.object.add(solid(box(DARK, 0.07, s + 0.02, 0.07, (sx * s) / 2, s / 2, (sz * s) / 2)));
    this.body = { pos: this.pos, radius: s / 2, height: s, grounded: true, probes: [] };
  }
  update(): void {
    this.object.position.copy(this.pos);
  }
}

/** A plate in the floor: stepping onto it does something. */
export class Pad implements Thing {
  name = 'pad';
  object = new THREE.Group();
  on = true;
  private inside = false;
  private plate: THREE.Mesh;
  constructor(private x: number, private z: number, label: string, private lit: () => boolean, private press: () => void) {
    this.plate = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.03, 28), mat('#c23b2b'));
    this.plate.position.y = 0.015;
    this.plate.receiveShadow = true;
    this.object.add(this.plate, floorLabel(label, 0, -0.75, 0.26));
    this.object.position.set(x, 0, z);
  }
  update(): void {
    (this.plate.material as THREE.MeshStandardMaterial).color.set(this.lit() ? '#3f8f3a' : '#c23b2b');
  }
  affect(b: Body, fx: Effects): void {
    const now = b.grounded && b.pos.y < 0.1 && Math.hypot(b.pos.x - this.x, b.pos.z - this.z) < 0.46;
    if (now && !this.inside) this.press();
    this.inside = now;
    if (now) fx.on.push('pad');
  }
}
