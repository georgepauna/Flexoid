// Scenes of what a body does against a world: planted feet, stairs, ladders, ledges, loads, boxes, others in the way, blows,
// aim, cloth and the view of who plays. (native/src/test/world_worldA.cpp is the same for the C++.)
import { Euler, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { FlexoidConfig } from '../../src/config';
import type { BoneName } from '../../src/core/bones';
import type { Flexoid } from '../../src/Flexoid';
import { CLIP_INFO, type ClipName } from '../../src/anim/clips';
import { GAIT } from '../../src/anim/going';
import { elbowOf } from '../../src/anim/reach';
import { Locomotion } from '../../src/locomotion';
import { makeProp } from '../../src/props';
import { GUN_IDS } from '../../src/props/gundata';
import { Aimer, aimWay, Pointer } from '../../src/world/aim';
import { Balancer } from '../../src/world/balance';
import { Carrier } from '../../src/world/carry';
import { LadderClimb, LedgeClimb } from '../../src/world/climb';
import { alongStairs, carryWay, FLAT, ledgeWay, onRung, onTread, rungHeight, rungNear, stairsGround, stairsSlope } from '../../src/world/contact';
import type { Carryable, Contact, Hit, Ladder, Ledge, Room, Stairs, Terrain } from '../../src/world/contact';
import { Cloth } from '../../src/world/cloth';
import { FirstPerson, workGun } from '../../src/world/firstperson';
import { armWithin, clampHip, clipsOwn, forget, handClear, handEnd, handTo, leanTrunk, leg, legWithin, madeOf, shiftBone, stepEnd, stepped, stepTo, stillOurs, turnBone, turnChest, turnHead } from '../../src/world/legs';
import { Cast, type Performer } from '../../src/world/perform';
import { Watcher } from '../../src/world/look';
import { Planter } from '../../src/world/plant';
import { Ragdoll, type Solid } from '../../src/world/ragdoll';
import { MEETS, type Met, meeting, Rooms, steer } from '../../src/world/room';
import { clearView, closeUp, type Framing, overShoulder, twoShot } from '../../src/world/shots';
import { boxIn, type Mounted, SKIN, solidWorld } from '../../src/world/solids';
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
    // (up at a slant, walking and running; then steps a stride apart, up and down, that nobody told it of)
    ...each('planted on a slant and over single steps', (t, body) => {
      const slant: Terrain = { ground: (x, z) => 0.3 * x + 0.22 * z }, a = new Walk(body, slant);
      for (let i = 0; i < 200; i++) a.step(i < 30 ? 0 : a.go.speedOf(i < 120 ? 'Walk' : 'Run'), 0.3), (a.f.object.position.y = slant.ground(a.f.object.position.x, a.f.object.position.z)), a.end(t);
      const high = (z: number) => (z > 1 ? 0.18 : 0) + (z > 2.4 ? 0.18 : 0) - (z > 3.8 ? 0.18 : 0) - (z > 5.2 ? 0.18 : 0);
      const b = new Walk(body, { ground: (_x, z) => high(z) });
      for (let i = 0; i < 300; i++) {
        b.step(b.go.speedOf('Walk'));
        const z = b.f.object.position.z;
        b.f.object.position.y = (high(z - 0.3) + high(z - 0.1) + high(z + 0.1) + high(z + 0.3)) / 4;
        b.end(t);
      }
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

// ---- what is solid -------------------------------------------------------------------------------------------------------------
function solid(): Scene[] {
  return [
    ['solid boxes', (t) => {
      t.say('sizes', SKIN, MEETS.brush, MEETS.bump);
      const out = (): Hit => ({ t: 0, depth: 0, normal: new Vector3(), by: null });
      const solids: Solid[] = [{ at: v(0, 0, 0), size: v(1, 0.8, 0.6), yaw: 0.4 }, { at: v(0.2, 0.1, 0.1), radius: 0.4, height: 1.2 }, { at: v(-0.3, -0.5, 0), size: v(0.2, 2, 0.9) }];
      for (const [which, s] of solids.entries()) for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) for (let k = 0; k < 6; k++) {
        const hit = out(), into = boxIn({ at: v(-0.9 + i * 0.35, -0.1 + j * 0.31, -0.8 + k * 0.33), size: v(0.3, 0.2, 0.5), turn: about(v(0.3, 0.8, 0.2).normalize(), i * 0.5 + k * 0.2) }, s, hit);
        t.say(`${which}`, into ? hit.depth : null, into ? hit.normal : null), t.step();
      }
    }],
    ['solid world', (t) => {
      const cupboard = new Object3D(), chair = new Object3D(), bag = new Object3D(), scene = new Object3D();
      cupboard.position.set(1, 0, 2);
      face(cupboard, 0.5);
      chair.position.set(-1, 0, 1);
      chair.scale.x = -1;
      scene.add(cupboard, chair, bag);
      const world: (Solid | Mounted)[] = [{ on: cupboard, at: [0, 1, 0.1], size: [0.9, 0.05, 0.5] }, { on: cupboard, size: [0.05, 2, 0.5] }, { on: chair, at: [0.2, 0, 0], size: [0.5, 0.45, 0.5] }, { on: bag, size: [0.2, 0.2, 0.2] }];
      world.push({ at: v(0, 0, 3), size: v(3, 0.75, 0.8) }, { at: v(2, 0, 0), radius: 0.3, height: 1.5 });
      const terrain = solidWorld(world, { ground: (x) => 0.1 * x }), out: Hit = { t: 0, depth: 0, normal: new Vector3(), by: null };
      for (let i = 0; i < 120; i++) {
        // the cupboard is turned, the chair is pushed, the bag is carried by, and a post is put there later
        face(cupboard, 0.5 + i * 0.01);
        chair.position.x += 0.02;
        bag.position.set(-1 + i * 0.03, 0.5 + 0.3 * Math.sin(i / 15), 1.5);
        if (i === 80) world.push({ at: v(0.4, 0, 1.4), radius: 0.1, height: 2 });
        if (i === 100) world.splice(1, 1);
        for (const skip of [[], [bag], [bag, chair]]) for (const s of terrain.solids!(skip)) t.say('solid', s.at, 'size' in s ? s.size : [s.radius, s.height], 'size' in s ? (s.yaw ?? 0) : 0);
        const box = { at: bag.position.clone(), size: v(0.2, 0.2, 0.2), turn: about(v(0.6, 0.8, 0), i * 0.05) };
        const which = (by: unknown) => terrain.solids!().indexOf(by as Solid);
        for (const to of [v(2.5, 0.6, 2.5), v(-1, 0.3, 0.5), v(0, 0.2, 3), box.at.clone().add(v(0, 0.01, 0))]) {
          const hit = terrain.sweep!(box, to, [bag], out);
          t.say('sweep', hit?.t, hit?.depth, hit?.normal, hit && which(hit.by));
        }
        const hit = terrain.overlap!(box, i % 2 ? [bag] : [], out);
        t.say('in', hit?.depth, hit?.normal, hit && which(hit.by), terrain.ground(1.5, 0));
        t.step();
      }
    }],
  ];
}

// ---- others in the way -----------------------------------------------------------------------------------------------------------
const room = (x: number, z: number, vx = 0, vz = 0, mass = 70): Room => ({ at: v(x, 0, z), radius: 0.28, height: 1.75, going: v(vx, 0, vz), mass });
function told(t: Tale, m: Met, all: readonly Met[]): void {
  t.say('met', m.push, m.shove, m.slow, m.pivot, m.turn, m.lean);
  for (const e of m.events) t.say(e.kind, all.indexOf(e.with), e.speed, e.at, e.normal), t.touches([e.contact]);
}
/** Bodies that go as they mean to, as a game would run them: move, resolve, push. */
function crowd(t: Tale, rooms: Room[], seconds: number, set?: (mets: Met[], all: Rooms) => void, each?: (i: number, mets: Met[], all: Rooms) => void): void {
  const all = new Rooms(), mets = rooms.map((r) => all.add(r)), want = rooms.map((r) => r.going.clone()), shove = rooms.map(() => new Vector3());
  set?.(mets, all);
  for (let i = 0; i < seconds * 60; i++) {
    each?.(i, mets, all);
    mets.forEach((m, k) => m.room.at.addScaledVector(want[k], m.slow * DT).addScaledVector(shove[k].multiplyScalar(Math.exp(-DT / 0.15)), DT));
    all.update(DT);
    mets.forEach((m, k) => (m.room.at.add(m.push), shove[k].add(m.shove), told(t, m, mets), t.say('at', m.room.at)));
    t.step();
  }
}
function rooms(): Scene[] {
  return [
    ['met in passing', (t) => {
      for (let i = 0; i < 24; i++) for (const [z, vx, vz, theirs, up, ahead] of [[-0.6, 0, 1.4, 0, 0], [-1.5, 0.3, 4.5, -1.4, 0], [-0.5, 0, 0, 0, 0], [0.6, 0, -1.4, 0, 0], [-0.6, 0, 1.4, 0, 3], [-1.2, -0.2, 1.4, -1, 0.5, 1.6]]) {
        const other = room(i * 0.05 - 0.2, 0, 0, theirs, 90);
        other.at.y = up;
        const p = meeting(room(0, z, vx, vz), other, ahead);
        t.say(p.kind, p.t, p.miss, p.overlap, p.closing, p.normal, p.side, p.touching), t.step();
      }
    }],
    ...[1.4, 4.5, 7].flatMap((speed) => [0, 0.03, 0.15, 0.3, 0.45, 0.55, 0.7].map((off): Scene => [`met at ${speed}, ${off} aside`, (t) => {
      for (const [ma, mb] of [[70, 70], [45, 110], [110, 45]]) for (const theirs of [0, -1.4, -speed, speed * 0.4]) crowd(t, [room(0, -2, 0, speed, ma), room(off, 0, 0, theirs, mb)], 2.5);
    }])),
    ['met by one who stands his ground, faces, lies, goes', (t) => {
      crowd(t, [room(0, -1.5, 0, 1.4), room(0.25, 0, 0, -1.4)], 2, (m) => (m[1].planted = true));
      crowd(t, [room(0, -2, 0, 4.5, 90), room(0, 0, 0, 0, 60)], 1, (m) => (m[1].yaw = Math.PI));
      crowd(t, [room(2, 0, -4.5, 0), room(0, 0)], 1, (m) => (m[1].yaw = 0));
      crowd(t, [room(0, -1.5, 0, 1.4), room(0, 0)], 2, (m) => (m[1].away = true));
      crowd(t, [room(0, -1.5, 0, 1.4), room(0, 0)], 3, undefined, (i, m, all) => i === 90 && all.remove(m[1]));
      crowd(t, [room(0, -2, 0, 1.4), room(0, 0)], 2, (_m, all) => (all.ahead = 1.5));
    }],
    ['met in a row, in a heap, three from three sides', (t) => {
      crowd(t, [room(0, 0), room(0.56, 0), room(1.1195, 0)], 1);
      crowd(t, [room(0, 0), room(0.3, 0), room(0.6, 0.05)], 1);
      crowd(t, [room(0, 0), room(0, 0), room(0, 0)], 1);
      crowd(t, [room(0, -2, 0, 1.4), room(0, 0), room(0, 0.56)], 3);
      crowd(t, [room(0, -2, 0, 4.5, 60), room(0.2, 0, 0, -1.4, 80), room(-0.3, 1, 0.3, -1, 70)], 2);
    }],
    ...[1, 0.5, 0.3, 0].map((care): Scene => [`steers with a care of ${care}`, (t) => {
      for (const others of [[room(0, 0)], [room(0, 0), room(-0.6, 0.4, 0.3, -0.5)], [room(0.3, 0, 0, -1.4)]]) {
        const me = room(0.05, -3), all = new Rooms(), mm = all.add(me), mets = [mm, ...others.map((o) => all.add(o))];
        mets[1].planted = true;
        for (let i = 0; i < 300 && me.at.z < 2; i++) {
          steer(me, others, v(-me.at.x * 0.5, 0, 1.4), care, 1.6, me.going);
          me.at.addScaledVector(me.going, mm.slow * DT);
          for (const o of others) o.at.addScaledVector(o.going, DT);
          all.update(DT);
          for (const m of mets) m.room.at.add(m.push), told(t, m, mets);
          t.say('at', me.at, me.going), t.step();
        }
      }
    }]),
  ];
}

// ---- kept on its feet ------------------------------------------------------------------------------------------------------------
function balance(): Scene[] {
  const blow = (bone: BoneName, speed: number, mass = Infinity, dir = v(0, 0, -1)): Contact => ({ bone, at: new Vector3(), blow: { dir, speed, mass } });
  const upset = (t: Tale, b: Balancer, c: Contact, braced?: number, facing?: number) => {
    const u = b.hit(c, braced, facing);
    t.say(u ? `${u.kind} ${'clip' in u ? u.clip : '-'}` : 'nothing', u && 'mirror' in u ? !!u.mirror : null, u && 'dir' in u ? u.dir : null, u && 'velocity' in u ? u.velocity : null, u && 'out' in u ? u.out : null);
  };
  const held = (t: Tale, b: Balancer) => {
    const { carry, stepped: step } = b.update(DT), { back, aside } = b.tilt(0.4);
    t.say(b.state, carry, step, back, aside, b.push, b.off, b.out, b.canRise), t.step();
  };
  return [
    ['struck', (t) => {
      for (const height of [1.2, 1.75, 1.95]) for (const bone of ['Chest', 'Head', 'Hips', 'LeftHand', 'RightLowerLeg', 'LeftFoot', 'Spine', 'RightUpperArm'] as BoneName[]) for (const speed of [0.1, 0.4, 1.1, 1.4, 1.8, 2.4, 4, 5]) for (const mass of [Infinity, 5, 70]) {
        const b = new Balancer({ height, mass: speed === 2.4 ? 100 : undefined }), i = Math.round(speed * 10);
        upset(t, b, blow(bone, speed, mass, v(Math.sin(i), 0.1, Math.cos(i)).normalize()), [undefined, 0, 1][i % 3], i % 2 ? 0.6 : undefined);
        t.say(b.state, b.push, b.off, b.out, b.limits.stand, b.limits.step, b.mass);
        // (one that is down already takes no more)
        upset(t, b, blow('Chest', 1));
        t.step();
      }
      upset(t, new Balancer({ height: 1.75 }), { bone: 'Chest', at: new Vector3() });
      for (const [x, z] of [[0, -1], [0, 1], [1, 0], [-1, 0], [0.7, 0.7]]) upset(t, new Balancer({ height: 1.75 }), blow('Chest', 1.8, Infinity, v(x, 0, z)), 0.5, 0);
    }],
    ['struck and caught again', (t) => {
      for (const [height, speed] of [[1.75, 0.5], [1.75, 1.8], [1.2, 1.2], [1.95, 2.1], [1.75, 5]]) {
        const b = new Balancer({ height });
        upset(t, b, blow('Chest', speed, Infinity, v(0.6, 0, -0.8)));
        for (let i = 0; i < 150; i++) held(t, b), i === 60 && upset(t, b, blow('Head', speed * 0.8), 0.2, 1);
      }
    }],
    ['in a wind and a gale', (t) => { for (const wind of [2, 6, 14]) { const b = new Balancer({ height: 1.75 }); for (let i = 0; i < 180; i++) i < 120 && b.shove(v(wind, 0, 1), DT), held(t, b); } }],
    ['lands', (t) => {
      for (let drop = 0.1; drop < 5; drop += 0.23) for (const speed of [0, 1.5, 3.5, 6]) for (const height of [1.2, 1.75]) { const b = new Balancer({ height }); t.say(b.land(drop, speed), Balancer.impact(drop), b.out), t.say(b.state, b.push), t.step(); }
      const b = new Balancer({ height: 1.75 });
      b.land(4, 0);
      b.down();
      for (let i = 0; i < 300; i++) held(t, b);
      b.rise();
      held(t, b);
      b.up();
      held(t, b);
    }],
  ];
}

// ---- aim -------------------------------------------------------------------------------------------------------------------------
function aims(): Scene[] {
  return [
    ['how each clip is aimed', (t) => { for (const clip of Object.keys(CLIP_INFO) as ClipName[]) t.say(`${clip} ${aimWay(clip) ?? 'none'}`), t.step(); }],
    ...each('whatever plays aimed at a point, and watched', (t, body) => {
      for (const left of [false, true]) {
        const f = figure(body, { leftHanded: left }), aim = new Pointer(f), eye = new Watcher(f), at = v(0.6, 1.9, 3);
        face(f.object, 0.5);
        for (const [under, over] of [['Walk', 'AimCrossbow'], ['Run', 'Cast'], ['GreatSlash', null], ['Channel', null], ['Lie', null], ['Idle', 'WandCast'], ['Walk', 'Punch'], ['Shoot', null]] as [ClipName, ClipName | null][]) {
          f.play(under, { fade: 0.2 });
          if (over) f.gesture(over, { fade: 0.1 });
          for (let i = 0; i < 28; i++) {
            f.update(i === 9 ? 0 : 1 / 20);
            // one that moves, comes to be behind, and is let go of
            at.x += 0.03;
            aim.at = i < 22 ? at : null;
            if (under === 'Run') (aim.on = i < 24), (aim.at = null), (aim.yaw = -20), (aim.pitch = 35 - 4 * i);
            aim.update(i === 9 ? 0 : 1 / 20);
            eye.on = i < 20 ? at : null;
            eye.chest = under === 'Lie' ? 0 : 0.8;
            eye.over = aim.aimer.weight > 0;
            eye.update(i === 9 ? 0 : 1 / 20);
            t.say('aim', aim.yaw, aim.pitch, aim.short, aim.aimer.weight, aim.aimer.home, eye.yaw, eye.down, eye.chestYaw);
            t.step(f);
          }
          aim.on = false;
          at.set(-1.5, 0.4, 2);
        }
        aim.release(), eye.release();
        t.hold(f);
      }
    }),
    ...each('aims over', (t, body) => {
    for (const left of [false, true]) {
      const f = figure(body, { leftHanded: left }), hand = left ? 'L' : 'R', gun = makeProp('carbine', { mirror: left }), aim = new Aimer(f, hand);
      face(f.object, 0.8);
      f.armed('carbine').hold(gun, hand, { fingers: false });
      for (const gait of ['Idle', 'WalkBack', 'StrafeLeft', 'Run'] as ClipName[]) {
        f.play(gait, { fade: 0 });
        f.gesture('AimGun', { fade: 0 });
        for (const [yaw, pitch, lean, weight] of [[0, 0, 0, 1], [0, 20, 0, 0.4], [0, -40, 0, 1], [45, 0, 0, 1], [0, 0, 20, 0.7], [-30, 10, -20, 1], [0, 85, 0, 1], [0, 0, 0, 0]]) for (let i = 0; i < 6; i++) {
          f.update(i === 4 ? 0 : 1 / 15);
          Object.assign(aim, { yaw, pitch, lean, weight });
          aim.update();
          t.say('short', aim.short);
          t.step(f);
        }
        aim.release();
        t.hold(f);
      }
    }
  })];
}

// ---- cloth -----------------------------------------------------------------------------------------------------------------------
function cloths(): Scene[] {
  const worn = (t: Tale, f: Flexoid, cloth: Cloth, steps: number, each?: (i: number) => void) => {
    for (let i = 0; i < steps; i++) f.update(DT), each?.(i), cloth.update(DT), t.say('cape', ...cloth.points), t.step(f);
  };
  const ROBE: FlexoidConfig['parts'] = { top: 'robe', cape: 'classic' };
  return [
    ...each('cape and robe', (t, body) => {
      const f = figure(body, { parts: ROBE }), cloth = new Cloth(f), at = f.object.position;
      t.say('has', cloth.has.cape, cloth.has.hem, cloth.has.hang);
      f.play('Idle', { fade: 0 });
      worn(t, f, cloth, 60);
      worn(t, f, cloth, 60, () => (at.z += 3.5 * DT));
      worn(t, f, cloth, 40);
      cloth.wind.set(3, 0, -4);
      worn(t, f, cloth, 60, () => face(f.object, 0.01 * at.z));
      cloth.wind.set(0, 0, 0);
      at.set(0, 0, 0);
      for (const clip of ['Run', 'Crouch', 'Kick', 'Sit', 'Walk'] as ClipName[]) f.play(clip, { fade: 0.1 }), cloth.going.set(0, 0, CLIP_INFO[clip].speed ?? 0), worn(t, f, cloth, 50);
      cloth.on = false;
      worn(t, f, cloth, 10);
      cloth.on = true;
      cloth.reset();
      worn(t, f, cloth, 20, (i) => i === 10 && at.set(5, 0, 5));
      // two frames that are longer than any, one that is none
      f.update(0.3), cloth.update(0.3), f.update(0), cloth.update(0);
      worn(t, f, cloth, 10);
    }),
    ...each('cape on uneven ground, taken off', (t, body) => {
      const f = figure(body, { parts: { ...ROBE, bottom: 'longskirt' } }), cloth = new Cloth(f, { ground: (_x, z) => (z < -0.2 ? 0.4 : 0) });
      f.play('Kneel', { fade: 0 });
      worn(t, f, cloth, 60);
      f.play('Sleep', { fade: 0 });
      worn(t, f, cloth, 60);
      f.setPart('cape', null);
      f.play('Walk', { fade: 0 });
      worn(t, f, cloth, 20);
      t.say('has', cloth.has.cape, cloth.has.hem, cloth.has.hang);
      f.setPart('top', 'tee');
      cloth.refresh();
      t.say('has', cloth.has.cape, cloth.has.hem, cloth.has.hang);
      worn(t, f, cloth, 20);
    }),
    ...each('amulet, ponytail and lantern', (t, body) => {
      const f = figure(body, { parts: { neck: 'amulet', hair: 'ponytail', hip: 'lantern', top: 'tee', bottom: 'jeans' } }), cloth = new Cloth(f), at = f.object.position;
      t.say('has', cloth.has.cape, cloth.has.hem, cloth.has.hang);
      f.play('Idle', { fade: 0 });
      worn(t, f, cloth, 60);
      worn(t, f, cloth, 60, () => (at.z += 4 * DT));
      worn(t, f, cloth, 60);
      f.play('Jump', { fade: 0 });
      worn(t, f, cloth, 60, (i) => face(f.object, i * 0.05));
      at.x += 3;
      worn(t, f, cloth, 20);
    }),
    ...each('cape on one who falls', (t, body) => {
      const f = figure(body, { parts: ROBE }), cloth = new Cloth(f), doll = new Ragdoll(f);
      f.play('Idle', { fade: 0 });
      worn(t, f, cloth, 15, () => doll.update(DT));
      doll.start({ blow: { bone: 'Chest', dir: v(0, 0, 1), speed: 3 } });
      worn(t, f, cloth, 150, () => doll.update(DT));
    }),
  ];
}

// ---- the view of who plays -------------------------------------------------------------------------------------------------------
const VIEWS = (Object.keys(CLIP_INFO) as ClipName[]).filter((n) => CLIP_INFO[n].group === 'View');
function views(): Scene[] {
  /** Arms before a camera that stands somewhere and looks somewhere. */
  const before = (body: Body, more: FlexoidConfig = {}) => {
    const f = figure(body, more), view = new FirstPerson(f), camera = new Object3D();
    camera.position.set(1, 1.6, -2);
    face(camera, 0.7);
    camera.add(view.object);
    camera.updateMatrixWorld(true);
    return { f, view, camera };
  };
  const parts = (t: Tale, o: Object3D) => o.traverse((part) => part !== o && !part.name.includes('_') && t.thing(part.name, part));
  const plays = (t: Tale, f: Flexoid, view: FirstPerson, clip: ClipName, gun: Object3D, by = 0.05) => {
    for (let at = 0; at < CLIP_INFO[clip].duration; at += by) view.update(at ? by : 0), t.say('time', view.time, view.object.position, view.object.quaternion), t.thing('gun', gun), parts(t, gun), t.step(f);
    t.hold(f);
  };
  return [
    ...GUN_IDS.flatMap((id) => each(`view with ${id}`, (t, body) => {
      const { f, view } = before(body), gun = makeProp(id);
      t.say('had', view.take(gun) ? 1 : 0);
      for (const clip of ['ViewRaise', 'ViewIdle', 'ViewAim', 'ViewFireAim', 'ViewRackAim', 'ViewUnaim', 'ViewFire', 'ViewReload'] as ClipName[]) view.play(clip), plays(t, f, view, clip, gun);
      view.empty = true;
      view.play('ViewReloadEmpty', { fade: 0 });
      plays(t, f, view, 'ViewReloadEmpty', gun, 1 / 30);
      const next = makeProp('sidearm');
      t.say('had', view.take(next) === gun ? 1 : 0, view.empty);
      view.play('ViewIdle');
      plays(t, f, view, 'ViewIdle', next, 0.2);
      view.take(null);
      view.update(DT);
      t.hold(f);
      view.dispose();
      t.say('left', f.object.parent ? 1 : 0, gun.parent ? 1 : 0, next.parent ? 1 : 0);
    })),
    ['view in every clip', (t) => {
      for (const left of [false, true]) {
        const { f, view } = before('usual', { leftHanded: left }), gun = makeProp('carbine', { mirror: left });
        view.take(gun);
        for (const clip of [...VIEWS, 'Crouch', 'AimGun'] as ClipName[]) view.play(clip), plays(t, f, view, clip, gun, 0.1);
      }
    }],
    ['view with things that leave the hand', (t) => {
      for (const left of [false, true]) for (const [clip, thing] of [['ViewThrow', 'fraggrenade'], ['ViewInject', 'injector'], ['ViewPlant', 'breachcharge'], ['ViewThrow', 'smokegrenade']] as const) {
        const { f, view } = before('usual', { leftHanded: left }), it = makeProp(thing, { mirror: left }), gun = makeProp('carbine', { mirror: left });
        view.take(gun);
        view.onLeave = (_o, m, name) => t.say(`left ${name}`, m.elements);
        view.play(clip, { fade: 0, thing: it });
        for (let i = 0; i < CLIP_INFO[clip].duration * 60 + 10; i++) view.update(DT), t.thing('gun', gun), t.thing('thing', it), parts(t, it), t.step(f);
        // and broken off with the thing in the hand
        const other = makeProp(thing, { mirror: left });
        view.play(clip, { thing: other });
        for (let i = 0; i < 40; i++) view.update(DT), t.thing('thing', other), t.step(f);
        view.play('ViewIdle', { fade: 0 });
        view.update(0);
        t.thing('gun', gun), t.thing('thing', other), t.say('held', other.parent ? 1 : 0);
        t.hold(f);
      }
    }],
    ['view of guns that work by themselves', (t) => {
      const grip = new Object3D();
      grip.position.set(0.1, 0.2, 0.3);
      face(grip, 0.5);
      for (const id of GUN_IDS) for (const mirror of [false, true]) {
        const gun = makeProp(id, { mirror });
        gun.position.set(0.3, 0, 0.1);
        for (const clip of ['ViewFire', 'ViewReload', 'ViewReloadEmpty', 'ViewIdle'] as ClipName[]) for (let at = 0; at < CLIP_INFO[clip].duration; at += 0.07) for (const o of [undefined, { empty: true }]) {
          workGun(gun, CLIP_INFO[clip].works, at, at > 0.5 ? grip : null, o);
          parts(t, gun), t.step();
        }
      }
      const { view } = before('usual'), box = new Object3D();
      try { view.take(box), t.say('taken'); } catch { t.say('no gun'); }
    }],
  ];
}

// ---- shots -----------------------------------------------------------------------------------------------------------------------
function shots(): Scene[] {
  const framed = (t: Tale, name: string, s: Framing) => t.say(`${name} ${s.side ?? '-'}`, s.from, s.at, s.fov, s.yaw, ...(s.held ?? []));
  const all = (t: Tale, cast: Cast, a: Performer, b: Performer) => {
    for (const who of [a, b]) for (const size of ['face', 'bust', 'waist', 'full'] as const) for (const [side, up, fov] of [[25, 0, 24], [-40, 15, 35]]) framed(t, size, closeUp(who, { size, side, up, fov }));
    for (const [of, on] of [[a, b], [b, a]]) framed(t, 'over', overShoulder(of, on)), framed(t, 'over', overShoulder(of, on, { side: 'L', size: 'face', back: 0.8 })), framed(t, 'over', overShoulder(of, on, { side: 'R', size: 'waist' }));
    framed(t, 'both', twoShot(a, b)), framed(t, 'both', twoShot(b, a, { side: -1, fov: 40, aspect: 1, room: 0.2 }));
    for (const from of [v(0.05, 1.2, 0.02), v(1.5, 0.5, 1.4), v(0.3, 1.5, 1.6), v(3, 1, 3)]) framed(t, 'clear', clearView(cast, { from: from.clone(), at: b.eyes(), fov: 30 })), framed(t, 'clear', clearView(cast, { from: from.clone(), at: a.eyes(), fov: 30 }, 0.4));
  };
  return each('shots of two', (t, body) => {
    const cast = new Cast({ solids: [{ at: v(1.6, 0, 1.4), size: v(0.8, 1, 0.5), yaw: 0.3 }, { at: v(-1, 0, 0.5), radius: 0.3, height: 2 }] }), f = figure(body), g = figure('usual'), ann = cast.add(f), ben = cast.add(g);
    ann.place(0, 0, 0);
    ben.place(0.3, 1.6, Math.PI);
    const run = (steps: number, each?: () => void) => { for (let i = 0; i < steps; i++) cast.update(DT), each?.(), t.step(f, g); };
    run(20);
    all(t, cast, ann, ben);
    const close = closeUp(ann), both = twoShot(ann, ben), past = overShoulder(ben, ann), over = overShoulder(ann, ben, { side: 'R' });
    const again = () => {
      framed(t, 'close', closeUp(ann, {}, close)), framed(t, 'both', twoShot(ann, ben, {}, both)), framed(t, 'past', overShoulder(ben, ann, {}, past)), framed(t, 'over', overShoulder(ann, ben, {}, over));
      framed(t, 'clear', clearView(cast, { from: close.from.clone(), at: close.at.clone(), fov: close.fov }));
    };
    ann.gesture('ShakeHead');
    run(60, again);
    ann.watch(v(3, 1.5, 0.2));
    run(60, again);
    ann.watch(null);
    ann.goTo(-2, -1.5, { straight: true });
    run(150, again);
    all(t, cast, ann, ben);
  });
}

export default function scenes(): Scene[] {
  return [...sums(), ...limbs(), ...feet(), ...climbs(), ...loads(), ...solid(), ...rooms(), ...balance(), ...aims(), ...cloths(), ...views(), ...shots()];
}
