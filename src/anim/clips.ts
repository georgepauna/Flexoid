import { AnimationClip, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { BONE_INDEX, BONE_NAMES } from '../core/bones';
import { Rig } from '../core/rig';
import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { curve, Frame, Pose, Solver } from './pose';

export interface ClipInfo {
  label: string;
  duration: number;
  loop: boolean;
  /** Forward speed the motion implies (m/s at 1.75 m); drives the cape. */
  speed?: number;
}

const sin = Math.sin;
const cos = Math.cos;

type PoseFn = (p: Pose, t: number, u: number) => void;

/** Relaxed standing arms, shared by several clips. */
function armsDown(p: Pose, sway = 0): void {
  p.arm('L', { raise: -74, swing: 3 + sway, elbow: 14, twist: 8 });
  p.arm('R', { raise: -74, swing: 3 - sway, elbow: 14, twist: 8 });
}

const DEFS: Record<string, ClipInfo & { fn: PoseFn }> = {
  TPose: {
    label: 'T-pose',
    duration: 1,
    loop: true,
    fn: () => {},
  },

  Idle: {
    label: 'Idle',
    duration: 4,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU); // breath
      const w = sin(u * TAU * 0.5 + 0.6); // slow weight shift (half speed, mirrored below)
      const shift = sin(u * TAU) * 0.5 + sin(u * TAU * 2) * 0.12;
      void w;
      p.hips(0.012 * shift, -0.012 - 0.003 * b, 0, 1, 2 * shift, -1.2 * shift);
      p.spine(1.5 - 1.2 * b, -2 * shift, 1.6 * shift);
      p.head(-1 + 0.8 * b, 3 * sin(u * TAU + 1), -0.6 * shift);
      p.arm('L', { raise: -75 - 0.8 * b, swing: 3 + 1.5 * shift, elbow: 14 + 2 * b, twist: 8, shrug: 1.2 * b });
      p.arm('R', { raise: -75 - 0.8 * b, swing: 3 - 1.5 * shift, elbow: 14 + 2 * b, twist: 8, shrug: 1.2 * b });
      p.foot('L', { x: 0.02, yaw: 9 });
      p.foot('R', { x: -0.02, yaw: 9 });
    },
  },

  Walk: {
    label: 'Walk',
    duration: 0.96,
    loop: true,
    speed: 1.4,
    fn: (() => {
      const S = 0.7; // stride, in leg lengths
      const z = curve([[0, S / 2], [0.6, -S / 2], [0.8, 0.02], [0.94, S / 2 + 0.03]], true);
      const y = curve([[0, 0], [0.6, 0], [0.72, 0.085], [0.84, 0.07], [0.96, 0.012]], true);
      const pitch = curve([[0, -16], [0.1, 0], [0.42, 0], [0.6, 36], [0.72, 22], [0.88, -14]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        p.hips(0.02 * sin(a - 0.3), -0.036 - 0.03 * cos(2 * a), 0, 1.5, -6 * cos(a), 2.5 * sin(a));
        p.spine(2.5, 11 * cos(a), -3 * sin(a));
        p.head(-2, -5 * cos(a), 0.5 * sin(a));
        const sw = 21 * cos(a);
        p.arm('L', { raise: -78, swing: -sw + 1, elbow: 12 + 12 * Math.max(0, -cos(a - 0.4)), twist: 6 });
        p.arm('R', { raise: -78, swing: sw + 1, elbow: 12 + 12 * Math.max(0, cos(a - 0.4)), twist: 6 });
        p.foot('L', { z: z(u), y: y(u), pitch: pitch(u), yaw: 4 });
        p.foot('R', { z: z(u + 0.5), y: y(u + 0.5), pitch: pitch(u + 0.5), yaw: 4 });
      };
    })(),
  },

  Run: {
    label: 'Run',
    duration: 0.68,
    loop: true,
    speed: 4.6,
    fn: (() => {
      const z = curve([[0, 0.3], [0.17, 0.0], [0.35, -0.36], [0.5, -0.42], [0.68, -0.06], [0.86, 0.33]], true);
      const y = curve([[0, 0.0], [0.17, 0], [0.33, 0.02], [0.5, 0.3], [0.68, 0.27], [0.86, 0.12]], true);
      const pitch = curve([[0, -6], [0.17, 0], [0.35, 46], [0.5, 78], [0.68, 30], [0.86, -4]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        p.hips(0.012 * sin(a - 0.5), -0.04 + 0.032 * cos(2 * (a - 0.42 * TAU)), 0, 9, -10 * cos(a), 3 * sin(a));
        p.spine(11, 20 * cos(a), -4 * sin(a));
        p.head(-9, -9 * cos(a), 0);
        const sw = 46 * cos(a);
        p.arm('L', { raise: -74, swing: -sw + 6, elbow: 82 - 16 * cos(a), twist: 10 });
        p.arm('R', { raise: -74, swing: sw + 6, elbow: 82 + 16 * cos(a), twist: 10 });
        p.foot('L', { z: z(u), y: y(u), pitch: pitch(u) });
        p.foot('R', { z: z(u + 0.5), y: y(u + 0.5), pitch: pitch(u + 0.5) });
      };
    })(),
  },

  Jump: {
    label: 'Jump',
    duration: 1.3,
    loop: false,
    fn: (() => {
      const hipY = curve([[0, -0.012], [0.28, -0.3], [0.4, 0.02], [0.62, 0.62], [0.84, 0.0], [0.94, -0.26], [1.3, -0.012]]);
      const footY = curve([[0, 0], [0.38, 0], [0.5, 0.36], [0.62, 0.5], [0.78, 0.2], [0.85, 0], [1.3, 0]]);
      const footP = curve([[0, 0], [0.3, 0], [0.4, 40], [0.52, 55], [0.75, 25], [0.85, 0], [1.3, 0]]);
      const lean = curve([[0, 1], [0.28, 26], [0.42, -4], [0.62, 4], [0.84, 6], [0.94, 24], [1.3, 1]]);
      const armRaise = curve([[0, -75], [0.28, -60], [0.45, 55], [0.65, 40], [0.86, -40], [1.0, -62], [1.3, -75]]);
      const armSwing = curve([[0, 3], [0.28, -55], [0.45, 60], [0.65, 40], [0.9, 10], [1.3, 3]]);
      return (p: Pose, t: number) => {
        const l = lean(t);
        p.hips(0, hipY(t), -0.04 * clamp(l / 26, 0, 1), l * 0.5);
        p.spine(l * 0.7);
        p.head(-l * 0.5);
        const a = { raise: armRaise(t), swing: armSwing(t), elbow: 24, twist: 10 };
        p.arm('L', a);
        p.arm('R', a);
        p.foot('L', { x: 0.02, y: footY(t), pitch: footP(t), yaw: 8 });
        p.foot('R', { x: -0.02, y: footY(t), pitch: footP(t), yaw: 8 });
      };
    })(),
  },

  Wave: {
    label: 'Wave',
    duration: 2.6,
    loop: true,
    fn: (p, t, u) => {
      const up = smoothstep(0, 0.35, t) * (1 - smoothstep(2.2, 2.6, t));
      const wave = sin(t * TAU * 2.1) * up;
      const shift = sin(u * TAU) * 0.4;
      p.hips(0.01 * up, -0.012, 0, 1, 0, -1.5 * up);
      p.spine(1, -3 * up, -3 * up + shift);
      p.head(-2 * up, -6 * up, 5 * up + 2 * wave);
      p.arm('L', { raise: -75, swing: 3, elbow: 14, twist: 8 });
      p.arm('R', {
        raise: lerp(-75, 28, up),
        swing: 3 * (1 - up),
        twist: lerp(8, 92, up),
        elbow: lerp(14, 88, up) + 24 * wave,
        wrist: [0, 14 * wave, 0],
        shrug: 6 * up,
      });
      p.foot('L', { x: 0.02, yaw: 9 });
      p.foot('R', { x: -0.02, yaw: 9 });
    },
  },

  Dance: {
    label: 'Dance',
    duration: 2,
    loop: true,
    fn: (() => {
      const step = curve([[0, 0], [0.12, 0.07], [0.25, 0], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        const beat = Math.abs(sin(a * 2));
        const side = sin(a);
        p.hips(0.07 * side, -0.06 - 0.045 * beat, 0, 2, 8 * side, -7 * side);
        p.spine(2, -14 * side, 9 * side);
        p.head(-3 + 4 * beat, 8 * side, -4 * side);
        const pump = sin(a * 2);
        p.arm('L', { raise: -25 + 30 * side, swing: 20, fwd: 25, twist: 60, elbow: 92 + 18 * pump });
        p.arm('R', { raise: -25 - 30 * side, swing: 20, fwd: 25, twist: 60, elbow: 92 - 18 * pump });
        p.foot('L', { x: 0.06, y: step(u + 0.5), pitch: 30 * step(u + 0.5) * 10, yaw: 14 });
        p.foot('R', { x: -0.06, y: step(u), pitch: 30 * step(u) * 10, yaw: 14 });
      };
    })(),
  },

  Sit: {
    label: 'Sit',
    duration: 4,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU);
      const d = 0.512; // thigh length in leg lengths
      p.hips(0, -d + 0.03, -0.06, -4);
      p.spine(6 - b, 0, 0);
      p.head(-2 + 0.6 * b, 4 * sin(u * TAU + 1), 0);
      p.arm('L', { raise: -66, swing: 30, elbow: 52 + 2 * b, twist: 20 });
      p.arm('R', { raise: -66, swing: 30, elbow: 52 + 2 * b, twist: 20 });
      p.foot('L', { x: 0.03, z: d - 0.09, yaw: 6 });
      p.foot('R', { x: -0.03, z: d - 0.09, yaw: 6 });
    },
  },

  Attack: {
    label: 'Attack',
    duration: 1.0,
    loop: false,
    fn: (() => {
      // wind up → slash → recover
      const raise = curve([[0, -74], [0.3, 62], [0.42, 40], [0.52, -52], [0.7, -58], [1, -74]]);
      const swing = curve([[0, 3], [0.3, -30], [0.42, 30], [0.52, 62], [0.7, 46], [1, 3]]);
      const elbow = curve([[0, 14], [0.3, 105], [0.42, 60], [0.52, 12], [0.7, 24], [1, 14]]);
      const twist = curve([[0, 8], [0.3, 80], [0.52, 30], [1, 8]]);
      const across = curve([[0, 0], [0.3, -25], [0.52, 58], [0.7, 50], [1, 0]]);
      const yaw = curve([[0, 0], [0.3, -28], [0.52, 32], [0.7, 26], [1, 0]]);
      const lunge = curve([[0, 0], [0.3, -0.03], [0.52, 0.16], [0.7, 0.14], [1, 0]]);
      const drop = curve([[0, -0.012], [0.3, -0.05], [0.52, -0.13], [0.7, -0.11], [1, -0.012]]);
      return (p: Pose, t: number) => {
        const yw = yaw(t);
        p.hips(0, drop(t), lunge(t) * 0.5, 4 + 0.2 * yw, yw * 0.45);
        p.spine(6 + 0.25 * yw, yw * 0.8, 0);
        p.head(-3, -yw * 0.9, 0);
        p.arm('R', { raise: raise(t), swing: swing(t), fwd: across(t), elbow: elbow(t), twist: twist(t) });
        p.arm('L', { raise: -62, swing: -10 - yw * 0.6, elbow: 50, twist: 20 });
        p.foot('L', { x: 0.03, z: lunge(t) * 1.6, y: 0.04 * sin(clamp((t - 0.3) / 0.22, 0, 1) * Math.PI), yaw: 4 });
        p.foot('R', { x: -0.03, z: -0.1 * clamp(lunge(t) / 0.16, 0, 1), pitch: 18 * clamp(lunge(t) / 0.16, 0, 1), yaw: 22 });
      };
    })(),
  },

  Cheer: {
    label: 'Cheer',
    duration: 1.2,
    loop: true,
    fn: (() => {
      const hop = curve([[0, -0.1], [0.22, -0.02], [0.45, 0.16], [0.7, -0.02], [0.85, -0.12]], true);
      const footY = curve([[0, 0], [0.24, 0], [0.45, 0.13], [0.68, 0], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        p.hips(0, hop(u), 0, 2);
        p.spine(-4 + 3 * cos(a));
        p.head(-10 + 4 * cos(a), 0, 3 * sin(a));
        const arm = { raise: 58 + 12 * sin(a), fwd: 14, twist: 80, elbow: 28 - 18 * cos(a) };
        p.arm('L', arm);
        p.arm('R', { ...arm, raise: 58 - 12 * sin(a) });
        p.foot('L', { x: 0.03, y: footY(u), pitch: footY(u) * 300, yaw: 10 });
        p.foot('R', { x: -0.03, y: footY(u), pitch: footY(u) * 300, yaw: 10 });
      };
    })(),
  },

  Bow: {
    label: 'Bow',
    duration: 2.6,
    loop: false,
    fn: (p, t) => {
      const k = smoothstep(0.1, 0.9, t) * (1 - smoothstep(1.6, 2.4, t));
      p.hips(0, -0.012 - 0.02 * k, -0.08 * k, 22 * k);
      p.spine(42 * k);
      p.head(14 * k);
      p.arm('R', { raise: lerp(-74, -40, k), swing: lerp(3, 40, k), fwd: 40 * k, elbow: lerp(14, 105, k), twist: lerp(8, 40, k) });
      p.arm('L', { raise: lerp(-74, -60, k), swing: lerp(3, -35, k), elbow: lerp(14, 40, k), twist: 8 });
      p.foot('L', { x: 0.02, yaw: 9 });
      p.foot('R', { x: -0.02, yaw: 9 });
    },
  },
};

export type ClipName = 'TPose' | 'Idle' | 'Walk' | 'Run' | 'Jump' | 'Wave' | 'Dance' | 'Sit' | 'Attack' | 'Cheer' | 'Bow';
export const CLIP_INFO = DEFS as Record<ClipName, ClipInfo>;

const FPS = 30;
const CAPE = ['Cape1', 'Cape2', 'Cape3', 'Cape4'] as const;
const DOWN = new Vector3(0, -1, 0);

/**
 * Cape bones are not keyed by hand: a small pendulum solver hangs a chain from
 * the shoulder blades, drags it with the motion and keeps it behind the back,
 * the seat and the swinging legs. The result is baked into the clip, so it
 * plays in any engine. Lengths are the reference skeleton's, scaled by K.
 */
function solveCape(frames: Frame[], info: ClipInfo, K: number, dt: number): Quaternion[][] {
  const n = frames.length;
  const out: Quaternion[][] = frames.map(() => []);
  const dirs = CAPE.map(() => DOWN.clone());
  const speed = info.speed ?? 0;
  const passes = info.loop ? 4 : 1;
  const SEG = 0.22 * K; // spacing of the cape joints
  const TAIL = 0.5 * K; // cloth carried by the last joint
  const REST = 0.12 * K; // how far behind the spine the chain hangs at rest
  const prevP = frames[0].chestP.clone();
  const vel = new Vector3();
  const target = new Vector3();
  const local = new Vector3();
  const P = new Vector3();
  const E = new Vector3();
  const chestInv = new Quaternion();
  const hipsInv = new Quaternion();
  const q = new Quaternion();
  const swing = new Quaternion();
  const chestDown = new Vector3();
  const thigh = new Vector3();
  const shin = new Vector3();
  // legs in the hips' side view: [hipY, hipZ, kneeY, kneeZ, ankleY, ankleZ] per leg
  const legs = [new Float32Array(6), new Float32Array(6)];
  const LEG = [
    [BONE_INDEX.LeftUpperLeg, BONE_INDEX.LeftLowerLeg],
    [BONE_INDEX.RightUpperLeg, BONE_INDEX.RightLowerLeg],
  ];
  // flutter repeats with the clip, so loops stay seamless
  const duration = (n - 1) * dt;
  const w1 = (TAU * Math.max(1, Math.round(duration * 1.3))) / duration;
  const w2 = (TAU * Math.max(1, Math.round(duration * 1.9))) / duration;

  /** Push a point of the chain out of the body. */
  const collide = (fr: Frame, pt: Vector3): void => {
    // back: a plane behind the chest that gives way below the waist
    local.copy(pt).sub(fr.chestP).applyQuaternion(chestInv);
    const below = Math.max(0, -0.26 * K - local.y);
    const backZ = -REST + 0.004 * K + below * 0.9;
    if (local.z > backZ) {
      local.z = backZ;
      pt.copy(local).applyQuaternion(fr.chestQ).add(fr.chestP);
    }
    // seat and legs, seen from the side in the hips' frame
    local.copy(pt).sub(fr.hips).applyQuaternion(hipsInv);
    let maxZ = Infinity;
    if (local.y > -0.24 * K) maxZ = -REST + 0.004 * K + Math.max(0, local.y - 0.12 * K) * 0.9;
    for (const l of legs) {
      for (let s = 0; s < 2; s++) {
        const ay = l[s * 2], az = l[s * 2 + 1], by = l[s * 2 + 2], bz = l[s * 2 + 3];
        const r = (s ? 0.1 : 0.115) * K;
        const dy = by - ay, dz = bz - az;
        const u = clamp(((local.y - ay) * dy + (local.z - az) * dz) / (dy * dy + dz * dz), 0, 1);
        const cy = ay + dy * u, cz = az + dz * u;
        const off = local.y - cy;
        if (Math.abs(off) < r) maxZ = Math.min(maxZ, cz - Math.sqrt(r * r - off * off));
      }
    }
    if (local.z > maxZ) {
      local.z = maxZ;
      pt.copy(local).applyQuaternion(fr.q[BONE_INDEX.Hips]).add(fr.hips);
    }
    // floor
    if (pt.y < 0.03 * K) pt.y = 0.03 * K;
  };

  for (let pass = 0; pass < passes; pass++) {
    for (let f = 0; f < n; f++) {
      if (info.loop && f === n - 1 && pass < passes - 1) continue; // last frame repeats the first
      const fr = frames[f];
      const time = f * dt;
      vel.copy(fr.chestP).sub(prevP).divideScalar(dt * K);
      if (vel.length() > 6) vel.setLength(6);
      prevP.copy(fr.chestP);
      const hipsQ = fr.q[BONE_INDEX.Hips];
      chestInv.copy(fr.chestQ).invert();
      hipsInv.copy(hipsQ).invert();
      chestDown.copy(DOWN).applyQuaternion(fr.chestQ);
      for (let s = 0; s < 2; s++) {
        thigh.copy(DOWN).applyQuaternion(fr.q[LEG[s][0]]);
        shin.copy(DOWN).applyQuaternion(q.copy(fr.q[LEG[s][0]]).multiply(fr.q[LEG[s][1]]));
        const l = legs[s];
        l[0] = 0;
        l[1] = 0;
        l[2] = l[0] + thigh.y * 0.43 * K;
        l[3] = l[1] + thigh.z * 0.43 * K;
        l[4] = l[2] + shin.y * 0.45 * K;
        l[5] = l[3] + shin.z * 0.45 * K;
      }
      // the chain starts between the shoulder blades
      P.set(0, 0.22 * K, -REST).applyQuaternion(fr.chestQ).add(fr.chestP);
      let parentW = fr.chestQ.clone();
      for (let i = 0; i < 4; i++) {
        const depth = (i + 1) / 4;
        // gravity, drag from travel and from the body's own motion, flutter
        target.set(0, -1, 0);
        target.z -= speed * 0.13 * (0.15 + 1.3 * depth);
        target.x -= vel.x * 0.1 * (0.4 + depth);
        target.z -= vel.z * 0.1 * (0.4 + depth);
        // air catches the cloth on the way down and holds it back on the way up
        const fall = Math.max(0, -vel.y);
        target.y += fall * 0.2 * depth - Math.max(0, vel.y) * 0.03;
        target.z -= fall * 0.16 * depth;
        const fl = (0.012 + 0.03 * Math.min(speed, 5)) * depth;
        target.x += fl * 0.7 * sin(time * w1 - i * 1.3);
        target.z += fl * cos(time * w2 - i * 1.1);
        target.normalize();
        const rate = 15 / (1 + i * 0.7);
        dirs[i].lerp(target, 1 - Math.exp(-dt * rate)).normalize();
        // the body is solid: bend the segment around it
        const last = i === 3;
        for (let it = 0; it < 2; it++) {
          E.copy(P).addScaledVector(dirs[i], SEG);
          collide(fr, E);
          dirs[i].copy(E).sub(P).normalize();
          if (last) {
            E.copy(P).addScaledVector(dirs[i], TAIL);
            collide(fr, E);
            dirs[i].copy(E).sub(P).normalize();
          }
        }
        P.addScaledVector(dirs[i], SEG);
        swing.setFromUnitVectors(chestDown, dirs[i]);
        const world = swing.clone().multiply(fr.chestQ);
        out[f][i] = parentW.clone().invert().multiply(world);
        parentW = world;
      }
    }
  }
  if (info.loop) out[n - 1] = out[0].map((x) => x.clone());
  return out;
}

/** Bake a named animation for one skeleton. */
/** Finger curl per clip [left, right]: 0 flat, 0.26 relaxed, 1 fist. Clips may still override it per frame. */
const HANDS: Partial<Record<ClipName, [number, number]>> = {
  TPose: [0, 0],
  Run: [0.7, 0.7],
  Jump: [0.5, 0.5],
  Attack: [0.55, 1],
  Cheer: [0.95, 0.95],
  Wave: [0.3, 0.05],
  Sit: [0.32, 0.32],
};

export function bakeClip(name: ClipName, rig: Rig): AnimationClip {
  const def = DEFS[name];
  if (!def) throw new Error(`Unknown animation "${name}"`);
  const solver = new Solver(rig);
  const pose = new Pose();
  const n = Math.max(2, Math.round(def.duration * FPS) + 1);
  const dt = def.duration / (n - 1);
  const frames: Frame[] = [];
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    const u = def.loop && i === n - 1 ? 0 : t / def.duration;
    pose.reset();
    const hands = HANDS[name];
    if (hands) pose.fingers('L', hands[0]).fingers('R', hands[1]);
    def.fn(pose, def.loop && i === n - 1 ? 0 : t, u);
    frames.push(solver.solve(pose));
  }
  const cape = name === 'TPose' ? null : solveCape(frames, def, rig.K, dt);
  const times = new Float32Array(n);
  for (let i = 0; i < n; i++) times[i] = i * dt;
  const tracks = [];
  const hips = new Float32Array(n * 3);
  frames.forEach((f, i) => f.hips.toArray(hips, i * 3));
  tracks.push(new VectorKeyframeTrack('Hips.position', times, hips));
  for (const bone of BONE_NAMES) {
    if (bone === 'Root') continue;
    const bi = BONE_INDEX[bone];
    const ci = CAPE.indexOf(bone as (typeof CAPE)[number]);
    const values = new Float32Array(n * 4);
    const prev = new Quaternion();
    for (let i = 0; i < n; i++) {
      const q = ci >= 0 && cape ? cape[i][ci] : frames[i].q[bi];
      if (i > 0 && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      prev.copy(q);
      q.toArray(values, i * 4);
    }
    // a bone that never moves in this clip only needs its first and last key
    let still = true;
    for (let i = 4; i < values.length && still; i++) if (Math.abs(values[i] - values[i % 4]) > 1e-5) still = false;
    if (still && n > 2) {
      tracks.push(new QuaternionKeyframeTrack(bone + '.quaternion', new Float32Array([0, times[n - 1]]), new Float32Array([...values.subarray(0, 4), ...values.subarray(0, 4)])));
      continue;
    }
    tracks.push(new QuaternionKeyframeTrack(bone + '.quaternion', times, values));
  }
  return new AnimationClip(name, def.duration, tracks);
}
