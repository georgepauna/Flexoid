import { Group, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { Flexoid, PlayOptions } from '../Flexoid';
import { CLIP_INFO, ClipName } from '../anim/clips';
import type { GunWork } from '../anim/gait';
import { GunSpot, handOn } from '../anim/view';
import { smoothstep } from '../core/math';
import { GunId, propParts, PropMove } from '../props';
import { GUNS } from '../props/gundata';

const _eye = new Vector3(), _at = new Vector3(), _way = new Vector3(), _q = new Quaternion(), _m = new Matrix4(), _n = new Matrix4(), _one = new Vector3(1, 1, 1), _s = new Vector3();
const BACK = new Vector3(0, 0, -1), ABOUT = new Quaternion(0, 1, 0, 0);

/** How far of its way a part is at `t`: straight from key to key. */
function keyed(keys: [number, number][], t: number): number {
  let i = 0;
  while (i < keys.length && keys[i][0] <= t) i++;
  if (!i) return keys[0][1];
  if (i === keys.length) return keys[i - 1][1];
  const [a, x] = keys[i - 1], [b, y] = keys[i];
  return x + ((y - x) * (t - a)) / (b - a);
}

/**
 * The moving parts of a gun (or a grenade, a charge) as a clip has them `t` seconds in (`ClipInfo.works`): every part
 * at rest, what the clip moves so far of its way, and what it puts in the other hand there, at that hand's grip point
 * (`grip`; the magazine stays a child of the gun and is only moved, so nothing changes hands in the scene). `works` is
 * null for a clip that says nothing: all at rest. `empty`: the bolt stays back, where the clip does not send it home.
 * Safe to call every frame; a thing with no such parts is left alone.
 */
export function workGun(gun: Object3D, works: GunWork[] | null | undefined, t: number, grip: Object3D | null = null, o: { empty?: boolean } = {}): void {
  const parts = propParts(gun), id = gun.userData.prop as GunId, s = gun.userData.mirrored ? -1 : 1;
  for (const [name, node] of Object.entries(parts)) {
    const mv = node.userData.moves as PropMove, w = works?.find((x) => x.part === name), locked = !!o.empty && name === 'bolt' && !!GUNS[id]?.moves.magazine;
    // (a pump gun's bolt goes with its pump and not with the shot)
    const alone = name === 'bolt' && id === 'pumpgun' && !works?.some((x) => x.part === 'handle');
    let k = w?.keys && !alone ? keyed(w.keys, t) : 0;
    if (locked && !(w?.keys && w.keys[0][1] === 1) && (!w?.keys || t >= (w.keys.find(([, v]) => v === 1)?.[0] ?? 0))) k = 1;
    const [x, y, z] = mv.slide ?? [0, 0, 0], [a, b, c] = mv.turn ?? [0, 0, 0], D = Math.PI / 180;
    node.position.set(mv.at[0] + x * k, mv.at[1] + y * k, mv.at[2] + z * k);
    node.rotation.set(a * D * k, b * D * k, c * D * k);
    const held = !!w?.held?.some(([from, to]) => t >= from && t < to);
    node.visible = held || (!mv.loose && !w?.gone?.some(([from, to]) => t >= from && t < to));
    if (!held || !grip) continue;
    // where the hand has it: as it lies on the gun, seen from where that hand would be on it there
    const f = handOn(id, name as GunSpot);
    f.p.x *= s;
    if (s < 0) f.q.set(f.q.x, -f.q.y, -f.q.z, f.q.w);
    grip.updateWorldMatrix(true, false);
    gun.updateWorldMatrix(true, false);
    _m.copy(gun.matrixWorld).invert().multiply(grip.matrixWorld).multiply(_n.compose(f.p, f.q, _one).invert()).multiply(_n.compose(_at.fromArray(mv.at), _q.identity(), _one));
    _m.decompose(node.position, node.quaternion, _s);
    node.scale.set(1, 1, 1);
  }
}

/** Clips that are in the sights, and how far into them they are. */
const SIGHTED: Partial<Record<ClipName, (u: number) => number>> = { ViewAim: (u) => smoothstep(0, 1, u), ViewUnaim: (u) => 1 - smoothstep(0, 1, u), ViewFireAim: () => 1, ViewRackAim: () => 1 };

/**
 * The view of who plays: their own arms before their own eyes. `arms` is a character built with `game: { only: 'arms' }`
 * (any other works too, and has a trunk in the way); `object` goes onto the camera, and keeps the point between the
 * character's eyes on the camera and the way it faces on the camera's own, whatever clip plays.
 *
 *     const arms = new Flexoid(config, { game: { only: 'arms' } });
 *     const view = new FirstPerson(arms);
 *     camera.add(view.object);
 *     scene.add(camera);                    // a camera's children are drawn only where the camera is in the scene
 *     view.take(pack.make('carbine')!);     // the clips are baked for this gun as they are first played
 *     view.play('ViewRaise');
 *     view.update(dt);                      // every frame, in place of arms.update(dt)
 *
 * In the sights (`ViewAim` and the clips that stay there) the gun is moved the last millimetres that the arms leave, so
 * that its sight line is the camera's own axis: the dot is the middle of the picture. What the game adds of its own,
 * sway, bob and recoil, it adds to `object` (its position and rotation are left alone).
 */
export class FirstPerson {
  /** For the camera. Its own place and turn are the game's to use. */
  readonly object = new Group();
  /** The gun has fired its last: its bolt stays back until `ViewReloadEmpty` sends it home. The game's to set. */
  empty = false;
  private gun: Object3D | null = null;
  private thing: { object: Object3D; hand: 'L' | 'R'; from: number; to: number; done: boolean } | null = null;
  private now: { name: ClipName; mirror: boolean } | null = null;

  constructor(readonly arms: Flexoid) {
    this.object.name = 'FirstPerson';
    this.object.add(arms.object);
    this.place();
  }

  /** The gun in the hands from now on (null: none), one of `GUN_IDS`, made by the library or out of a pack. The one before is given back. What plays goes on with it: play `ViewRaise` to bring it up. */
  take(gun: Object3D | null): Object3D | null {
    const had = this.gun, hand = this.arms.isLeftHanded ? 'L' : 'R';
    if (had) this.arms.release(hand);
    this.gun = gun;
    const id = gun?.userData.prop as GunId | undefined;
    if (gun && !(id && id in GUNS)) throw new Error(`Not a gun with parts that move: ${id ?? gun.name}`);
    if (gun) this.arms.armed(id!).hold(gun, hand, { fingers: false });
    this.settle(0);
    return had;
  }

  /**
   * Play a clip (the `View` ones; any other plays as it is). `thing` is what the clip handles beside the gun: a grenade
   * for `ViewThrow`, the injector for `ViewInject`, the charge for `ViewPlant`; it is in its hand from when to when the
   * clip has it there, and the gun is out of sight in a clip that has the gun's hand for it. As the clip lets go of it
   * `onLeave` hands it over with where it was in the scene, for the game to throw, or to stick to the door.
   */
  play(name: ClipName, opts: PlayOptions & { thing?: Object3D } = {}) {
    const { thing, ...rest } = opts;
    this.drop();
    const mirror = opts.mirror ?? this.arms.isLeftHanded, action = this.arms.play(name, { fade: name.startsWith('View') ? 0.08 : 0.2, ...rest, mirror });
    this.now = { name, mirror };
    if (thing) {
      const drawn = name === 'ViewThrow' ? 'L' : 'R', use = CLIP_INFO[name].hands?.[drawn];
      this.thing = { object: thing, hand: mirror ? (drawn === 'L' ? 'R' : 'L') : drawn, from: use?.from ?? 0, to: use?.to ?? Infinity, done: false };
    }
    this.settle(action.time);
    return action;
  }

  /** What a clip let go of, and where it was at that moment, in the scene. It is off the hand by then. */
  onLeave: ((thing: Object3D, at: Matrix4, clip: ClipName) => void) | null = null;

  update(dt: number): void {
    this.arms.update(dt);
    this.settle(this.time);
  }

  /** Seconds into what plays. */
  get time(): number {
    return this.arms.playTime;
  }

  /** Everything where the clip has it `t` seconds in: the hands are posed, the parts, the thing and the camera follow. */
  private settle(t: number): void {
    const name = this.now?.name, info = name ? CLIP_INFO[name] : null, gunHand = this.now?.mirror ? 'L' : 'R', other = gunHand === 'R' ? 'L' : 'R';
    if (this.gun) {
      // (a clip whose first hand has something else: the gun is away meanwhile)
      this.gun.visible = !info?.hands?.R || !!info.hands.R.also;
      workGun(this.gun, info?.works, t, this.arms.grips[other], { empty: this.empty });
    }
    const it = this.thing;
    // (what was let go still does what the clip has it do: the lever that flies off, the switch the other hand throws)
    if (it?.done) workGun(it.object, info?.works, t);
    if (it && !it.done) {
      const node = this.arms.grips[it.hand];
      if (t >= it.from && t < it.to) {
        if (it.object.parent !== node) it.object.position.set(0, 0, 0), it.object.quaternion.identity(), node.add(it.object);
        workGun(it.object, info?.works, t);
      } else if (t >= it.to) {
        it.done = true;
        if (it.object.parent === node) {
          this.object.updateWorldMatrix(true, true);
          const at = it.object.matrixWorld.clone();
          it.object.removeFromParent();
          this.onLeave?.(it.object, at, name!);
        }
      }
    }
    this.place(name ? (SIGHTED[name]?.(t / info!.duration) ?? 0) : 0);
  }

  /** The eyes onto the camera; and as far as the clip is in the sights, the sight line onto its axis. */
  private place(sighted = 0): void {
    const arms = this.arms.object;
    // a camera looks along its -Z and a character faces its own +Z
    const eye = this.arms.eyePoint(_eye, false);
    arms.quaternion.copy(ABOUT);
    arms.position.set(eye.x, -eye.y, eye.z);
    const g = this.gun, spots = g && GUNS[g.userData.prop as GunId];
    if (!g || !spots || sighted <= 0) return;
    this.object.updateWorldMatrix(true, true);
    _m.copy(this.object.matrixWorld).invert().multiply(g.matrixWorld);
    _way.set(0, 0, 1).transformDirection(_m);
    _at.fromArray(spots.eye).applyMatrix4(_m);
    _q.identity().slerp(_n4.setFromUnitVectors(_way, BACK), sighted);
    arms.quaternion.premultiply(_q);
    arms.position.applyQuaternion(_q);
    _at.applyQuaternion(_q);
    arms.position.x -= _at.x * sighted;
    arms.position.y -= _at.y * sighted;
  }

  private drop(): void {
    const it = this.thing;
    if (it && !it.done && it.object.parent === this.arms.grips[it.hand]) it.object.removeFromParent();
    this.thing = null;
  }

  /** Takes the arms and the gun apart again: they are the caller's to dispose of. */
  dispose(): void {
    this.drop();
    this.take(null);
    this.arms.object.removeFromParent();
    this.object.removeFromParent();
  }
}
const _n4 = new Quaternion();
