// One body kept on its feet, or not: its balance and its rag doll, for the player and for the others alike.
import * as THREE from 'three';
import { Balancer, BoneName, ClipName, Contact, Flexoid, Landing, Ragdoll, Solid, Terrain, Upset } from '../../src';
import type { Actor } from './actor';

const _hips = new THREE.Vector3();

export class Footing {
  /** The speed it is carried at by what it has not caught, this frame. */
  readonly carry = new THREE.Vector3();
  private bal: Balancer | null = null;
  private doll: Ragdoll | null = null;
  private made: Flexoid | null = null;

  /** `solids`: what the body can lie against when it is down, asked for while it is. */
  constructor(private actor: () => Actor, private terrain: Terrain, private solids: () => Solid[] = () => []) {}

  /** A character rebuilt is another body: it stands again with a balance and a doll of its own. */
  private make(): void {
    const a = this.actor();
    if (this.made === a.flex && this.bal) return;
    this.made = a.flex;
    this.bal = new Balancer({ height: a.height });
    this.doll = new Ragdoll(a.flex, this.terrain);
  }
  get balance(): Balancer {
    this.make();
    return this.bal!;
  }
  /** The doll has it: it lies, or is on its way down. */
  get limp(): boolean {
    return !!this.doll?.active && this.bal!.state !== 'rising';
  }

  /** A blow. A step's flinch is played and a fall is begun here; what came of it is for the game's own state. */
  hit(c: Contact, braced: number, yaw: number): Upset | null {
    const up = this.balance.hit(c, braced, yaw), a = this.actor();
    if (up?.kind === 'step') a.play(up.clip, { fade: 0.06, mirror: up.mirror });
    else if (up?.kind === 'fall') this.fall(up.velocity, { bone: c.bone, dir: c.blow!.dir, speed: c.blow!.speed });
    return up;
  }
  /** Off its feet with this speed. */
  fall(velocity: THREE.Vector3, blow?: { bone: BoneName; dir: THREE.Vector3; speed: number }): void {
    this.make();
    this.actor().gesture(null);
    this.doll!.start({ velocity, blow });
  }
  /** A drop met: `down` is a fall begun, with the speed it came in at. */
  land(drop: number, speed: number, velocity: THREE.Vector3): Landing {
    const how = this.balance.land(drop, speed);
    if (how === 'down') this.fall(velocity);
    return how;
  }

  /** Before the body is moved. `stepped`: a shove that went on has become steps, a stagger is due. */
  update(sim: number): { carry: THREE.Vector3; stepped: boolean } {
    return this.balance.update(sim, this.carry);
  }
  /** How the trunk shows what it is taking standing, degrees. */
  tilt(yaw: number): { back: number; aside: number } {
    const t = this.balance.tilt(yaw);
    return { back: Math.abs(t.back) < 0.05 ? 0 : t.back, aside: Math.abs(t.aside) < 0.05 ? 0 : t.aside };
  }

  /**
   * After the actor's `update`. In the frame it starts to get up it gives where the body now is and the clip that
   * gets it up: the actor is already there and playing it.
   */
  after(sim: number): { at: THREE.Vector3; yaw: number; clip: ClipName } | null {
    this.make();
    const doll = this.doll!, bal = this.bal!, a = this.actor();
    // (every frame, standing too: it is how the doll knows what motion a fall starts with)
    if (doll.active && !doll.atRest) doll.solids = this.solids();
    doll.update(sim);
    if (!doll.active || !doll.atRest || bal.state === 'rising') return null;
    if (bal.state !== 'limp') bal.down();
    if (!bal.canRise) return null;
    const how = doll.lies();
    a.root.position.copy(how.at);
    a.root.rotation.y = how.yaw;
    a.play(how.clip, { fade: 0 });
    doll.release(0.3);
    bal.rise();
    a.update(0);
    doll.update(0);
    return how;
  }
  /** Where the middle of it is while the doll has it. */
  hips(out: THREE.Vector3): THREE.Vector3 {
    return this.actor().bone('Hips', out ?? _hips);
  }
  /** It stands again. */
  up(): void {
    this.bal?.up();
  }
  /** Put back on its feet at once (sent home). */
  reset(): void {
    if (this.doll?.active) this.doll.release(0);
    this.bal?.up();
  }
}
