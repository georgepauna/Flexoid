// Scenes of what a body does against a world: planted feet, stairs, ladders, ledges, loads, boxes, others in the way, blows,
// aim, cloth and the view of who plays. (native/src/test/world_worldA.cpp is the same for the C++.)
import { Euler, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { BoneName } from '../../src/core/bones';
import type { Flexoid } from '../../src/Flexoid';
import type { ClipName } from '../../src/anim/clips';
import { GAIT } from '../../src/anim/going';
import { elbowOf } from '../../src/anim/reach';
import { Locomotion } from '../../src/locomotion';
import { Carrier } from '../../src/world/carry';
import { LadderClimb, LedgeClimb } from '../../src/world/climb';
import { alongStairs, carryWay, FLAT, ledgeWay, onRung, onTread, rungHeight, rungNear, stairsGround, stairsSlope } from '../../src/world/contact';
import type { Carryable, Ladder, Ledge, Stairs, Terrain } from '../../src/world/contact';
import { armWithin, clampHip, clipsOwn, forget, handClear, handEnd, handTo, leanTrunk, leg, legWithin, madeOf, shiftBone, stepEnd, stepped, stepTo, stillOurs, turnBone, turnChest, turnHead } from '../../src/world/legs';
import { Planter } from '../../src/world/plant';
import { BODIES, type Body, DT, figure, type Scene, type Tale } from './world';

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const about = (axis: Vector3, angle: number) => new Quaternion().setFromAxisAngle(axis, angle);
const X = v(1, 0, 0), Y = v(0, 1, 0), Z = v(0, 0, 1);
const face = (o: Object3D, yaw: number) => o.quaternion.setFromEuler(new Euler(0, yaw, 0));
const where = (f: Flexoid, bone: BoneName) => f.getBone(bone).getWorldPosition(new Vector3());
/** The same for each of the three bodies. */
const each = (name: string, play: (t: Tale, body: Body) => void): Scene[] => (Object.keys(BODIES) as Body[]).map((body) => [`${name} ${body}`, (t) => play(t, body)]);

/** A body on its feet in a world, moved at the speed its legs give. */
class Walk {
  readonly f: Flexoid;
  readonly go: Locomotion;
  readonly feet: Planter;
  yaw = 0;
  constructor(body: Body, terrain: Terrain = FLAT) {
    this.f = figure(body);
    this.go = new Locomotion(this.f);
    this.feet = new Planter(this.f, terrain);
  }
  step(want: number, turn = 0): void {
    const speed = this.go.update(DT, want), at = this.f.object.position;
    face(this.f.object, (this.yaw += turn * DT));
    at.x += Math.sin(this.yaw) * speed * DT;
    at.z += Math.cos(this.yaw) * speed * DT;
  }
  /** The clips, then the feet; and what is held of it. */
  end(t: Tale): void {
    this.f.update(DT);
    this.feet.update(DT);
    this.held(t);
  }
  held(t: Tale): void {
    t.touches(this.feet.contacts);
    t.say('sink', this.feet.sink);
    t.step(this.f);
  }
}

// ---- the world itself --------------------------------------------------------------------------------------------------------
const STAIRS: Stairs = { kind: 'stairs', origin: v(2, 0.5, 1), dir: v(0.6, 0, 0.8), rise: 0.17, run: 0.3, count: 5, width: 1.2 };
const LADDER: Ladder = { kind: 'ladder', base: v(1, 0, 2), facing: v(0, 0, 1), top: 2.8, spacing: 0.28, first: 0.28, width: 0.46, over: 1 };
function sums(): Scene[] {
  return [
    ['sums stairs', (t) => {
      for (let i = 0; i < 24; i++) for (let j = 0; j < 9; j++) {
        const x = 1.4 + i * 0.09, z = 0.7 + j * 0.23;
        t.say('at', alongStairs(STAIRS, x, z), stairsGround(STAIRS, x, z), stairsSlope(STAIRS, x, z), FLAT.ground(x, z));
        for (const [heel, toe] of [[0.06, 0.2], [0.19, 0.07], [0.2, 0.25]]) { const p = onTread(STAIRS, x, z, heel, toe, { x: 0, z: 0 }); t.say('tread', p.x, p.z); }
        t.step();
      }
    }],
    ['sums ladder', (t) => { for (let i = -3; i < 14; i++) t.say('rung', rungHeight(LADDER, i), rungNear(LADDER, i * 0.31), onRung(LADDER, i, i * 0.02, new Vector3())), t.step(); }],
    ['sums ledge', (t) => { for (const body of [1.2, 1.75, 1.95]) for (let h = 0.1; h < 3.2; h += 0.1) t.say(ledgeWay(h, body) ?? 'none', h), t.step(); }],
    ['sums load', (t) => {
      const sizes = [[0.2, 0.25, 0.2], [0.3, 0.32, 0.3], [0.46, 0.36, 0.36], [0.75, 0.62, 0.5], [0.5, 0.5, 0.45], [0.1, 1.9, 0.1], [1.4, 0.2, 0.7]];
      for (const [w, h, d] of sizes) for (const mass of [0.5, 3, 9, 28, 60]) for (const handle of [false, true]) for (const body of [1.2, 1.75, 1.95]) for (const own of [undefined, 45]) {
        const c: Carryable = { kind: 'carry', size: v(w, h, d), mass, handle, at: v(2, h / 2, 1), yaw: 0.3 }, { way, load } = carryWay(c, body, own);
        t.say(way, load);
        for (const from of [v(2.2, 0, 3), v(4, 0.1, 1.2), v(-1, 0, 0.5)]) { const s = Carrier.stand(c, from, body); t.say('stand', s.at, s.yaw); }
        t.step();
      }
    }],
  ];
}

// ---- limbs laid over a clip ----------------------------------------------------------------------------------------------------
const LEG: BoneName[] = ['RightUpperLeg', 'RightLowerLeg', 'RightFoot'];
function limbs(): Scene[] {
  return [
    ...each('leg to a point', (t, body) => {
      const f = figure(body), K = f.rig.K;
      f.play('Idle', { fade: 0 });
      f.update(0);
      f.object.updateMatrixWorld(true);
      const was = where(f, 'RightFoot'), to = was.clone().add(v(-0.05, 0.22, 0.18).multiplyScalar(K));
      for (let i = 0; i < 150; i++) {
        if (i === 60) f.play('Walk', { fade: 0.2 });
        f.update(i < 5 ? 0 : DT);
        f.object.updateMatrixWorld(true);
        // turned further and further round, off its place, and out of reach at the last
        const turn = i < 20 ? undefined : about(i < 100 ? Y : v(0.3, 0.9, 0.1).normalize(), Math.sin(i / 25) * 1.4);
        const at = i < 120 ? to.clone().addScaledVector(X, 0.1 * Math.sin(i / 9) * K) : was.clone().add(v(0, 0, 3));
        t.say('left', stepTo(f, 'R', at, turn), stepped.short, ...LEG.map((b) => stillOurs(f.getBone(b))));
        if (i % 3) t.say('other', stepTo(f, 'L', where(f, 'LeftFoot').add(v(0.02, 0.03, 0.05)), turn));
        t.step(f);
      }
      stepEnd(f, 'R');
      stepEnd(f, 'L');
      t.say('back', ...LEG.map((b) => stillOurs(f.getBone(b))));
      t.hold(f);
    }),
    ...each('bones laid', (t, body) => {
      const f = figure(body), K = f.rig.K;
      f.play('Walk', { fade: 0 });
      for (let i = 0; i < 90; i++) {
        f.update(i % 4 ? DT : 0);
        f.object.updateMatrixWorld(true);
        const hips = f.getBone('Hips'), arm = f.getBone('LeftUpperArm'), [thigh] = leg(f, i % 2 ? 'L' : 'R');
        // the hips let down and brought back, an arm turned in the scene's frame, a thigh and its place by hand
        if (i < 60) shiftBone(hips, v(0.02 * Math.sin(i / 7), -0.05 * K, 0.01));
        else if (i === 60) clipsOwn(hips), forget(hips);
        clipsOwn(arm);
        const had = arm.quaternion.clone();
        turnBone(arm, about(Z, 0.4 * Math.sin(i / 11)));
        madeOf(arm, had);
        clipsOwn(thigh);
        const at = thigh.position.clone();
        thigh.position.x += 0.01 * K;
        madeOf(thigh, at);
        t.say('ours', stillOurs(hips), stillOurs(arm), stillOurs(thigh));
        if (i === 80) forget(arm);
        t.step(f);
      }
    }),
    ...each('trunk leant', (t, body) => {
      const f = figure(body), frame = new Matrix4();
      for (const clip of ['Walk', 'Crouch', 'Sit'] as ClipName[]) {
        f.play(clip, { fade: 0.2 });
        for (let i = 0; i < 60; i++) {
          face(f.object, i * 0.02);
          f.update(DT);
          f.object.updateMatrixWorld(true);
          const s = Math.sin(i / 10);
          if (clip === 'Sit') leanTrunk(f, f.object, 20 * s, 10, 40 * s, { matrixWorld: frame.makeRotationFromEuler(new Euler(0.4, i * 0.02, 0)) });
          else leanTrunk(f, f.object, 30 * s, 25 * Math.cos(i / 8), i > 30 ? 90 * s : 0);
          turnChest(f, f.object, 70 * s, 12 * s);
          turnHead(f, f.object, 100 * Math.cos(i / 12), 50 * s);
          t.step(f);
        }
      }
      f.update(0);
      leanTrunk(f, f.object, 0), turnChest(f, f.object, 0), turnHead(f, f.object, 0);
      t.hold(f);
    }),
    ...each('hand to a point', (t, body) => {
      const f = figure(body), K = f.rig.K;
      f.play('Idle', { fade: 0 });
      let side: Vector3 | undefined;
      for (let i = 0; i < 300; i++) {
        if (i === 150) f.play('Walk', { fade: 0.2 });
        f.update(DT);
        f.object.updateMatrixWorld(true);
        const s = Math.sin(i / 17), c = Math.cos(i / 23), at = v(-0.3 + 0.3 * s, 1.1 + 0.5 * c, 0.35 + 0.15 * s).multiplyScalar(K);
        // palm down over something up and ahead, the fingers pointing on; and turned about as it goes
        const turn = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(v(0, -0.2, -1).normalize(), v(0, 1, -0.2).normalize(), X)).premultiply(about(Y, 0.8 * s));
        const w = Math.min(1, (i % 50) / 30);
        const how = [undefined, { turn }, { turn, firm: false }, { turn, pole: v(-1, -0.5, 0) }, { wrist: true, turn, whole: true }, { pole: v(-0.2, -1, -0.3), again: true }][Math.floor(i / 50)];
        t.say('left', handTo(f, 'R', at, w, how));
        // the other, held to where its elbow was
        if (i % 97 === 96) handClear(f, 'L'), t.say('clear', f.grips.L.getWorldPosition(new Vector3()));
        const other = v(0.25 + 0.1 * c, 1.2 - 0.6 * s, 0.4 * Math.abs(c)).multiplyScalar(K), near = i > 40 ? side : undefined;
        t.say('left', handTo(f, 'L', other, 1, { turn: i % 60 < 30 ? turn : undefined, near, most: near ? (i % 5 ? 0.05 : 0) : undefined, pin: i > 250 ? v(1, -0.2, -0.4) : undefined }));
        const e = elbowOf(f, 'L');
        side = e?.side.clone();
        t.say('elbow', side);
        t.step(f);
      }
      handEnd(f, 'R');
      handEnd(f, 'L');
      t.hold(f);
    }),
    ...each('limbs between two clips', (t, body) => {
      const f = figure(body);
      for (const clip of ['Kick', 'Carry', 'ClimbUp', 'SitGround', 'Cheer', 'Jump'] as ClipName[]) {
        f.play(clip, { fade: 0.4 });
        for (let i = 0; i < 30; i++) {
          f.update(DT);
          f.object.updateMatrixWorld(true);
          for (const h of ['L', 'R'] as const) legWithin(f, h), armWithin(f, h);
          t.step(f);
        }
      }
    }),
    ['sums hip', (t) => {
      for (let i = 0; i < 200; i++) {
        const q = about(v(Math.sin(i), Math.cos(i * 1.7), Math.sin(i * 0.6 + 1)).normalize(), ((i % 23) / 23) * 3);
        t.say('hip', clampHip(i % 2 === 1, q, (i * 7) % 150), q), t.step();
      }
    }],
  ];
}

// ---- feet ----------------------------------------------------------------------------------------------------------------------
function feet(): Scene[] {
  return [
    ...each('planted through speeds', (t, body) => {
      const w = new Walk(body);
      for (let i = 0; i < 480; i++) w.step(1.6 * (1 + 0.8 * Math.sin(i / 90))), w.end(t);
    }),
    ...each('planted round a bend', (t, body) => {
      const w = new Walk(body);
      for (let i = 0; i < 300; i++) w.step(i < 200 ? 1.3 : 0, Math.PI / 3), w.end(t);
    }),
    ...each('planted and turned on the spot', (t, body) => {
      const w = new Walk(body);
      w.f.play('Idle', { fade: 0 });
      for (let i = 0; i < 200; i++) face(w.f.object, (w.yaw += (i < 10 ? 0 : i < 100 ? Math.PI / 3 : -2) * DT)), w.end(t);
      for (let i = 0; i < 200; i++) w.step(1.2, 2.6), w.end(t);
    }),
    ...each('planted in clips', (t, body) => {
      const w = new Walk(body);
      for (const clip of ['Swim', 'Hang', 'Idle', 'Kick', 'Dance', 'Crouch'] as ClipName[]) {
        w.f.play(clip, { fade: 0.2 });
        for (let i = 0; i < 40; i++) w.end(t);
      }
    }),
    ...each('planted over a step and a pit', (t, body) => {
      const w = new Walk(body, { ground: (_x, z) => (z > 1.5 && z < 2.7 ? -0.15 : z > 3.5 && z < 4.2 ? -3 : z > 5 ? 0.12 : 0) });
      for (let i = 0; i < 360; i++) w.step(1.3), w.end(t);
    }),
    ...each('planted on a slope', (t, body) => {
      const terrain: Terrain = { ground: (_x, z) => -0.35 * z }, w = new Walk(body, terrain);
      for (let i = 0; i < 240; i++) w.step(w.go.speedOf('Run')), (w.f.object.position.y = terrain.ground(0, w.f.object.position.z)), w.end(t);
    }),
    ...each('planted on a belt, stopped, let go and put elsewhere', (t, body) => {
      const w = new Walk(body, { ground: (x) => (x > 0.05 ? 0.06 : 0), motion: (_x, _y, z, out) => out.set(0.1, 0, z > 0.05 ? 0.3 : -0.2) });
      for (let i = 0; i < 360; i++) {
        w.step(i < 100 || i > 250 ? 1 : 0);
        if (i >= 60 && i < 80) { w.feet.update(0); w.held(t); if (i === 70) w.f.object.position.x += 0.1; continue; }
        if (i === 130) w.feet.on = false;
        if (i === 170) w.feet.on = true;
        if (i === 210) w.f.object.position.set(3, 0, -2), w.feet.reset();
        if (i === 300) w.feet.leash = 0.1, w.feet.give = 0.02, w.feet.drop = 0.05;
        w.end(t);
      }
    }),
    ...(['up', 'down'] as const).flatMap((way) => each(`stairs ${way}`, (t, body) => {
      const up = way === 'up', s: Stairs = { kind: 'stairs', origin: v(0, 0, 1.5), dir: v(0, 0, 1), rise: 0.17, run: 0.3, count: 8, width: 1.4 };
      const top = s.rise * s.count, end = s.origin.z + s.run * s.count;
      const w = new Walk(body, { ground: (x, z) => (z >= end ? top : Math.max(0, stairsGround(s, x, z))) }), at = w.f.object.position.set(0, up ? 0 : top, up ? 0.6 : end + 0.9);
      face(w.f.object, (w.yaw = up ? 0 : Math.PI));
      w.feet.stairs = s;
      w.go.stride = (2 * s.run) / (w.go.speedOf('Walk') * GAIT.Walk.time);
      for (let i = 0; i < 420; i++) {
        const speed = w.go.update(DT, w.go.speedOf('Walk') * w.go.stride);
        at.z += (up ? 1 : -1) * speed * DT;
        at.y = at.z < s.origin.z - 0.15 ? 0 : at.z > end + 0.15 ? top : stairsSlope(s, 0, at.z);
        w.end(t);
      }
    })),
  ];
}

// ---- climbing ------------------------------------------------------------------------------------------------------------------
function climbs(): Scene[] {
  const ladder = (t: Tale, body: Body, l: Ladder, up: (i: number) => number, frames: number) => {
    const f = figure(body), climb = new LadderClimb(f, l);
    climb.start();
    for (let i = 0; i < frames && !climb.done; i++) {
      climb.update(DT, up(i));
      f.object.position.copy(climb.at);
      face(f.object, climb.yaw);
      f.update(DT);
      climb.pose();
      t.touches(climb.contacts);
      t.step(f);
    }
    t.say(climb.done || 'still on', climb.at, climb.yaw);
    t.hold(f);
  };
  return [
    ...each('ladder up', (t, body) => ladder(t, body, LADDER, () => 1, 700)),
    ...each('ladder up and down', (t, body) => ladder(t, body, { kind: 'ladder', base: v(0, 0, 0), facing: v(1, 0, 0), top: 3, spacing: 0.3, first: 0.3, width: 0.5 }, (i) => (i < 150 ? 1 : i < 200 ? 0 : -1), 700)),
    ...[0.03, 0.2, 0.6, 1, 1.5, 2.1, 2.8].flatMap((h) => each(`ledge of ${h}`, (t, body) => {
      const ledge: Ledge = { kind: 'ledge', a: v(-1, h, 3), b: v(1, h, 3.4), inward: v(-0.2, 0, 1).normalize(), depth: 2 }, f = figure(body), climb = new LedgeClimb(f);
      f.play('Idle', { fade: 0 });
      t.say(climb.start(ledge, v(0.2, 0, 2.5)) ?? 'none');
      for (let i = 0; i < 400 && climb.way && climb.way !== 'step' && !climb.done; i++) {
        climb.update(DT);
        f.object.position.copy(climb.at);
        face(f.object, climb.yaw);
        f.update(DT);
        climb.pose();
        t.step(f);
      }
      t.say(climb.done ? 'on it' : 'not on it', climb.at);
      t.hold(f);
    })),
  ];
}

// ---- loads ---------------------------------------------------------------------------------------------------------------------
function loads(): Scene[] {
  const BOXES: [string, number[], number, boolean?][] = [
    ['pail', [0.3, 0.32, 0.3, 9], 40, true], ['cup', [0.1, 0.12, 0.1, 0.4], 0], ['box', [0.46, 0.36, 0.36, 12], 0], ['bale', [0.75, 0.62, 0.5, 9], 180], ['sack', [0.5, 0.48, 0.44, 40], -140], ['crate', [0.6, 0.3, 0.4, 16], 90],
  ];
  return BOXES.flatMap(([name, [x, h, d, mass], lies, handle]) => each(`carries a ${name}`, (t, body) => {
    const w = new Walk(body), f = w.f, arms = new Carrier(f), thing = new Object3D(), yaw = (lies * Math.PI) / 180;
    thing.position.set(0, h / 2, 1.5);
    face(thing, yaw);
    const what: Carryable = { kind: 'carry', size: v(x, h, d), mass, handle, at: thing.position.clone(), yaw }, stand = Carrier.stand(what, v(0.4, 0, 0), f.rig.params.height);
    f.object.position.copy(stand.at);
    face(f.object, (w.yaw = stand.yaw));
    f.play('Idle', { fade: 0 });
    const frame = () => {
      t.say('set', arms.update(DT));
      f.update(DT);
      arms.pose();
      t.thing('thing', thing);
      t.say('arms', arms.load, arms.busy, arms.stride, arms.pace);
      t.step(f);
    };
    t.say(arms.take(thing, what), stand.at, stand.yaw);
    for (let i = 0; i < 200 && arms.busy; i++) frame();
    for (let i = 0; i < 120; i++) {
      w.go.stride = arms.stride;
      w.step(Math.min(w.go.speedOf('Walk'), w.go.speedOf('Walk') * arms.pace * arms.stride), i > 60 ? 1.2 : 0);
      if (i === 90) (arms.lean = -6), (arms.aside = 4);
      frame();
    }
    w.go.reset();
    f.play('Idle', { fade: 0.2 });
    for (let i = 0; i < 20; i++) frame();
    arms.put();
    for (let i = 0; i < 200 && arms.thing; i++) frame();
    // and once more, knocked out of the arms
    arms.lean = arms.aside = 0;
    arms.take(thing, { ...what, at: thing.position, yaw });
    for (let i = 0; i < 100; i++) frame();
    t.say(arms.drop() === thing ? 'dropped' : 'lost');
    for (let i = 0; i < 20; i++) frame();
  }));
}

export default function scenes(): Scene[] {
  return [...sums(), ...limbs(), ...feet(), ...climbs(), ...loads()];
}
