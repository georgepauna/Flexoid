// What the one who walks does with the world: feet held to the ground it is on, stairs, a ladder, ledges, loads.
import * as THREE from 'three';
import { Affordance, alongStairs, Carrier, Carryable, Ladder, LadderClimb, Ledge, LedgeClimb, ledgeWay, Locomotion, Planter, Stairs, stairsSlope, Terrain } from '../../src';
import type { Actor } from './actor';
import { Load } from './climb';
import { Body, noEffects, Pad, Thing } from './things';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export interface Offer {
  label: string;
  run: () => void;
}

export class Doing {
  /** Off: the legs as the clips have them, to see what the feet do without. */
  planted = true;
  /** The ladder or the ledge it is on: it is where that puts it, not where the stick sends it. */
  climbing: LadderClimb | LedgeClimb | null = null;
  readonly at = new THREE.Vector3();
  yaw = 0;
  stairs: Stairs | null = null;
  private feet: Planter | null = null;
  private arms: Carrier | null = null;
  private lent = 0;
  /** What the trunk gives to a shove it takes standing, degrees: the game's to set each frame. */
  tilt = { back: 0, aside: 0 };
  private madeFor: unknown = null;
  private load: Load | null = null;
  private probe: Body = { pos: new THREE.Vector3(), radius: 0.05, height: 0.1, grounded: true, probes: [] };
  readonly terrain: Terrain;

  constructor(private actor: () => Actor, private things: () => Thing[], private floorAt: (x: number, z: number) => number, private say: (text: string) => void) {
    this.terrain = {
      ground: (x, z, from) => {
        // a floor more than a step above the asker is a wall
        let h = 0;
        for (const t of this.things()) if (t.floor) (_w.y = t.floor(x, z)), (h = from === undefined || _w.y <= from ? Math.max(h, _w.y) : h);
        return h;
      },
      motion: (x, y, z, out) => {
        const fx = noEffects();
        this.probe.pos.set(x, y, z);
        for (const t of this.things()) if (!(t instanceof Pad)) t.affect?.(this.probe, fx, 0);
        // what turns the ground turns it about its own middle: near enough, the body is carried round with it
        return out.copy(fx.carry);
      },
      near: (at, reach) => this.near(at, reach),
    };
  }

  private make(): void {
    const a = this.actor();
    if (this.madeFor === a.flex) return;
    this.madeFor = a.flex;
    this.feet = new Planter(a.flex, this.terrain);
    this.arms = new Carrier(a.flex, (name, opts) => a.play(name, opts)!);
    this.climbing = null;
    if (this.load) this.load.carried = false;
    this.load = null;
  }
  get carrying(): boolean {
    return !!this.arms?.thing;
  }
  /** In the middle of something the stick has no say in. */
  get busy(): boolean {
    return !!this.climbing || !!this.arms?.busy;
  }
  reset(): void {
    this.feet?.reset();
    this.climbing = null;
  }

  private near(at: THREE.Vector3, reach: number): Affordance[] {
    const out: Affordance[] = [];
    for (const t of this.things()) {
      for (const a of t.afford?.() ?? []) {
        if (a.kind === 'stairs') {
          const [d, w] = alongStairs(a, at.x, at.z);
          if (Math.abs(w) <= a.width / 2 && d > -reach && d < a.run * a.count + reach) out.push(a);
        } else if (a.kind === 'ladder') {
          if (Math.hypot(at.x - a.base.x, at.z - a.base.z) < reach && Math.abs(at.y - a.base.y) < 0.3) out.push(a);
        } else if (a.kind === 'ledge') {
          const ab = _v.copy(a.b).sub(a.a), k = THREE.MathUtils.clamp(_w.copy(at).sub(a.a).dot(ab) / ab.lengthSq(), 0, 1);
          _w.copy(a.a).addScaledVector(ab, k).sub(at);
          // in front of it, on the open side
          const out_ = -(_w.x * a.inward.x + _w.z * a.inward.z);
          if (Math.hypot(_w.x, _w.z) < reach && out_ < 0.05 && a.a.y > at.y + 0.05) out.push(a);
        } else if (Math.hypot(at.x - a.at.x, at.z - a.at.z) < reach + Math.max(a.size.x, a.size.z) / 2 && Math.abs(a.at.y - a.size.y / 2 - at.y) < 0.2) out.push(a);
      }
    }
    return out;
  }

  /** What the button would do where the body stands, if anything. */
  offer(pos: THREE.Vector3, yaw: number, set: (pos: THREE.Vector3, yaw: number) => void): Offer | null {
    this.make();
    const a = this.actor(), K = a.height / 1.75, arms = this.arms!;
    if (this.busy) return null;
    if (arms.thing) return { label: 'Put down', run: () => arms.put() };
    const all = this.near(pos, 1.1 * K);
    const load = all.filter((x): x is Carryable => x.kind === 'carry').sort((p, q) => Math.hypot(p.at.x - pos.x, p.at.z - pos.z) - Math.hypot(q.at.x - pos.x, q.at.z - pos.z))[0];
    if (load) {
      return {
        label: 'Pick up',
        run: () => {
          // up to it, facing it, its near side a foot's length ahead
          const to = _v.copy(load.at).sub(pos).setY(0), d = to.length(), face = d > 0.05 ? Math.atan2(to.x, to.z) : yaw;
          const way = _w.set(Math.sin(face), 0, Math.cos(face));
          set(_v.copy(load.at).addScaledVector(way, -(load.size.z / 2 + 0.3 * K)).setY(pos.y), face);
          this.load = load.thing as Load;
          this.load.carried = true;
          const how = arms.take(this.load.object, load);
          this.say(`${this.load.name}: ${how === 'hand' ? 'in one hand' : how === 'hug' ? 'hugged' : 'in both arms'}, load ${arms.load.toFixed(2)}`);
        },
      };
    }
    const ladder = all.find((x): x is Ladder => x.kind === 'ladder' && Math.hypot(pos.x - x.base.x, pos.z - x.base.z) < 0.9 * K);
    if (ladder) {
      return {
        label: 'Climb',
        run: () => {
          const c = new LadderClimb(a.flex, ladder, (name, opts) => a.play(name, opts));
          c.start();
          this.climbing = c;
          this.feet?.reset();
        },
      };
    }
    // the ledge it stands squarest in front of
    const off = (x: Ledge) => Math.abs((pos.x - (x.a.x + x.b.x) / 2) * (x.b.x - x.a.x) + (pos.z - (x.a.z + x.b.z) / 2) * (x.b.z - x.a.z)) / x.a.distanceTo(x.b);
    const ledge = this.near(pos, 0.7 * K).filter((x): x is Ledge => x.kind === 'ledge' && ledgeWay(x.a.y - pos.y, a.height) !== 'step').sort((p, q) => off(p) - off(q))[0];
    if (ledge) {
      const way = ledgeWay(ledge.a.y - pos.y, a.height);
      if (!way) return { label: 'Too high', run: () => this.say(`${(ledge.a.y - pos.y).toFixed(1)} m is out of reach`) };
      return {
        label: way === 'vault' ? 'Climb onto' : way === 'mantle' ? 'Pull up' : 'Jump and pull up',
        run: () => {
          const c = new LedgeClimb(a.flex, (name, opts) => a.play(name, opts));
          if (!c.start(ledge, pos)) return;
          this.climbing = c;
          this.feet?.reset();
        },
      };
    }
    return null;
  }

  /** The speed asked of the legs, as the stairs and the load allow; the stride they take is set on the legs. */
  asks(go: Locomotion, want: number, pos: THREE.Vector3): number {
    this.make();
    const a = this.actor(), K = a.height / 1.75, arms = this.arms!;
    this.stairs = this.near(pos, 0.25 * K).find((x): x is Stairs => x.kind === 'stairs') ?? null;
    const walk = go.speedOf('Walk');
    go.stride = arms.stride;
    if (arms.busy) return 0;
    if (arms.thing) want = Math.min(want, walk * arms.pace * arms.stride);
    if (this.stairs && want > 0) {
      // a tread to a step: the stride is that of the flight, and the legs go no faster than a brisk walk's
      go.stride = Math.min(1, (2 * this.stairs.run) / (walk * 1.04)) * (arms.thing ? 1 : 1);
      want = Math.min(want, walk * go.stride * 1.25);
    }
    return want;
  }
  /** The height the body's own spot is at: up a flight, the line through the treads' noses, so it rises evenly. */
  slope(pos: THREE.Vector3, ground: number): number {
    return this.stairs && Math.abs(stairsSlope(this.stairs, pos.x, pos.z) - ground) < this.stairs.rise * 1.2 ? stairsSlope(this.stairs, pos.x, pos.z) : ground;
  }

  /** Before the character's own update. Gives true while it is on a ladder or a ledge: `at` and `yaw` say where. */
  before(sim: number, up: number): boolean {
    this.make();
    this.arms!.update(sim);
    if (this.arms && !this.arms.thing && this.load) (this.load.carried = false), (this.load = null);
    const c = this.climbing;
    if (!c) return false;
    if (c instanceof LadderClimb) c.update(sim, up);
    else c.update(sim);
    this.at.copy(c.at);
    this.yaw = c.yaw;
    return true;
  }
  /** After it: the feet onto the ground, the hands onto what they hold. Gives true in the frame a climb is over. */
  after(sim: number): boolean {
    const c = this.climbing, feet = this.feet!;
    feet.on = this.planted && (!c || (c instanceof LadderClimb && c.done !== null));
    feet.stairs = this.stairs;
    feet.update(sim);
    // up a flight the trunk leans into it, down it a little back
    const a = this.actor(), up = this.stairs ? this.stairs.dir.x * Math.sin(a.root.rotation.y) + this.stairs.dir.z * Math.cos(a.root.rotation.y) : 0;
    const lean = this.stairs && !c ? (up > 0.3 ? -8 : up < -0.3 ? 3 : 0) : 0;
    this.lent += (lean - this.lent) * Math.min(1, 6 * sim);
    if (Math.abs(this.lent) < 0.05 && !lean) this.lent = 0;
    this.arms!.lean = this.lent + this.tilt.back;
    this.arms!.aside = this.tilt.aside;
    this.arms!.pose();
    if (!c) return false;
    c.pose();
    if (!c.done) return false;
    this.climbing = null;
    feet.reset();
    return true;
  }
  /** Knocked about: what was carried is let go of where it is. */
  struck(): void {
    const thing = this.arms?.drop();
    if (thing && this.load) {
      this.load.object.position.y = this.floorAt(thing.position.x, thing.position.z) + this.load.size.y / 2;
      this.load.carried = false;
      this.load = null;
    }
    this.climbing = null;
  }
  who(): string {
    const c = this.climbing;
    return c ? (c instanceof LadderClimb ? 'ladder' : `ledge: ${c.way}`) : this.arms?.thing ? `carrying ${this.load?.name} (${this.arms.way}, load ${this.arms.load.toFixed(2)})` : this.stairs ? 'stairs' : '';
  }
}
