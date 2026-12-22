import { Bone, Matrix4, Quaternion, SkinnedMesh, Vector3 } from 'three';
import { BONE_PARENT, HANG_BONES } from '../core/bones';
import type { BoneName } from '../core/bones';
import { newStand, ON, Swing } from '../anim/hang';
import type { Flexoid } from '../Flexoid';
import { FLAT, Terrain } from './contact';
import { clipsOwn, forget, madeOf } from './legs';
import { settled } from '../anim/clips';

const CAPE = ['Cape1', 'Cape2', 'Cape3', 'Cape4'] as const;
const HEM = ['LeftHem', 'RightHem'] as const, DRAPE = [['LeftFall', 'LeftDrape'], ['RightFall', 'RightDrape']] as const;
/** The step the cloth is moved by, seconds, and the most of them in one `update`: past that it is behind and is put where it hangs. */
const H = 1 / 120, MOST = 12;
const G = 9.81;
/** How far to either side of the spine each joint of the cape may be, metres at 1.75 m. */
const SIDE = [0, 0.03, 0.09, 0.2, 0.42];

const v = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3(), air = new Vector3(), was = new Vector3(), down = new Vector3();
const q = new Quaternion(), qi = new Quaternion(), chestQ = new Quaternion(), hipsQ = new Quaternion(), parentQ = new Quaternion(), worldQ = new Quaternion(), swing = new Quaternion(), kept = new Quaternion();
const chestP = new Vector3(), hipsP = new Vector3();
const m4 = new Matrix4();
const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
};

interface Hem {
  bone: Bone;
  lower: Bone;
  /** Its knee among the legs' joints, and its side: 0 left, 1 right. */
  knee: number;
  side: number;
  /** Where the hem's end is and was, in the scene. */
  at: Vector3;
  prev: Vector3;
  /** How far below the knee the cloth ends, metres, and how far it can swing off the shin before the leg has it, radians. */
  drop: number;
  slack: number;
}

/**
 * What hangs on a flexoid, at run time: a cape, the hem of a long skirt, a robe or a coat, and what hangs by one end (a
 * necklace, a tie, a pouch at the belt, earrings, a ponytail: `HANG_BONES`).
 *
 *   const cloth = new Cloth(flexoid, terrain);
 *   // each frame, after flexoid.update(dt) and whatever else poses the body (a Planter, a Ragdoll):
 *   cloth.update(dt);
 *
 * A baked clip moves the cape as if the body went at the clip's speed through still air, and the hem as the shin. Here
 * the cape is a chain of points in the scene: it falls under gravity, is held back by the air it goes through (so it
 * trails by how the body really moves, swings on when the body stops, and goes with `wind`), is kept behind the back,
 * the seat and the legs, and lies on the ground (`Terrain.ground`) when the body does. A hem hangs from its knee the
 * same way, within what slack the cut of the cloth leaves it round the shin. What hangs by one end swings as it does in
 * a clip (`Swing`), by how the body really moves and stands. Without a `Cloth` everything is as baked.
 */
export class Cloth {
  /** Off: the bones are given back to their clips. */
  on = true;
  /** How the air moves, metres a second in the scene. */
  readonly wind = new Vector3();
  /** A speed the body has that the scene does not show (a gait played on the spot, a treadmill): the cloth trails as if it went. */
  readonly going = new Vector3();
  /** What it found to move: a cape, a hem on either leg, something that hangs by one end. */
  readonly has = { cape: false, hem: false, hang: false };
  /** The cape's joints and its end, in the scene (for a debug view and for tests). */
  readonly points: Vector3[] = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  private prev: Vector3[] = this.points.map(() => new Vector3());
  private len = [0, 0, 0, 0, 0];
  private cape: Bone[] = [];
  private hems: Hem[] = [];
  private hung: { bone: Bone; i: number }[] = [];
  private swing: Swing | null = null;
  private on3: Bone[];
  /** How the body stood a frame ago, stands now, and in the step between. */
  private stood = newStand();
  private stand = newStand();
  private now = newStand();
  private odd = false;
  private chest: Bone;
  private hips: Bone;
  private legs: Bone[];
  private K: number;
  private seen = -1;
  private fresh = true;
  private owed = 0;
  private time = 0;
  private wasOn = false;
  /** The legs' joints this frame, in the scene: hip, knee, ankle on each side. */
  /** Where the cape hangs from, a frame ago and now, and how far between them this step is. */
  private from = new Vector3();
  private to = new Vector3();
  private done = 1;
  private joint = [new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  /** How far the cloth in front of each leg lies on it this frame (`settled`). */
  private lap: [number, number] = [0, 0];

  constructor(private flex: Flexoid, public terrain: Terrain = FLAT) {
    this.K = flex.rig.K;
    this.chest = flex.getBone('Chest');
    this.hips = flex.getBone('Hips');
    this.legs = (['LeftUpperLeg', 'LeftLowerLeg', 'LeftFoot', 'RightUpperLeg', 'RightLowerLeg', 'RightFoot'] as BoneName[]).map((n) => flex.getBone(n));
    this.on3 = ON.map((n) => flex.getBone(n));
    this.refresh();
  }

  /**
   * Reads what is worn: which meshes hang on the cape's bones and how far down the cloth goes, which on a hem's and how
   * much room they leave the shin. `update` does it by itself when the meshes change.
   */
  refresh(): void {
    const K = this.K;
    let cape = false, tail = 0;
    const hang = new Set<string>();
    // per side: the lowest point of the cloth on the hem's bone, and how near the shin's line it comes at the bottom
    const low = [Infinity, Infinity], knee = [new Vector3(), new Vector3()], pts: number[][] = [[], []];
    this.flex.object.traverse((o) => {
      const mesh = o as SkinnedMesh;
      if (!mesh.isSkinnedMesh || !mesh.skeleton) return;
      const names = mesh.skeleton.bones.map((x) => x.name), c4 = names.indexOf('Cape4'), c3 = names.indexOf('Cape3'), hem = HEM.map((n) => names.indexOf(n)), drape = DRAPE.map((d) => d.map((n) => names.indexOf(n))), hangs = names.map((n) => (HANG_BONES as readonly string[]).includes(n));
      if (c4 < 0 && hem[0] < 0 && hem[1] < 0 && !hangs.includes(true)) return;
      const pos = mesh.geometry.getAttribute('position'), si = mesh.geometry.getAttribute('skinIndex'), sw = mesh.geometry.getAttribute('skinWeight');
      if (!pos || !si || !sw) return;
      const at = (i: number, out: Vector3) => out.setFromMatrixPosition(m4.copy(mesh.skeleton.boneInverses[i]).invert());
      const end = c4 >= 0 ? at(c4, a).y : 0;
      for (const s of [0, 1]) if (hem[s] >= 0) at(hem[s], knee[s]);
      for (let i = 0; i < pos.count; i++)
        for (let k = 0; k < 4; k++) {
          const w = sw.getComponent(i, k), bi = si.getComponent(i, k);
          // (a hem's cloth in front is on the bones that hang it from a lifted knee and lay it on the leg)
          if (w < 0.15) continue;
          for (const s of [0, 1]) if (bi === hem[s] || drape[s].includes(bi)) (low[s] = Math.min(low[s], pos.getY(i))), pts[s].push(pos.getX(i), pos.getY(i), pos.getZ(i));
          if (hangs[bi]) hang.add(names[bi]);
          if (w < 0.3) continue;
          if (bi === c4 || bi === c3) (cape = true), (tail = Math.max(tail, end - pos.getY(i)));
        }
    });
    this.has.cape = cape;
    this.cape = cape ? CAPE.map((n) => this.flex.getBone(n)) : [];
    for (let i = 1; i < 4; i++) this.len[i] = this.cape[i]?.position.length() ?? 0;
    this.len[4] = Math.max(0.06 * K, tail);
    for (const h of this.hems) forget(h.bone);
    this.hems = [];
    for (const s of [0, 1]) {
      if (low[s] === Infinity) continue;
      const drop = Math.max(knee[s].y - low[s], 0.12 * K);
      // the cloth in front of and behind the shin at the bottom: what it has to cross before the leg takes it along
      let near = Infinity;
      for (let i = 0; i < pts[s].length; i += 3) if (pts[s][i + 1] < low[s] + 0.3 * drop && Math.abs(pts[s][i] - knee[s].x) < 0.06 * K) near = Math.min(near, Math.abs(pts[s][i + 2] - knee[s].z));
      const room = near === Infinity ? 0.1 * K : near;
      const S = s ? 'Right' : 'Left';
      const h: Hem = { bone: this.flex.getBone(`${S}Hem`), lower: this.flex.getBone(`${S}LowerLeg`), knee: s * 3 + 1, side: s, at: new Vector3(), prev: new Vector3(), drop, slack: Math.min(Math.max(Math.atan2(room - 0.05 * K, drop) + 0.06, 0.1), 0.7) };
      this.hems.push(h);
    }
    this.has.hem = this.hems.length > 0;
    for (const h of this.hung) forget(h.bone);
    for (const n of [...hang]) if ((HANG_BONES as readonly string[]).includes(BONE_PARENT[n as BoneName]!)) hang.add(BONE_PARENT[n as BoneName]!);
    this.hung = HANG_BONES.flatMap((n, i) => (hang.has(n) ? [{ bone: this.flex.getBone(n), i }] : []));
    this.has.hang = this.hung.length > 0;
    if (this.has.hang) (this.swing ??= new Swing(this.flex.rig)).only(hang);
    this.fresh = true;
  }

  /** Puts the cloth where it hangs, still: after the character was put somewhere else. `update` does it for a jump of more than a metre. */
  reset(): void {
    this.fresh = true;
  }

  private signature(): number {
    let n = 0;
    for (const o of this.flex.object.children) n += ((o as SkinnedMesh).geometry?.id ?? 0) + 1;
    return n;
  }

  /** A point of the cape out of the body: the back, the seat, the legs seen from the side, and last the ground. */
  private clear(p: Vector3): void {
    const K = this.K, REST = 0.12 * K, J = this.joint;
    // the back: a plane behind the chest that gives way below the waist, and ends at the body's sides
    v.copy(p).sub(chestP).applyQuaternion(qi.copy(chestQ).invert());
    let side = 1 - smooth(0.2 * K, 0.32 * K, Math.abs(v.x));
    const backZ = -REST + 0.004 * K + Math.max(0, -0.26 * K - v.y) * 0.9;
    if (side > 0 && v.y < 0.32 * K && v.z > backZ) {
      v.z += (backZ - v.z) * side;
      p.copy(v.applyQuaternion(chestQ).add(chestP));
    }
    // the seat and the legs, in the hips' side view
    v.copy(p).sub(hipsP).applyQuaternion(qi.copy(hipsQ).invert());
    side = 1 - smooth(0.22 * K, 0.34 * K, Math.abs(v.x));
    if (side > 0) {
      let maxZ = Infinity;
      if (v.y > -0.24 * K && v.y < 0.3 * K) maxZ = -REST + 0.004 * K + Math.max(0, v.y - 0.12 * K) * 0.9;
      for (let l = 0; l < 2; l++)
        for (let s = 0; s < 2; s++) {
          a.copy(J[l * 3 + s]).sub(hipsP).applyQuaternion(qi);
          b.copy(J[l * 3 + s + 1]).sub(hipsP).applyQuaternion(qi);
          const r = (s ? 0.1 : 0.115) * K, dy = b.y - a.y, dz = b.z - a.z;
          const u = Math.min(Math.max(((v.y - a.y) * dy + (v.z - a.z) * dz) / (dy * dy + dz * dz || 1), 0), 1);
          const off = v.y - (a.y + dy * u);
          if (Math.abs(off) < r) maxZ = Math.min(maxZ, a.z + dz * u - Math.sqrt(r * r - off * off));
        }
      if (v.z > maxZ) {
        v.z += (maxZ - v.z) * side;
        p.copy(v.applyQuaternion(hipsQ).add(hipsP));
      }
    }
    const floor = this.terrain.ground(p.x, p.z, p.y + 0.3) + 0.025 * K;
    if (p.y < floor) p.y = floor;
  }

  /** One point of cloth a step on: what it had of motion, the air's hold on it, its weight. `hold`: how much the air has of it, 1/s. */
  private fall(p: Vector3, prev: Vector3, hold: number, flutter: number, phase: number): void {
    v.copy(p).sub(prev);
    prev.copy(p);
    // the air takes it along: still air stops it, a wind carries it, and where the body is said to be going it is left behind
    const k = Math.min(1, hold * H);
    v.x += (air.x * H - v.x) * k;
    v.y += (air.y * H - v.y) * k * 0.6;
    v.z += (air.z * H - v.z) * k;
    p.add(v);
    p.y -= G * H * H;
    // a cloth in a stream of air does not hang still in it
    if (flutter > 0) {
      const f = flutter * H * H;
      p.x += f * Math.sin(this.time * 8.2 - phase * 1.3) * (Math.abs(air.z) > Math.abs(air.x) ? 1 : 0.3);
      p.z += f * Math.cos(this.time * 11.9 - phase * 1.1) * (Math.abs(air.z) > Math.abs(air.x) ? 0.3 : 1);
      p.y += f * 0.5 * Math.sin(this.time * 6.1 - phase);
    }
  }

  private step(): void {
    const P = this.points, K = this.K;
    this.time += H;
    const wind = air.length();
    if (this.has.cape) {
      for (let i = 1; i < 5; i++) {
        // a cloth is not a whip: what one joint does more than the one above it dies away
        const k = Math.min(1, 7 * H);
        this.prev[i].x += (P[i].x - this.prev[i].x - (P[i - 1].x - this.prev[i - 1].x)) * k;
        this.prev[i].z += (P[i].z - this.prev[i].z - (P[i - 1].z - this.prev[i - 1].z)) * k;
      }
      this.prev[0].copy(P[0]);
      P[0].lerpVectors(this.from, this.to, this.done);
      for (let i = 1; i < 5; i++) {
        const depth = i / 4;
        // the air's hold: enough at a walk to lift a cape a little, at a run to lay it half out
        this.fall(P[i], this.prev[i], (1.8 + 0.18 * wind) * (0.6 + 0.4 * depth), Math.min(wind, 8) * 0.5 * depth, i);
      }
      for (let round = 0; round < 3; round++)
        for (let i = 1; i < 5; i++) {
          // each joint as far from the one above as the cloth is long
          v.copy(P[i]).sub(P[i - 1]);
          const l = v.length() || 1;
          P[i].copy(P[i - 1]).addScaledVector(v, this.len[i] / l);
          // and not folded back on itself: a cloth this heavy bends, it does not crease
          if (i > 1) {
            const least = 0.82 * (this.len[i] + this.len[i - 1]);
            v.copy(P[i]).sub(P[i - 2]);
            const far = v.length();
            if (far < least && far > 1e-6) P[i].addScaledVector(v, (least - far) / far);
          }
          // (what the body pushes out of itself is moved, not thrown: the push is no speed of the cloth's own)
          was.copy(P[i]);
          this.clear(P[i]);
          this.prev[i].addScaledVector(was.sub(P[i]), -0.9);
          // sewn on along the shoulders, it cannot swing aside as a rope would: more room the further down
          v.copy(P[i]).sub(chestP).applyQuaternion(qi.copy(chestQ).invert());
          const wide = SIDE[i] * K;
          if (Math.abs(v.x) > wide) {
            was.copy(P[i]);
            v.x = Math.sign(v.x) * wide;
            P[i].copy(v.applyQuaternion(chestQ).add(chestP));
            this.prev[i].addScaledVector(was.sub(P[i]), -0.9);
          }
        }
      // what lies on the ground or on the body is held by it
      for (let i = 1; i < 5; i++) {
        const floor = this.terrain.ground(P[i].x, P[i].z, P[i].y + 0.3) + 0.025 * K;
        if (P[i].y <= floor + 1e-4) this.prev[i].lerp(P[i], 0.35).setY(P[i].y);
      }
    }
    for (const h of this.hems) {
      this.fall(h.at, h.prev, 2.5 + 0.3 * wind, 0, 0);
      const knee = this.joint[h.knee], shin = b.copy(this.joint[h.knee + 1]).sub(knee).normalize();
      v.copy(h.at).sub(knee).normalize();
      // no further off the shin than the cut leaves room for: past that the leg has it. Where the thighs are lifted
      // the cloth in front lies on the leg (LAP_BONES) and has no room left
      const off = Math.acos(Math.min(Math.max(v.dot(shin), -1), 1)), slack = h.slack * (1 - this.lap[h.side]);
      if (off > slack) {
        c.crossVectors(shin, v);
        if (c.lengthSq() < 1e-10) v.copy(shin);
        else v.copy(shin).applyAxisAngle(c.normalize(), slack);
      }
      h.at.copy(knee).addScaledVector(v, h.drop);
      const floor = this.terrain.ground(h.at.x, h.at.z, h.at.y + 0.3) + 0.02 * K;
      if (h.at.y < floor) {
        h.at.y = floor;
        h.prev.lerp(h.at, 0.35).setY(floor);
      }
    }
  }

  private floor = (x: number, z: number, y: number): number => this.terrain.ground(x, z, y);

  /** What hangs by one end, `n` steps on: two of the cloth's at a time, which is as fine as the clips have it. */
  private swung(n: number): void {
    if (!this.has.hang) return;
    const s = this.now, o = this.stood, e = this.stand;
    for (let i = 0; i < n; i++) {
      if (!(this.odd = !this.odd)) {
        const t = (i + 1) / n;
        for (const on of ON) (s.at[on].lerpVectors(o.at[on], e.at[on], t), s.q[on].slerpQuaternions(o.q[on], e.q[on], t));
        for (let l = 0; l < 4; l++) s.legs[l].lerpVectors(o.legs[l], e.legs[l], t);
        this.swing!.step(2 * H, s, air, this.floor);
      }
    }
    for (const { bone, i } of this.hung) {
      clipsOwn(bone);
      kept.copy(bone.quaternion);
      bone.quaternion.copy(this.swing!.q[i]);
      madeOf(bone, kept);
    }
  }

  /** After the flexoid's `update` and everything else that poses the body. */
  update(dt: number): void {
    const f = this.flex;
    if (!this.on) {
      if (this.wasOn) for (const bone of [...this.cape, ...this.hems.map((h) => h.bone), ...this.hung.map((h) => h.bone)]) forget(bone);
      this.wasOn = false;
      this.fresh = true;
      return;
    }
    this.wasOn = true;
    const sig = this.signature();
    if (sig !== this.seen) (this.seen = sig), this.refresh();
    if (!this.has.cape && !this.has.hem && !this.has.hang) return;
    f.object.updateWorldMatrix(true, true);
    const P = this.points;
    this.chest.getWorldPosition(chestP);
    this.chest.getWorldQuaternion(chestQ);
    this.hips.getWorldPosition(hipsP);
    this.hips.getWorldQuaternion(hipsQ);
    this.legs.forEach((bone, i) => bone.getWorldPosition(this.joint[i]));
    this.lap = settled(v.set(0, 0, 1).applyQuaternion(this.legs[0].getWorldQuaternion(q)).y, v.set(0, 0, 1).applyQuaternion(this.legs[3].getWorldQuaternion(q)).y);
    air.copy(this.wind).sub(this.going);
    if (this.has.cape) {
      // what the clip made of the cape is read before it is changed: the chain hangs from where its first bone is
      for (const bone of this.cape) clipsOwn(bone);
      was.copy(this.to);
      this.cape[0].getWorldPosition(this.to);
      const jump = this.fresh ? Infinity : was.distanceTo(this.to);
      this.from.copy(jump > 1 ? this.to : was);
      if (jump > 1) P[0].copy(this.to);
      if (jump > 1) {
        // put somewhere else: the cloth goes with it as it hangs, or (the first time) hangs straight down the back
        if (this.fresh) {
          down.set(0, -1, 0).applyQuaternion(chestQ);
          if (down.y > -0.3) down.set(0, -1, 0);
          for (let i = 1; i < 5; i++) (P[i].copy(P[i - 1]).addScaledVector(down, this.len[i]), this.clear(P[i]));
        } else for (let i = 1; i < 5; i++) P[i].add(v.copy(this.to).sub(was));
        for (let i = 0; i < 5; i++) this.prev[i].copy(P[i]);
      }
    }
    for (const h of this.hems) {
      clipsOwn(h.bone);
      const knee = this.joint[h.knee];
      if (this.fresh || h.at.distanceTo(knee) > 1 + h.drop) (h.at.copy(this.joint[h.knee + 1]).sub(knee).setLength(h.drop).add(knee), h.prev.copy(h.at));
    }
    if (this.has.hang) {
      const s = this.stand, o = this.stood, w = this.swing!;
      for (let i = 0; i < 3; i++) (o.at[ON[i]].copy(s.at[ON[i]]), o.q[ON[i]].copy(s.q[ON[i]]), this.on3[i].getWorldPosition(s.at[ON[i]]), this.on3[i].getWorldQuaternion(s.q[ON[i]]));
      for (let i = 0; i < 4; i++) (o.legs[i].copy(s.legs[i]), s.legs[i].copy(this.joint[[0, 1, 3, 4][i]]));
      const by = v.copy(s.at.Chest).sub(o.at.Chest);
      if (this.fresh || by.length() > 1) {
        // put somewhere else: it goes along as it hangs, or (the first time) is let fall to where it hangs still
        if (!this.fresh) w.shift(by);
        for (const on of ON) (o.at[on].copy(s.at[on]), o.q[on].copy(s.q[on]));
        for (let i = 0; i < 4; i++) o.legs[i].copy(s.legs[i]);
        if (this.fresh) {
          w.reset(s);
          for (let i = 0; i < 60; i++) w.step(1 / 50, s, air, this.floor);
        }
      }
    }
    this.fresh = false;
    this.owed += Math.max(dt, 0);
    let n = Math.floor(this.owed / H);
    this.owed -= n * H;
    if (n > MOST) (n = MOST), (this.owed = 0);
    for (let i = 0; i < n; i++) ((this.done = (i + 1) / n), this.step());
    this.swung(n);
    if (this.has.cape) P[0].copy(this.to);

    // the bones turned after the points: each from the one above it by the least turn that lays it along its piece
    if (this.has.cape) {
      parentQ.copy(chestQ);
      worldQ.copy(chestQ);
      down.set(0, -1, 0).applyQuaternion(chestQ);
      for (let i = 0; i < 4; i++) {
        const bone = this.cape[i];
        d.copy(P[i + 1]).sub(P[i]).normalize();
        worldQ.premultiply(swing.setFromUnitVectors(down, d));
        down.copy(d);
        kept.copy(bone.quaternion);
        bone.quaternion.copy(q.copy(parentQ).invert().multiply(worldQ));
        madeOf(bone, kept);
        parentQ.copy(worldQ);
      }
    }
    for (const h of this.hems) {
      const knee = this.joint[h.knee], shin = b.copy(this.joint[h.knee + 1]).sub(knee).normalize();
      d.copy(h.at).sub(knee).normalize();
      h.lower.getWorldQuaternion(parentQ);
      worldQ.copy(parentQ).premultiply(swing.setFromUnitVectors(shin, d));
      kept.copy(h.bone.quaternion);
      h.bone.quaternion.copy(q.copy(parentQ).invert().multiply(worldQ));
      madeOf(h.bone, kept);
    }
    this.cape[0]?.updateWorldMatrix(false, true);
    for (const h of this.hems) h.bone.updateWorldMatrix(false, true);
    for (const h of this.hung) h.bone.updateWorldMatrix(false, true);
  }
}
