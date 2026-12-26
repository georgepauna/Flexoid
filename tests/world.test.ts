import { describe, expect, it } from 'vitest';
import { Object3D, Quaternion, Vector3 } from 'three';
import '../src/node';
import { carryTrial } from '../scripts/dev/carrybox';
import { ANKLE_TURN, ankleTurn, hipRoll, withinLimits, alongStairs, Carrier, carryWay, Flexoid, FlexoidConfig, GAIT, Ladder, LadderClimb, Ledge, LedgeClimb, ledgeWay, Locomotion, onRung, onTread, Planter, PRESETS, rungNear, Stairs, stairsGround, stairsSlope, stepEnd, stepTo, Terrain } from '../src';

const DT = 1 / 60;
const at = (f: Flexoid, bone: Parameters<Flexoid['getBone']>[0]) => f.getBone(bone).getWorldPosition(new Vector3());

/** Walks a flexoid about for a while and says how fast the ball of a foot that is down goes over the ground, metres a second: on average and at worst. */
function slide(planted: boolean, want: (i: number) => number, turn = 0, frames = 480): { mean: number; n: number } {
  const f = new Flexoid(PRESETS.Scrapper), go = new Locomotion(f), feet = new Planter(f);
  feet.on = planted;
  const was = { L: new Vector3(), R: new Vector3() }, down = { L: false, R: false }, floor = f.rig.joints.LeftToes.y * f.rig.K + 0.006;
  let sum = 0, n = 0, yaw = 0;
  for (let i = 0; i < frames; i++) {
    const speed = go.update(DT, want(i));
    yaw += turn * DT;
    f.object.rotation.y = yaw;
    f.object.position.x += Math.sin(yaw) * speed * DT;
    f.object.position.z += Math.cos(yaw) * speed * DT;
    f.update(DT);
    feet.update(DT);
    f.object.updateMatrixWorld(true);
    for (const side of ['L', 'R'] as const) {
      const toes = at(f, side === 'L' ? 'LeftToes' : 'RightToes'), on = toes.y < floor;
      if (on && down[side] && i > 30) (sum += Math.hypot(toes.x - was[side].x, toes.z - was[side].z) / DT), n++;
      was[side].copy(toes);
      down[side] = on;
    }
  }
  return { mean: sum / n, n };
}

describe('a flexoid in the world', () => {
  it('takes an ankle to a point with the foot turned as it was, and gives the leg back', () => {
    const f = new Flexoid(PRESETS.Scrapper);
    f.play('Idle', { fade: 0 });
    f.update(0);
    f.object.updateMatrixWorld(true);
    const leg = (['RightUpperLeg', 'RightLowerLeg', 'RightFoot'] as const).map((b) => f.getBone(b).quaternion.clone());
    const was = at(f, 'RightFoot'), turn = f.getBone('RightFoot').getWorldQuaternion(new Quaternion()), knee = at(f, 'RightLowerLeg');
    const to = was.clone().add(new Vector3(-0.05, 0.22, 0.18));
    expect(stepTo(f, 'R', to)).toBeLessThan(1e-4);
    expect(at(f, 'RightFoot').distanceTo(to)).toBeLessThan(1e-4);
    const now = f.getBone('RightFoot').getWorldQuaternion(new Quaternion());
    expect(Math.hypot(now.x - turn.x, now.y - turn.y, now.z - turn.z, now.w - turn.w)).toBeLessThan(1e-4);
    expect(at(f, 'RightLowerLeg').z, 'the knee goes forward as the foot comes up').toBeGreaterThan(knee.z + 0.05);
    // on a clip that stands still the mixer writes nothing: the same point is the same leg, frame after frame
    for (let i = 0; i < 3; i++) {
      f.update(0);
      stepTo(f, 'R', to);
      expect(at(f, 'RightFoot').distanceTo(to)).toBeLessThan(1e-4);
    }
    // out of reach: a straight leg toward it, and the distance left told
    expect(stepTo(f, 'R', was.clone().add(new Vector3(0, 0, 3)))).toBeGreaterThan(2);
    stepEnd(f, 'R');
    (['RightUpperLeg', 'RightLowerLeg', 'RightFoot'] as const).forEach((b, i) => expect(f.getBone(b).quaternion.angleTo(leg[i])).toBeLessThan(1e-3));
  });

  it('keeps a foot that is down where it came down, through changes of speed, of gait and of heading', () => {
    // up and down through walk, jog and run, the legs played faster and slower than they were drawn
    const ramp = (i: number) => 1.6 * (1 + 0.8 * Math.sin(i / 90));
    const loose = slide(false, ramp), held = slide(true, ramp);
    expect(held.n).toBeGreaterThan(200);
    expect(loose.mean, 'as baked, the feet slide').toBeGreaterThan(0.02);
    expect(held.mean, 'planted, they all but do not').toBeLessThan(0.035);
    expect(held.mean).toBeLessThan(loose.mean / 3);
    // and round a bend: the body turns over the foot, the foot stays
    const bend = slide(true, () => 1.3, Math.PI / 3), free = slide(false, () => 1.3, Math.PI / 3);
    expect(bend.mean).toBeLessThan(0.04);
    expect(bend.mean).toBeLessThan(free.mean / 3);
  });

  it('turns over a planted foot at the hip, then a little at the ankle, and only then brings the foot round on one end of its sole', () => {
    const f = new Flexoid(PRESETS.Scrapper), feet = new Planter(f), v = new Vector3(), q = new Quaternion();
    f.play('Idle', { fade: 0 });
    const sole = () => (v.set(0, 0, 1).applyQuaternion(f.getBone('RightFoot').getWorldQuaternion(q)), Math.atan2(v.x, v.z));
    const read = () => ({ hip: hipRoll(f.getBone('RightUpperLeg').quaternion, true), ankle: ankleTurn(f.getBone('RightFoot').quaternion), sole: sole(), ball: at(f, 'RightToes') });
    const turn = (rate: number, frames: number, each?: () => void) => {
      for (let i = 0; i < frames; i++) ((f.object.rotation.y += rate * DT), f.update(DT), feet.update(DT), f.object.updateMatrixWorld(true), each?.());
    };
    turn(0, 10);
    const a = read();
    // a sixth of a turn a second for a quarter of one: the sole stays as it was put, the thigh has turned, the ankle is as it was
    turn(Math.PI / 3, 15);
    const b = read();
    expect(Math.abs(b.sole - a.sole)).toBeLessThan(0.01);
    expect(b.ball.distanceTo(a.ball)).toBeLessThan(0.004);
    expect(Math.abs(b.hip - a.hip)).toBeGreaterThan(12);
    expect(Math.abs(b.ankle - a.ankle)).toBeLessThan(1.5);
    // a walk round a bend tighter than a hip turns in a step: the ankle goes no further than an ankle turns of itself,
    // and the foot comes round on its ball, which all but stays where it is while the heel swings
    const go = new Locomotion(f);
    let most = 0, round = 0, slid = 0, last = read(), stood = false;
    for (let i = 0; i < 300; i++) {
      const speed = go.update(DT, 1.2);
      f.object.rotation.y += 2.6 * DT;
      f.object.position.x += Math.sin(f.object.rotation.y) * speed * DT;
      f.object.position.z += Math.cos(f.object.rotation.y) * speed * DT;
      turn(0, 1);
      const now = read(), down = feet.contacts.some((c) => c.bone === 'RightFoot' && c.part === 'ball');
      if (down) most = Math.max(most, Math.abs(now.ankle));
      if (down && stood && Math.abs(now.sole - last.sole) > 0.02) (round++, (slid += now.ball.distanceTo(last.ball)));
      (last = now), (stood = down);
      expect(withinLimits(f)).toEqual([]);
    }
    expect(most).toBeLessThan(ANKLE_TURN + 0.5);
    expect(round).toBeGreaterThan(5);
    expect(slid / round).toBeLessThan(0.012);
  });

  it('leaves a clip alone that has no foot on the ground, and a body that is where its clip has it', () => {
    for (const clip of ['Swim', 'Hang', 'Idle'] as const) {
      const f = new Flexoid(PRESETS.Scrapper), feet = new Planter(f);
      f.play(clip, { fade: 0 });
      for (let i = 0; i < 20; i++) {
        f.update(DT);
        const was = (['LeftUpperLeg', 'LeftLowerLeg', 'LeftFoot', 'Hips'] as const).map((b) => f.getBone(b).quaternion.clone());
        feet.update(DT);
        (['LeftUpperLeg', 'LeftLowerLeg', 'LeftFoot', 'Hips'] as const).forEach((b, k) => expect(f.getBone(b).quaternion.angleTo(was[k]), `${clip} ${b}`).toBeLessThan(clip === 'Idle' ? 0.03 : 1e-3));
      }
      expect(feet.contacts.length, clip).toBe(clip === 'Idle' ? 2 : 0);
    }
  });

  it('steps down a step, and puts no foot down a drop: over a gap the feet stay where the clip has them', () => {
    // (the body is kept level by whoever moves it: a step down takes the foot down, a pit under it does not)
    const walk = (deep: number) => {
      const f = new Flexoid(PRESETS.Scrapper), go = new Locomotion(f), feet = new Planter(f, { ground: (_x, z) => (z > 2 && z < 3.2 ? -deep : 0) });
      let low = 0, sunk = 0;
      for (let i = 0; i < 300; i++) {
        f.object.position.z += go.update(DT, 1.3) * DT;
        f.update(DT);
        feet.update(DT);
        f.object.updateMatrixWorld(true);
        low = Math.min(low, at(f, 'LeftToes').y, at(f, 'RightToes').y);
        sunk = Math.min(sunk, feet.sink);
      }
      expect(f.object.position.z).toBeGreaterThan(4);
      return { low, sunk };
    };
    const step = walk(0.15), pit = walk(3);
    expect(step.low).toBeLessThan(-0.1);
    expect(step.sunk).toBeLessThan(-0.03);
    expect(pit.low).toBeGreaterThan(-0.01);
    // (the hips give a few millimetres for the first step out of the stance, and no more)
    expect(pit.sunk).toBeGreaterThan(-0.008);
  });

  it('knows a flight of stairs: the tread under a point, the line the body goes up, and where a foot fits', () => {
    const s: Stairs = { kind: 'stairs', origin: new Vector3(2, 0.5, 1), dir: new Vector3(0, 0, 1), rise: 0.17, run: 0.3, count: 5, width: 1.2 };
    expect(alongStairs(s, 2.2, 1.45)).toEqual([expect.closeTo(0.45), expect.closeTo(0.2)]);
    expect(stairsGround(s, 2, 1.1)).toBeCloseTo(0.67);
    expect(stairsGround(s, 2, 1.31)).toBeCloseTo(0.84);
    expect(stairsGround(s, 2, 0.9)).toBe(-Infinity);
    expect(stairsGround(s, 3, 1.1)).toBe(-Infinity);
    expect(stairsSlope(s, 2, 1.15)).toBeCloseTo(0.5 + 0.17);
    // a foot whose toes would hang over the nose of a tread, or whose heel would, is moved wholly onto it
    for (const z of [1.02, 1.14, 1.29, 1.31, 1.58, 2.3]) {
      const p = onTread(s, 2, z, 0.06, 0.2, { x: 0, z: 0 }), d = p.z - 1;
      expect(Math.floor((d - 0.06) / 0.3 + 1e-6), `heel and toe on one tread from ${z}`).toBe(Math.floor((d + 0.2) / 0.3 - 1e-6));
      expect(Math.abs(p.z - z)).toBeLessThan(0.16);
    }
  });

  it('walks up stairs and down them with each foot wholly on a tread', () => {
    const s: Stairs = { kind: 'stairs', origin: new Vector3(0, 0, 1.5), dir: new Vector3(0, 0, 1), rise: 0.17, run: 0.3, count: 8, width: 1.4 };
    const top = s.rise * s.count, end = s.origin.z + s.run * s.count;
    const terrain: Terrain = { ground: (x, z) => (z >= end ? top : Math.max(0, stairsGround(s, x, z))) };
    for (const up of [true, false]) {
      const f = new Flexoid(PRESETS.Scrapper), go = new Locomotion(f), feet = new Planter(f, terrain), K = f.rig.K;
      const root = f.object.position.set(0, up ? 0 : top, up ? 0.6 : end + 0.9);
      f.object.rotation.y = up ? 0 : Math.PI;
      feet.stairs = s;
      go.stride = (2 * s.run) / (go.speedOf('Walk') * GAIT.Walk.time);
      let flat = 0;
      for (let i = 0; i < 900 && (up ? root.z < end + 0.6 : root.z > 0.9); i++) {
        const speed = go.update(DT, go.speedOf('Walk') * go.stride);
        root.z += (up ? 1 : -1) * speed * DT;
        // the body goes up the line through the noses of the treads
        root.y = root.z < s.origin.z - 0.15 ? 0 : root.z > end + 0.15 ? top : stairsSlope(s, 0, root.z);
        f.update(DT);
        feet.update(DT);
        f.object.updateMatrixWorld(true);
        for (const c of feet.contacts) {
          const side = c.bone === 'LeftFoot' ? 'Left' : 'Right', ankle = at(f, `${side}Foot`), ball = at(f, `${side}Toes`);
          const g = terrain.ground(ball.x, ball.z);
          // the ball of a foot that stands on it is on its tread, not in it or over it
          if (c.part === 'ball' && i > 30) expect(Math.abs(ball.y - g - f.rig.joints.LeftToes.y * K), `${up ? 'up' : 'down'} frame ${i}: the ball on the tread`).toBeLessThan(0.025);
          if (c.part !== 'heel' || Math.abs(ankle.y - g - f.rig.joints.LeftFoot.y * K) > 0.01) continue;
          // flat on it: heel and toes over the same tread
          const way = up ? 1 : -1, heel = ankle.z - way * 0.05 * K, toe = ball.z + way * 0.06 * K;
          expect(terrain.ground(0, heel), `${up ? 'up' : 'down'} frame ${i}: heel and toe on one tread`).toBeCloseTo(terrain.ground(0, toe), 5);
          flat++;
        }
      }
      expect(up ? root.z : -root.z, 'it got there').toBeGreaterThan(up ? end + 0.5 : -1);
      expect(flat).toBeGreaterThan(60);
    }
  });

  it('stands, walks and runs on a slope of 20 degrees and over single steps of 18 cm with what bears weight on the ground', () => {
    const steep = Math.tan((20 * Math.PI) / 180), edges = [3, 4.4, 5.8, 7.2, 8.6];
    const level = (z: number) => 0.18 * edges.filter((e) => z >= e).length;
    const lands: Record<string, { ground: (x: number, z: number) => number; body?: (z: number) => number }> = {
      up: { ground: (_x, z) => z * steep },
      down: { ground: (_x, z) => -z * steep },
      across: { ground: (x) => x * steep },
      slant: { ground: (x, z) => ((x + z) / Math.SQRT2) * steep },
      // (over an edge the body goes up in a ramp of a stride's length, as whoever moves a capsule smooths it)
      steps: { ground: (_x, z) => level(z), body: (z) => { let a = 0; for (let k = -10; k <= 10; k++) a += level(z + k * 0.035) / 21; return a; } },
    };
    for (const who of [{}, { age: 'elder' }] as const) for (const [land, { ground, body }] of Object.entries(lands)) for (const clip of ['Idle', 'Walk', 'Run'] as const) {
      const f = new Flexoid(who), go = new Locomotion(f), feet = new Planter(f, { ground }), root = f.object.position, K = f.rig.K, name = `${JSON.stringify(who)} ${land} ${clip}`;
      root.z = body ? 2 : 0;
      let bears = 0, low = 0;
      for (let i = 0; i < 240; i++) {
        root.z += go.update(DT, clip === 'Idle' ? 0 : go.speedOf(clip)) * DT;
        root.y = body ? body(root.z) : ground(0, root.z);
        f.update(DT);
        feet.update(DT);
        f.object.updateMatrixWorld(true);
        if (i < 60) continue;
        for (const c of feet.contacts) {
          // (coming down on its heel its ball is still over the ground; who stands has the whole sole on it)
          if (c.part !== 'ball' && clip !== 'Idle') continue;
          // the ball stands as high over the ground, straight out of it, as the joint of the toes does over a level floor
          const ball = at(f, c.bone === 'LeftFoot' ? 'LeftToes' : 'RightToes');
          const under = body ? ball.y - ground(0, c.at.z) : (ball.y - ground(ball.x, ball.z)) * c.normal!.y;
          expect(Math.abs(under - f.rig.joints.LeftToes.y * K), `${name}, frame ${i}: the ball on the ground`).toBeLessThan(0.025);
          bears++;
        }
        low = Math.max(low, -feet.sink);
      }
      expect(bears, `${name}: feet that bear weight`).toBeGreaterThan(15);
      expect(low, `${name}: the hips are not let down far`).toBeLessThan(0.3);
    }
  });

  it('climbs a ladder with every hand and foot on a rung, and steps off at the top', () => {
    const l: Ladder = { kind: 'ladder', base: new Vector3(1, 0, 2), facing: new Vector3(0, 0, 1), top: 2.8, spacing: 0.28, first: 0.28, width: 0.46, over: 1 };
    expect(rungNear(l, 0.9)).toBe(2);
    expect(onRung(l, 2, 0.1, new Vector3()).toArray()).toEqual([expect.closeTo(1.1), expect.closeTo(0.84), expect.closeTo(2)]);
    for (const config of [PRESETS.Scrapper, { body: { height: 1.45 } }, { body: { height: 1.95 } }]) {
      const f = new Flexoid(config), climb = new LadderClimb(f, l), K = f.rig.K;
      climb.start();
      let held = 0;
      for (let i = 0; i < 1500 && !climb.done; i++) {
        climb.update(DT, 1);
        f.object.position.copy(climb.at);
        f.object.rotation.y = climb.yaw;
        f.update(DT);
        climb.pose();
        f.object.updateMatrixWorld(true);
        for (const c of climb.contacts) {
          const hand = c.bone.endsWith('Hand');
          const p = hand ? f.grips[c.bone === 'LeftHand' ? 'L' : 'R'].getWorldPosition(new Vector3()) : at(f, c.bone === 'LeftFoot' ? 'LeftToes' : 'RightToes');
          // on the ground before the first rung, on a rail above the last, on a rung between
          const rung = (c.at.y - l.first) / l.spacing;
          if (!hand && c.at.y < 0.01) continue;
          if (c.at.y <= l.top + 1e-6) expect(Math.abs(rung - Math.round(rung)), 'a rung').toBeLessThan(1e-6);
          expect(p.distanceTo(c.at) - (hand ? 0 : f.rig.joints.LeftToes.y * K), `frame ${i} ${c.bone} is on it`).toBeLessThan(0.012);
          expect(Math.abs(p.z - l.base.z), 'in the ladder').toBeLessThan(0.012);
          expect(Math.abs(p.x - l.base.x)).toBeLessThan(l.width / 2 + 0.01);
          held++;
        }
        // never fewer than two on while it climbs
        if (i > 40 && !climb.done && climb.at.y < 2.3 && climb.at.y > 0.3) expect(climb.contacts.length, `frame ${i}`).toBeGreaterThanOrEqual(2);
      }
      expect(climb.done).toBe('top');
      expect(climb.at.y).toBeCloseTo(l.top);
      expect(climb.at.z, 'onto the floor at the top').toBeGreaterThan(l.base.z + 0.3 * K);
      expect(held).toBeGreaterThan(400);
    }
  });

  it('comes down a ladder to the ground', () => {
    const l: Ladder = { kind: 'ladder', base: new Vector3(0, 0, 0), facing: new Vector3(1, 0, 0), top: 3, spacing: 0.3, first: 0.3, width: 0.5 };
    const f = new Flexoid(PRESETS.Scrapper), climb = new LadderClimb(f, l);
    climb.start();
    let high = 0;
    for (let i = 0; i < 900 && !climb.done; i++) {
      climb.update(DT, i < 200 ? 1 : -1);
      f.object.position.copy(climb.at);
      f.update(DT);
      climb.pose();
      high = Math.max(high, climb.at.y);
    }
    expect(high).toBeGreaterThan(1);
    expect(climb.done).toBe('bottom');
    expect(climb.at.y).toBeCloseTo(0);
  });

  it('gets onto a ledge the way its height asks for, and ends standing on it', () => {
    expect([0.2, 0.3, 0.6, 1, 1.5, 2.1, 2.6, 2.8].map((h) => ledgeWay(h, 1.75))).toEqual(['step', 'step', 'vault', 'vault', 'mantle', 'hang', 'hang', null]);
    expect(ledgeWay(1, 1.2), 'a small body pulls itself up what a big one hops onto').toBe('mantle');
    for (const h of [0.6, 1, 1.5, 2.1]) {
      const ledge: Ledge = { kind: 'ledge', a: new Vector3(-1, h, 3), b: new Vector3(1, h, 3), inward: new Vector3(0, 0, 1), depth: 2 };
      const f = new Flexoid(PRESETS.Scrapper), climb = new LedgeClimb(f), K = f.rig.K;
      f.play('Idle', { fade: 0 });
      const way = climb.start(ledge, new Vector3(0.2, 0, 2.5));
      expect(way).toBe(ledgeWay(h, f.rig.params.height));
      let top = 0;
      for (let i = 0; i < 600 && !climb.done; i++) {
        climb.update(DT);
        f.object.position.copy(climb.at);
        f.object.rotation.y = climb.yaw;
        f.update(DT);
        climb.pose();
        f.object.updateMatrixWorld(true);
        top = Math.max(top, f.grips.L.getWorldPosition(new Vector3()).y);
      }
      expect(climb.done, `${h} m`).toBe(true);
      expect(climb.at.y, `${h} m: on it`).toBeCloseTo(h);
      expect(climb.at.z, 'past its edge').toBeGreaterThan(3);
      expect(climb.at.z).toBeLessThan(3 + 0.5 * K);
      expect(climb.at.x).toBeCloseTo(0.2);
      expect(top, 'the hands were on it').toBeGreaterThan(h - 0.06);
      // and it stands there: the feet on the top, not in it
      f.object.position.copy(climb.at);
      f.update(DT);
      f.object.updateMatrixWorld(true);
      expect(at(f, 'LeftToes').y - h).toBeGreaterThan(0);
      expect(at(f, 'LeftToes').y - h).toBeLessThan(0.05);
    }
  });

  it('carries a thing as its size and weight ask, and puts it down again', () => {
    const way = (w: number, h: number, d: number, mass: number, handle = false) => carryWay({ size: new Vector3(w, h, d), mass, handle }, 1.75);
    expect(way(0.2, 0.25, 0.2, 3).way).toBe('hand');
    expect(way(0.3, 0.32, 0.3, 9, true).way).toBe('hand');
    expect(way(0.46, 0.36, 0.36, 12).way).toBe('arms');
    expect(way(0.75, 0.62, 0.5, 9).way).toBe('hug');
    expect(way(0.46, 0.36, 0.36, 3).load).toBe(0);
    expect(way(0.5, 0.5, 0.45, 40).load).toBe(1);
    expect(way(0.5, 0.3, 0.34, 28).load).toBeGreaterThan(way(0.46, 0.36, 0.36, 12).load);
    for (const [w, h, d, mass] of [[0.46, 0.36, 0.36, 12], [0.75, 0.62, 0.5, 9], [0.5, 0.48, 0.44, 40]]) {
      const f = new Flexoid(PRESETS.Scrapper), arms = new Carrier(f), K = f.rig.K, size = new Vector3(w, h, d);
      const thing = new Object3D();
      thing.position.set(0, h / 2, 0.3 * K + d / 2);
      f.play('Idle', { fade: 0 });
      const how = arms.take(thing, { kind: 'carry', size, mass, at: thing.position, yaw: 0 });
      const frame = () => {
        const set = arms.update(DT);
        f.update(DT);
        arms.pose();
        f.object.updateMatrixWorld(true);
        return set;
      };
      for (let i = 0; i < 200 && arms.busy; i++) frame();
      expect(arms.busy).toBe(false);
      expect(arms.thing).toBe(thing);
      for (let i = 0; i < 30; i++) frame();
      // up in the arms, in front of the body, a hand on either side of it (or round it)
      expect(thing.position.y - h / 2, `${how}: off the floor`).toBeGreaterThan(0.6 * K);
      expect(thing.position.z - d / 2).toBeGreaterThan(0);
      for (const hand of ['L', 'R'] as const) {
        const grip = thing.worldToLocal(f.grips[hand].getWorldPosition(new Vector3()));
        expect(Math.sign(grip.x), 'each hand on its own side').toBe(hand === 'L' ? 1 : -1);
        expect(Math.abs(grip.x), `${how}: on it`).toBeLessThan(w / 2 + 0.05);
        expect(Math.abs(grip.y)).toBeLessThan(h / 2 + 0.02);
      }
      // the heavier, the shorter the step and the slower the going
      expect(arms.stride).toBeCloseTo(1 - 0.4 * arms.load);
      // the trunk leans back from a weight
      const chest = at(f, 'Chest').z - at(f, 'Hips').z;
      if (arms.load > 0.9) expect(chest, 'leaning back').toBeLessThan(-0.03 * K);
      arms.put();
      let set = false;
      for (let i = 0; i < 200 && arms.thing; i++) set = frame() || set;
      expect(set).toBe(true);
      expect(arms.thing).toBe(null);
      expect(thing.position.y, 'on the floor again').toBeCloseTo(h / 2, 2);
      expect(thing.position.z).toBeGreaterThan(0.2);
    }
  });

  it('takes a box from the side it is on, and keeps arms and hands out of it', () => {
    // however it lies, it is turned no further than squares it to the body: never round
    for (const lies of [0, 100, 170, -140]) {
      const f = new Flexoid(PRESETS.Scrapper), arms = new Carrier(f), thing = new Object3D(), size = new Vector3(0.75, 0.62, 0.5);
      thing.position.set(0, 0.31, 0.9);
      thing.rotation.y = (lies * Math.PI) / 180;
      thing.updateMatrixWorld(true);
      const was = thing.quaternion.clone();
      f.play('Idle', { fade: 0 });
      arms.take(thing, { kind: 'carry', size, mass: 9, at: thing.position, yaw: thing.rotation.y });
      for (let i = 0; i < 200 && arms.busy; i++) (arms.update(DT), f.update(DT), arms.pose());
      expect((was.angleTo(thing.quaternion) * 180) / Math.PI, `lying at ${lies}`).toBeLessThan(46);
    }
    // where to stand for it: square to the side one comes from, and then it is not turned at all
    const what = { kind: 'carry' as const, size: new Vector3(0.75, 0.62, 0.5), mass: 9, at: new Vector3(2, 0.31, 1), yaw: 0.3 };
    const back = Carrier.stand(what, new Vector3(2.2, 0, 3), 1.75), side = Carrier.stand(what, new Vector3(4, 0, 1.2), 1.75);
    expect(Math.cos(back.yaw - (0.3 + Math.PI))).toBeCloseTo(1);
    expect(Math.cos(side.yaw - (0.3 - Math.PI / 2))).toBeCloseTo(1);
    expect(Math.hypot(back.at.x - 2, back.at.z - 1)).toBeCloseTo(0.25 + 0.43, 2);
    expect(Math.hypot(side.at.x - 2, side.at.z - 1)).toBeCloseTo(0.375 + 0.43, 2);
    // lifted, carried round a bend and put down: a box in both arms, a big one, one too wide for a small body's arms
    for (const [who, box, lies] of [[PRESETS.Scrapper, [0.46, 0.36, 0.36, 12], 0], [PRESETS.Scrapper, [0.75, 0.62, 0.5, 9], 180], [{ age: 'child' }, [0.6, 0.3, 0.4, 16], 90]] as const) {
      const t = carryTrial(who as FlexoidConfig, [...box], lies);
      expect(t.turned, 'not turned').toBeLessThan(1);
      for (const stage of ['up', 'held', 'down'] as const) {
        expect(t.arms[stage], `${box}: arms ${stage} (${t.arms.part})`).toBeLessThan(0.03);
        expect(t.legs[stage], `${box}: legs ${stage} (${t.legs.part})`).toBeLessThan(0.035);
      }
    }
  });
});
