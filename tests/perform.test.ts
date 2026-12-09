import { describe, expect, it } from 'vitest';
import { Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import '../src/node';
import { bestGrip, BONE_NAMES, Cast, clearView, closeUp, Flexoid, Framing, graspsFor, gripOn, handled, handOpen, handPads, keepOut, Pose, Solver, overShoulder, packGame, Performer, PRESETS, Seat, Solid, SpotGrasp, twoShot, unpackGame, wayRound } from '../src';

const DT = 1 / 60, DEG = Math.PI / 180;
const TABLE: Solid = { at: new Vector3(0, 0, 1.5), size: new Vector3(1.4, 0.75, 0.8) };
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
/** Runs a cast until nobody is busy any more (or for the seconds given), and says how long it took. `each` is called every frame. */
function run(cast: Cast, seconds = 20, each?: () => void, all = false): number {
  let t = 0;
  for (; t < seconds; t += DT) {
    cast.update(DT);
    each?.();
    if (!all && t > 0.2 && cast.all.every((p) => !p.busy)) break;
  }
  return t;
}
const bone = (p: Performer, name: Parameters<Flexoid['getBone']>[0]) => p.flexoid.getBone(name).getWorldPosition(new Vector3());
/** How far a point is inside a box seen from above (negative: outside). */
const inside = (s: Solid & { size: Vector3 }, p: Vector3) => Math.min(s.size.x / 2 - Math.abs(p.x - s.at.x), s.size.z / 2 - Math.abs(p.z - s.at.z));

describe('a way round what is solid', () => {
  it('goes straight where nothing is in the way, and by the corners where something is', () => {
    const from = new Vector3(0, 0, 0), to = new Vector3(0, 0, 3);
    expect(wayRound(from, to, [])).toHaveLength(1);
    expect(wayRound(from, new Vector3(2, 0, 0), [TABLE])).toHaveLength(1);
    const way = wayRound(from, to, [TABLE], 0.3);
    expect(way.length).toBeGreaterThan(1);
    expect(way[way.length - 1].distanceTo(to)).toBe(0);
    // every leg of it stays the body's room clear of the table
    const marks = [from, ...way];
    for (let i = 1; i < marks.length; i++)
      for (let u = 0; u <= 1; u += 0.05) expect(inside(TABLE as Solid & { size: Vector3 }, marks[i - 1].clone().lerp(marks[i], u))).toBeLessThan(-0.29);
    // and it is the short way: not much longer than round one corner
    const long = marks.reduce((sum, m, i) => (i ? sum + m.distanceTo(marks[i - 1]) : 0), 0);
    expect(long).toBeLessThan(4.2);
  });

  it('still goes to a place that is right up against something, and over what is too low to be in the way', () => {
    const at = new Vector3(0, 0, 0.95), way = wayRound(new Vector3(0, 0, 3), at, [TABLE], 0.3);
    expect(way[way.length - 1].distanceTo(at)).toBe(0);
    expect(way.length).toBeGreaterThan(1);
    const rug: Solid = { at: new Vector3(0, 0, 1.5), size: new Vector3(2, 0.02, 2) };
    expect(wayRound(new Vector3(0, 0, 0), new Vector3(0, 0, 3), [rug])).toHaveLength(1);
    const lamp: Solid = { at: new Vector3(0, 2.1, 1.5), size: new Vector3(1, 0.3, 1) };
    expect(wayRound(new Vector3(0, 0, 0), new Vector3(0, 0, 3), [lamp])).toHaveLength(1);
  });

  it('a spot inside something is put out of it by the short way, with room to spare', () => {
    const p = keepOut(new Vector3(0.6, 0, 1.5), [TABLE], 0.2);
    expect(p.x).toBeCloseTo(0.9, 5);
    expect(p.z).toBeCloseTo(1.5, 5);
    const post: Solid = { at: new Vector3(3, 0, 0), radius: 0.2, height: 2 };
    expect(keepOut(new Vector3(3.05, 0, 0), [post], 0.1).x).toBeCloseTo(3.3, 5);
    expect(keepOut(new Vector3(5, 0, 5), [TABLE, post], 0.2).distanceTo(new Vector3(5, 0, 5))).toBe(0);
  });
});

describe('flexoids that act', () => {
  it('goes to a place round a table and faces the way asked once there', () => {
    const cast = new Cast({ solids: [TABLE] }), ann = cast.add(new Flexoid(PRESETS.Scrapper));
    let deepest = -Infinity;
    ann.place(0, 0, 0).goTo(0.2, 3, { face: -Math.PI / 2 });
    expect(ann.busy).toBe(true);
    const took = run(cast, 20, () => (deepest = Math.max(deepest, inside(TABLE as Solid & { size: Vector3 }, ann.at))));
    expect(took).toBeLessThan(9);
    expect(Math.hypot(ann.at.x - 0.2, ann.at.z - 3)).toBeLessThan(0.03);
    expect(Math.abs(wrap(ann.yaw + Math.PI / 2))).toBeLessThan(2 * DEG);
    expect(ann.state).toBe('still');
    // never in the table, and no nearer than a body is wide
    expect(deepest).toBeLessThan(-0.15);
    expect(ann.flexoid.playing).toBe('Idle');
  });

  it('turns round first where the way lies behind it, and turns to face something with its feet', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight));
    ben.place(2, -2, 0);
    ann.place(0, 0, 0).goTo(0, -2.5);
    expect(ann.state).toBe('turning');
    expect(ann.flexoid.playing).toMatch(/^Turn/);
    run(cast);
    expect(Math.hypot(ann.at.x, ann.at.z + 2.5)).toBeLessThan(0.03);
    ann.turnTo(ben);
    run(cast);
    const want = Math.atan2(ben.eyes().x - ann.at.x, ben.eyes().z - ann.at.z);
    expect(Math.abs(wrap(ann.yaw - want))).toBeLessThan(2 * DEG);
    // a little way round is a shuffle: no clip of its own
    ann.turnTo(ann.yaw + 8 * DEG);
    expect(ann.flexoid.playing).toBe('Idle');
    run(cast);
    expect(ann.state).toBe('still');
  });

  it('two who are sent through each other go round, and both arrive', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Scrapper));
    let least = Infinity;
    ann.place(0, -2, 0).goTo(0, 2);
    ben.place(0, 2, Math.PI).goTo(0, -2);
    run(cast, 20, () => (least = Math.min(least, ann.at.distanceTo(ben.at))));
    expect(least).toBeGreaterThan(0.4);
    expect(Math.hypot(ann.at.x, ann.at.z - 2)).toBeLessThan(0.05);
    expect(Math.hypot(ben.at.x, ben.at.z + 2)).toBeLessThan(0.05);
  });

  it('looks with the eyes, the head and the chest, each as far as it goes, and not at what is behind it', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper));
    ann.place(0, 0, 0);
    ann.flexoid.expression.wandering = false;
    const headYaw = () => ((n) => Math.atan2(n.x, n.z) / DEG)(ann.flexoid.getBone('Head').getWorldDirection(new Vector3()));
    const y = ann.eyes().y, at = (deg: number) => new Vector3(Math.sin(deg * DEG) * 3, y, Math.cos(deg * DEG) * 3);
    // a little to the side: the head, and no chest
    ann.watch(at(30));
    run(cast, 1.5, undefined, true);
    expect(ann.looks.head).toBeGreaterThan(20);
    expect(Math.abs(ann.looks.chest)).toBeLessThan(0.5);
    // the eyes make up what the head, with the clip's own sway on it, is off by (they turn 21 degrees to a side)
    expect(Math.abs(headYaw() + ann.flexoid.expression.shown.look.x * 21 - 30)).toBeLessThan(4);
    // well round: the chest helps, and the three together still fall short of it, the eyes doing the rest
    ann.watch(at(-95));
    run(cast, 2, undefined, true);
    expect(ann.looks.chest).toBeLessThan(-20);
    expect(ann.looks.head).toBeLessThan(-50);
    expect(ann.looks.head + ann.looks.chest).toBeGreaterThan(-95);
    // the head is turned in the scene, the feet are not
    const nose = ann.flexoid.getBone('Head').getWorldDirection(new Vector3());
    expect(nose.x).toBeLessThan(-0.7);
    expect(ann.yaw).toBe(0);
    // behind: let go of
    ann.watch(at(170));
    run(cast, 2, undefined, true);
    expect(Math.abs(ann.looks.head)).toBeLessThan(1);
    // and nothing: square again
    ann.watch(at(60));
    run(cast, 1, undefined, true);
    ann.watch(null);
    run(cast, 2, undefined, true);
    expect(Math.abs(ann.looks.head)).toBeLessThan(0.5);
    expect(Math.abs(ann.flexoid.getBone('Head').getWorldDirection(new Vector3()).x)).toBeLessThan(0.1);
  });

  it('watches another one who walks by', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight));
    ann.place(0, 0, 0).watch(ben);
    ben.place(-2.5, 1.6, Math.PI / 2).goTo(2.5, 1.6);
    let from = 0, to = 0;
    run(cast, 20, () => ((from = Math.max(from, ann.looks.head)), (to = Math.min(to, ann.looks.head))));
    expect(from).toBeGreaterThan(35);
    expect(to).toBeLessThan(-35);
  });

  it('a hand goes to a thing and stays on it, the trunk leaning where the arm is too short', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid;
    ann.place(0, 0, 0);
    run(cast, 0.5, undefined, true);
    const chest0 = bone(ann, 'Chest'), near = new Vector3(-0.15, 1.2, 0.45), far = new Vector3(-0.2, 1.0, 0.55);
    const grip = () => f.grips.R.getWorldPosition(new Vector3());
    ann.reach('R', near, { ease: 0.3 });
    run(cast, 1, undefined, true);
    expect(grip().distanceTo(near)).toBeLessThan(0.02);
    expect(bone(ann, 'Chest').distanceTo(chest0)).toBeLessThan(0.03);
    // further than the arm is long: the trunk bows to it
    ann.reach('R', far, { ease: 0.4 });
    run(cast, 1.2, undefined, true);
    expect(grip().distanceTo(far)).toBeLessThan(0.04);
    expect(bone(ann, 'Chest').z - chest0.z).toBeGreaterThan(0.03);
    // and back: the arm is the clip's again, the trunk upright
    ann.reach('R', null, { ease: 0.3 });
    run(cast, 1.2, undefined, true);
    expect(bone(ann, 'Chest').distanceTo(chest0)).toBeLessThan(0.03);
    expect(grip().y).toBeLessThan(1.05);
  });

  it('a clip is played out and the stance comes back; one that ends in another stays in that, and the stance is kept', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper), { stance: 'Stand' });
    ann.place(0, 0, 0);
    expect(ann.flexoid.playing).toBe('Stand');
    ann.play('Shrug');
    expect(ann.state).toBe('acting');
    run(cast);
    expect(ann.state).toBe('still');
    expect(ann.flexoid.playing).toBe('Stand');
    ann.play('DrawPistol');
    run(cast);
    expect(ann.flexoid.playing).toBe('AimPistol');
    expect(ann.stance).toBe('Stand');
    // a clip that loops is a way of standing
    ann.play('Wait');
    expect(ann.stance).toBe('Wait');
    expect(ann.state).toBe('still');
    // one who sits stays put whatever comes by
    const ben = cast.add(new Flexoid(PRESETS.Scrapper), { stance: 'Sit' });
    ben.fixed = true;
    ben.place(0, 1.5, 0);
    ann.goTo(0, 3, { straight: true });
    run(cast);
    expect(ben.at.x).toBe(0);
    expect(ben.at.z).toBe(1.5);
    expect(ben.flexoid.playing).toBe('Sit');
  });
});

describe('flexoids that sit, handle things and say when they are done', () => {
  it('says when it has arrived, turned and played, and a command that was overtaken says nothing', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), log: string[] = [];
    ann.place(0, 0, 0).goTo(0, 3, { then: () => log.push('first') });
    run(cast, 0.5, undefined, true);
    ann.goTo(1, 0, { face: Math.PI, then: () => log.push('there') });
    run(cast);
    expect(log).toEqual(['there']);
    ann.turnTo(0, () => log.push('turned'));
    run(cast);
    ann.play('Shrug', { then: () => (log.push('played'), ann.turnTo(0.1, () => log.push('and again'))) });
    run(cast);
    expect(log).toEqual(['there', 'turned', 'played', 'and again']);
  });

  it('walks to a seat, sits down on it and gets up again, with its feet where they stood', () => {
    const chair: Solid = { at: new Vector3(2, 0, 2), size: new Vector3(0.5, 0.45, 0.5) };
    const cast = new Cast({ solids: [chair] }), ann = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid;
    const seat: Seat = { at: new Vector3(2, 0.45, 2), yaw: Math.PI / 2 }, log: string[] = [];
    const foot = () => f.getBone('LeftFoot').getWorldPosition(new Vector3());
    let stood: Vector3 | null = null, jump = 0, was = foot();
    ann.place(0, 0, 0).sit(seat, { then: () => log.push('sat') });
    run(cast, 20, () => {
      const now = foot();
      // from the moment it begins to sit, the foot never leaps: the body is brought under the clip, not the clip to the body
      if (ann.seat) (stood ??= was.clone()), (jump = Math.max(jump, now.distanceTo(was)));
      was = now;
    });
    expect(log).toEqual(['sat']);
    expect(f.playing).toBe('Sit');
    expect(ann.fixed).toBe(true);
    expect(ann.seat).toBe(seat);
    expect(jump).toBeLessThan(0.03);
    expect(foot().setY(0).distanceTo(stood!.setY(0))).toBeLessThan(0.12);
    // seat to seat, and facing the way the seat does
    const c = f.contacts('Sit')!;
    expect(f.object.localToWorld(new Vector3(...c.seat)).distanceTo(seat.at)).toBeLessThan(0.002);
    expect(ann.yaw).toBeCloseTo(Math.PI / 2, 5);
    const sat = ann.at.clone();
    ann.rise({ then: () => log.push('up') });
    run(cast);
    expect(log).toEqual(['sat', 'up']);
    expect(ann.seat).toBeNull();
    expect(ann.fixed).toBe(false);
    expect(f.playing).toBe('Idle');
    // on its feet before the seat, on the floor, and free to go
    expect(ann.at.x - sat.x).toBeGreaterThan(0.2);
    expect(ann.at.y).toBe(0);
    // (the ankle, which is a little way from where it was when the sole is still turned as it was put down)
    expect(foot().setY(0).distanceTo(stood!.setY(0))).toBeLessThan(0.17);
    ann.goTo(0, 0);
    run(cast);
    expect(Math.hypot(ann.at.x, ann.at.z)).toBeLessThan(0.05);
    // found seated, on a seat of another height
    const high: Seat = { at: new Vector3(-2, 0.6, 0), yaw: 0 };
    ann.sit(high, { now: true });
    expect(f.playing).toBe('Sit');
    expect(ann.at.y).toBeCloseTo(0.6 - c.seat[1], 5);
    expect(ann.busy).toBe(false);
  });

  it('takes a thing, hands it over and has it put down, each in its turn', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight));
    const scene = new Object3D(), cup = new Object3D(), log: string[] = [];
    scene.add(ann.root, ben.root, cup);
    cup.position.set(-0.2, 1.0, 0.5);
    ann.place(0, 0, 0);
    ben.place(0, 1.1, Math.PI);
    const y = ann.eyes().y;
    ann.watch(new Vector3(3, y, 0.5));
    let down = 0;
    ann.take('R', cup, { then: () => log.push('taken') });
    run(cast, 2.5, () => (down = Math.max(down, ann.looks.down)), true);
    expect(log).toEqual(['taken']);
    expect(cup.parent).toBe(ann.flexoid.grips.R);
    // the eyes went with the hand, and are back on what was watched
    expect(down).toBeGreaterThan(8);
    expect(ann.looks.head).toBeGreaterThan(30);
    ann.give('R', ben, { then: () => log.push('given') });
    run(cast, 2.5, undefined, true);
    expect(log).toEqual(['taken', 'given']);
    const hand = (['L', 'R'] as const).find((h) => cup.parent === ben.flexoid.grips[h])!;
    expect(hand).toBeDefined();
    expect(ann.flexoid.grips.R.children).toHaveLength(0);
    const where = new Vector3(hand === 'L' ? -0.2 : 0.2, 0.95, 0.62);
    ben.put(hand, where, { onto: scene, then: () => log.push('put') });
    run(cast, 2.5, undefined, true);
    expect(log).toEqual(['taken', 'given', 'put']);
    expect(cup.parent).toBe(scene);
    expect(cup.position.distanceTo(where)).toBeLessThan(1e-6);
    expect(ben.flexoid.grips[hand].getWorldPosition(new Vector3()).distanceTo(where)).toBeGreaterThan(0.25);
  });

  it('a frame of no time moves nothing on: a hand on its way stays where it was', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), cup = new Object3D();
    cup.position.set(-0.15, 1.05, 0.5);
    cup.updateMatrixWorld(true);
    let got = 0;
    ann.place(0, 0, 0).take('R', cup, { ease: 0.5, then: () => got++ });
    ann.watch(new Vector3(2, 1.5, 1));
    run(cast, 0.2, undefined, true);
    const hand = bone(ann, 'RightHand'), head = ann.flexoid.getBone('Head').quaternion.clone();
    for (let i = 0; i < 5; i++) cast.update(0);
    expect(got).toBe(0);
    expect(bone(ann, 'RightHand').distanceTo(hand)).toBeLessThan(1e-4);
    expect(ann.flexoid.getBone('Head').quaternion.angleTo(head)).toBeLessThan(1e-4);
    run(cast, 0.5, undefined, true);
    expect(got).toBe(1);
    // (and what is asked for at once is there at once)
    const knob = new Vector3(0.2, 1.1, 0.45);
    ann.reach('L', knob, { ease: 0 });
    cast.update(0);
    expect(bone(ann, 'LeftHand').distanceTo(knob)).toBeLessThan(0.15);
    ann.flexoid.dispose();
  });

  it('a camera finds faces whatever their heights, and stays out of bodies', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Knight)), ben = cast.add(new Flexoid({ ...PRESETS.Scrapper, age: 'child' }));
    ann.place(0, 0, 0);
    ben.sit({ at: new Vector3(0.3, 0.4, 1.3), yaw: Math.PI }, { now: true });
    ann.watch(ben);
    ben.watch(ann);
    run(cast, 1, undefined, true);
    const camera = new PerspectiveCamera(30, 16 / 9, 0.05, 100);
    /** Where a point of the scene is in the picture: -1 to 1 across and up, and whether it is in front of the camera. */
    const seen = (shot: Framing, p: Vector3) => {
      camera.fov = shot.fov;
      camera.position.copy(shot.from);
      camera.lookAt(shot.at);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
      const q = p.clone().project(camera);
      return { x: q.x, y: q.y, ahead: q.z < 1 };
    };
    const head = (p: Performer) => p.flexoid.getBone('Head').getWorldPosition(new Vector3());
    for (const who of [ann, ben]) {
      for (const size of ['face', 'bust', 'waist', 'full'] as const) {
        const at = seen(closeUp(who, { size }), who.eyes());
        expect(at.ahead).toBe(true);
        expect(Math.abs(at.x)).toBeLessThan(0.05);
        expect(at.y).toBeGreaterThan(-0.05);
        expect(at.y).toBeLessThan(0.75);
      }
      // from the front of the face
      const shot = closeUp(who), nose = who.flexoid.getBone('Head').getWorldDirection(new Vector3());
      expect(shot.from.clone().sub(who.eyes()).normalize().dot(nose)).toBeGreaterThan(0.75);
    }
    for (const [of, on] of [[ann, ben], [ben, ann]]) {
      const shot = overShoulder(of, on), at = seen(shot, on.eyes());
      expect(at.ahead).toBe(true);
      expect(Math.abs(at.x)).toBeLessThan(0.3);
      expect(Math.abs(at.y)).toBeLessThan(0.45);
      // the head in front is not between the camera and the face
      const to = on.eyes().sub(shot.from), h = head(of).sub(shot.from), along = h.dot(to) / to.lengthSq();
      expect(h.distanceTo(to.multiplyScalar(along))).toBeGreaterThan(0.13 * (of.flexoid.rig.params.height / 1.75));
      // and the camera is behind the one it looks past, over the shoulder and not down behind the back
      expect(shot.from.distanceTo(on.eyes())).toBeGreaterThan(head(of).distanceTo(on.eyes()));
      const shoulder = Math.max(bone(of, 'LeftUpperArm').y, bone(of, 'RightUpperArm').y);
      expect(shot.from.y).toBeGreaterThan(shoulder);
      // filled again as the other one moves a little, it stays on the side it was on
      const side = shot.side;
      for (const dx of [-0.25, 0.25]) {
        on.root.position.x += dx;
        on.root.updateWorldMatrix(true, true);
        expect(overShoulder(of, on, {}, shot).side).toBe(side);
        on.root.position.x -= dx;
        on.root.updateWorldMatrix(true, true);
      }
    }
    const both = twoShot(ann, ben);
    for (const who of [ann, ben]) {
      const at = seen(both, who.eyes());
      expect(Math.abs(at.x)).toBeLessThan(0.85);
      expect(Math.abs(at.y)).toBeLessThan(0.85);
    }
    expect(seen(both, ann.eyes()).x).toBeLessThan(seen(both, ben.eyes()).x);
    expect(seen(twoShot(ann, ben, { side: -1 }), ann.eyes()).x).toBeGreaterThan(0);
    // a camera put inside someone is moved out of them
    const inside: Framing = { from: new Vector3(0.05, 1.2, 0.02), at: ben.eyes(), fov: 30 };
    clearView(cast, inside);
    expect(Math.hypot(inside.from.x, inside.from.z)).toBeGreaterThan(ann.room.radius + 0.19);
    expect(inside.from.y).toBe(1.2);
  });
});

describe('things that say how they are handled', () => {
  const UP = new Vector3(0, 1, 0);
  const aCup = () => handled(new Object3D(), { grasps: [{ thumb: [0, 0.028, -0.04], fingers: [0, 0.002, 0.038], palm: [-1, 0, 0], round: true }], mouth: [0, 0.188, 0], tip: 14, base: [0, -0.065, 0], level: true });
  const upOf = (o: Object3D) => UP.clone().applyQuaternion(o.getWorldQuaternion(new Quaternion())).y;
  const at = (o: Object3D) => o.getWorldPosition(new Vector3());

  it('a grip has the pads of the thumb and the fingers on the spots, the hand opened that wide and its palm to the thing', () => {
    const f = new Flexoid(PRESETS.Scrapper), cup = aCup(), grasp = graspsFor(cup, 'R')[0] as SpotGrasp;
    for (const hand of ['L', 'R'] as const) {
      const grip = gripOn(f.rig, hand, cup, grasp), wide = new Vector3(...grasp.thumb).distanceTo(new Vector3(...grasp.fingers)), pads = handOpen(f.rig, hand, wide), mx = hand === 'L' ? -1 : 1;
      const on = (pad: Vector3) => pad.clone().applyQuaternion(grip.quaternion).add(grip.position);
      // (a left hand takes the spots mirrored)
      expect(on(pads.thumb).distanceTo(new Vector3(grasp.thumb[0] * mx, grasp.thumb[1], grasp.thumb[2])), hand).toBeLessThan(0.006);
      expect(on(pads.fingers).distanceTo(new Vector3(grasp.fingers[0] * mx, grasp.fingers[1], grasp.fingers[2])), hand).toBeLessThan(0.006);
      expect(grip.fingers).toBe(pads.q);
      expect(new Vector3(0, -1, 0).applyQuaternion(grip.quaternion).x * mx, 'the palm faces the cup').toBeGreaterThan(0.9);
      // held, it sits in the hand so; and a thing that says nothing sits on the grip point as ever
      f.hold(cup, hand);
      f.object.updateWorldMatrix(true, true);
      const bone = f.getBone(hand === 'L' ? 'LeftHand' : 'RightHand');
      expect(cup.worldToLocal(bone.getWorldPosition(new Vector3())).distanceTo(grip.position)).toBeLessThan(1e-4);
      expect(f.gripOf(hand)).toBe(grip);
      const plain = new Object3D();
      f.hold(plain, hand);
      expect(plain.position.length()).toBe(0);
      expect(f.gripOf(hand)).toBeNull();
      f.release(hand);
    }
    // a wider thing has the hand opened wider, and a hand opens no wider than it can
    expect(handOpen(f.rig, 'R', 0.09).thumb.distanceTo(handOpen(f.rig, 'R', 0.09).fingers)).toBeGreaterThan(handOpen(f.rig, 'R', 0.05).thumb.distanceTo(handOpen(f.rig, 'R', 0.05).fingers) + 0.03);
    expect(handOpen(f.rig, 'R', 0.5)).toBe(handOpen(f.rig, 'R', 0.4));
    expect(handOpen(f.rig, 'R', 0.5).thumb.distanceTo(handOpen(f.rig, 'R', 0.5).fingers)).toBeLessThan(0.2);
    f.dispose();
  });

  it('a thumb comes round to face the fingers: across the palm for a thing gripped, by itself in a fist', () => {
    const f = new Flexoid(PRESETS.Scrapper), across = (p: ReturnType<typeof handPads>) => p.fingers.clone().sub(p.thumb).normalize();
    // left alone it lies beside the hand; brought round it stands out under the palm, and its pad faces the fingers'
    const beside = handPads(f.rig, 'L', { curl: 0.5, thumb: 0 }), round = handPads(f.rig, 'L', { curl: 0.5, thumb: 0, oppose: 1, flat: 1, span: 1 });
    expect(round.thumbFaces.dot(across(round))).toBeGreaterThan(0.85);
    expect(round.fingersFace.dot(across(round))).toBeLessThan(-0.85);
    expect(round.thumb.y).toBeLessThan(beside.thumb.y - 0.03 * f.rig.K);
    expect(Math.abs(round.thumb.z)).toBeLessThan(Math.abs(beside.thumb.z));
    // (and the same for the other hand, mirrored)
    const right = handPads(f.rig, 'R', { curl: 0.5, thumb: 0, oppose: 1, flat: 1, span: 1 });
    expect(right.thumb.distanceTo(round.thumb.clone().multiply(new Vector3(-1, 1, 1)))).toBeLessThan(1e-4);
    // a fist has the thumb over the fingers without being told
    const solver = new Solver(f.rig, false), q = (pose: Pose) => solver.solve(pose).q[BONE_NAMES.indexOf('LeftThumbProximal')].clone();
    const fist = q(new Pose().fingers('L', 1)), open = q(new Pose().fingers('L', 0.2));
    expect(fist.angleTo(q(new Pose().fingers('L', 1).hand('L', 1)))).toBeLessThan(0.02);
    expect(open.angleTo(q(new Pose().fingers('L', 0.2).hand('L', 0)))).toBeLessThan(1e-6);
    expect(fist.angleTo(open)).toBeGreaterThan(0.6);
    f.dispose();
  });

  it('fingers laid on a thing have the thumb under it and the hand level over it; a handle is taken from the side the arm is on', () => {
    const f = new Flexoid(PRESETS.Scrapper), K = f.rig.K;
    const burger = handled(new Object3D(), { grasps: [{ thumb: [-0.052, -0.03, 0], fingers: [-0.012, 0.041, 0], palm: [-1, 0, 0], round: true, flat: true }] });
    const grasp = graspsFor(burger, 'R')[0] as SpotGrasp, grip = gripOn(f.rig, 'R', burger, grasp), wide = new Vector3(...grasp.thumb).distanceTo(new Vector3(...grasp.fingers));
    const pads = handOpen(f.rig, 'R', wide, true), on = (p: Vector3) => p.clone().applyQuaternion(grip.quaternion).add(grip.position), turned = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(grip.quaternion);
    expect(grip.fingers).toBe(pads.q);
    expect(on(pads.thumb).distanceTo(new Vector3(...grasp.thumb))).toBeLessThan(0.008);
    expect(on(pads.fingers).distanceTo(new Vector3(...grasp.fingers))).toBeLessThan(0.008);
    // the back of the hand is up, the hand lies level along the top (a right hand's length is its own -X), the thumb's pad faces up from below
    expect(turned(0, 1, 0).y).toBeGreaterThan(0.8);
    expect(Math.abs(turned(-1, 0, 0).y)).toBeLessThan(0.45);
    expect(pads.thumbFaces.clone().applyQuaternion(grip.quaternion).y).toBeGreaterThan(0.3);
    // and the wrist is above what the thing stands on
    expect(grip.position.y).toBeGreaterThan(0);
    // a thinner thing has the thumb curled up under the same fingers, a thick one has it standing out
    const gap = (w: number) => ((p) => p.thumb.distanceTo(p.fingers))(handOpen(f.rig, 'R', w * K, true));
    expect(gap(0.03)).toBeLessThan(0.04 * K);
    expect(gap(0.11)).toBeGreaterThan(0.1 * K);
    // a bar across in front of the body, taken either way round: palm down or palm up, and a hand takes it palm down
    const bar = handled(new Object3D(), { grasps: [{ handle: [0, 0, 0], along: [1, 0, 0], thick: 0.022, either: true }] });
    bar.position.set(0, 1, 0.4);
    bar.updateWorldMatrix(true, false);
    const palm = (g: ReturnType<typeof gripOn>) => new Vector3(0, -1, 0).applyQuaternion(g.quaternion).y;
    for (const hand of ['L', 'R'] as const) {
      const g = graspsFor(bar, hand)[0];
      expect(palm(gripOn(f.rig, hand, bar, g, 0, 0)) * palm(gripOn(f.rig, hand, bar, g, 0, Math.PI)), hand).toBeLessThan(-0.5);
      expect(palm(bestGrip(f.rig, hand, bar, new Vector3(hand === 'L' ? 0.2 : -0.2, 1.4, 0), new Vector3(1, 0, 0))), hand).toBeLessThan(-0.7);
    }
    f.dispose();
  });

  it('is taken by its grasp without a jump, carried level standing, walking and seated, and stood on its base', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid, scene = new Object3D(), cup = aCup();
    scene.add(ann.root, cup);
    cup.position.set(-0.2, 1.0, 0.45);
    ann.place(0, 0, 0);
    run(cast, 0.3, undefined, true);
    let was = at(cup), leap = 0, low = 1, took = 0;
    const each = () => (scene.updateWorldMatrix(true, true), (leap = Math.max(leap, at(cup).distanceTo(was))), (was = at(cup)), (low = Math.min(low, upOf(cup))));
    ann.take('R', cup, { then: () => took++ });
    run(cast, 2, each, true);
    expect(took).toBe(1);
    expect(f.holding('R')).toBe(cup);
    expect(f.gripOf('R')?.grasp).toBe(graspsFor(cup, 'R')[0]);
    // (it goes into the hand and to where it is carried a little at a time: 3 cm a frame is 1.8 m/s)
    expect(leap).toBeLessThan(0.03);
    expect(low).toBeGreaterThan(0.97);
    expect(upOf(cup), 'carried upright').toBeGreaterThan(0.995);
    // before the body, the forearm out: not at the end of a hanging arm
    expect(at(cup).y).toBeGreaterThan(bone(ann, 'RightLowerArm').y - 0.1);
    expect(at(cup).z).toBeGreaterThan(0.2);
    low = 1;
    ann.goTo(0, 2.5);
    run(cast, 20, each);
    expect(low, 'walking').toBeGreaterThan(0.97);
    const seat: Seat = { at: new Vector3(1, f.contacts('Sit')!.seat[1], 2.5), yaw: 0 };
    ann.sit(seat);
    run(cast, 20, each);
    run(cast, 1, each, true);
    expect(low, 'sitting down').toBeGreaterThan(0.95);
    // seated it is over the lap and not in it
    scene.updateWorldMatrix(true, true);
    expect(cup.localToWorld(new Vector3(0, -0.065, 0)).y).toBeGreaterThan(bone(ann, 'RightUpperLeg').y + 0.06);
    // put down: on its base, upright, where it was told, and the hand comes away
    const where = new Vector3(ann.at.x - 0.2, 0.8, ann.at.z + 0.42);
    (leap = 0), (was = at(cup));
    ann.put('R', where, { then: () => took++ });
    run(cast, 3, each, true);
    expect(took).toBe(2);
    expect(cup.parent).toBe(scene);
    expect(cup.localToWorld(new Vector3(0, -0.065, 0)).distanceTo(where)).toBeLessThan(1e-4);
    expect(upOf(cup)).toBeGreaterThan(0.9999);
    expect(leap).toBeLessThan(0.03);
    expect(f.holding('R')).toBeNull();
    expect(f.grips.R.getWorldPosition(new Vector3()).distanceTo(where)).toBeGreaterThan(0.2);
    f.dispose();
  });

  it('is drunk from with the hand that has it, at the lips wherever the head is turned, and handed over from the other side', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight)), f = ann.flexoid, scene = new Object3D(), cup = aCup();
    scene.add(ann.root, ben.root, cup);
    ann.place(0, 0, 0);
    ben.place(0, 1.15, Math.PI);
    f.hold(cup, 'L');
    // (a right-hander with the cup in the left hand drinks with the left)
    ann.watch(new Vector3(-2, ann.eyes().y, 1.5));
    run(cast, 1, undefined, true);
    expect(f.gesture('Drink')!.getClip().userData.mirrored).toBe(true);
    let near = 1, tip = 0;
    run(cast, 1.6, () => {
      scene.updateWorldMatrix(true, true);
      const far = cup.localToWorld(new Vector3(0, 0.188, 0)).distanceTo(f.getBone('Head').localToWorld(f.mouthAt.clone()));
      if (far < near) (near = far), (tip = Math.acos(upOf(cup)) / DEG);
    }, true);
    expect(Math.abs(ann.looks.head), 'the head is turned').toBeGreaterThan(25);
    expect(near, 'the straw is at the lips').toBeLessThan(0.03);
    expect(tip).toBeGreaterThan(6);
    expect(tip).toBeLessThan(25);
    run(cast, 2.5, undefined, true);
    ann.watch(null);
    // handed over: the other takes it by a grasp of its own, and it stays upright between them
    let low = 1, given = 0;
    ann.give('L', ben, { hand: 'R', then: () => given++ });
    run(cast, 3, () => (low = Math.min(low, upOf(cup))), true);
    expect(given).toBe(1);
    expect(f.holding('L')).toBeNull();
    expect(ben.flexoid.holding('R')).toBe(cup);
    expect(ben.flexoid.gripOf('R')?.grasp).toBe(graspsFor(cup, 'R')[0]);
    expect(low).toBeGreaterThan(0.9);
    f.dispose();
    ben.flexoid.dispose();
  });

  it('a hand laid on a handle closes on it, a held thing goes into the hand over a moment, and a chair is drawn in under a table', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid, scene = new Object3D();
    const bar = handled(new Object3D(), { grasps: [{ handle: [0, 0, 0], front: [0, 0, 1], thick: 0.02 }] });
    scene.add(ann.root, bar);
    bar.position.set(-0.2, 1.15, 0.5);
    ann.place(0, 0, 0);
    run(cast, 0.3, undefined, true);
    const finger = f.getBone('RightMiddleProximal'), open = finger.quaternion.clone();
    ann.reach('R', bar);
    run(cast, 1, undefined, true);
    expect(f.holding('R')).toBeNull();
    expect(finger.quaternion.angleTo(open), 'the fingers have closed on it').toBeGreaterThan(0.3);
    // the fist is round the bar: the grip point on it, the bar along the fist
    scene.updateWorldMatrix(true, true);
    expect(f.grips.R.getWorldPosition(new Vector3()).distanceTo(at(bar))).toBeLessThan(0.02);
    expect(UP.clone().applyQuaternion(f.grips.R.getWorldQuaternion(new Quaternion())).y).toBeGreaterThan(0.9);
    ann.reach('R', null);
    run(cast, 1, undefined, true);
    expect(finger.quaternion.angleTo(open)).toBeLessThan(0.02);
    // a thing taken where it lies stays there at the moment it is taken, and is in the hand a moment later
    const box = new Object3D();
    scene.add(box);
    box.position.set(0.4, 1.2, 0.3);
    scene.updateWorldMatrix(true, true);
    f.hold(box, 'L', { ease: 0.2 });
    scene.updateWorldMatrix(true, true);
    expect(at(box).distanceTo(new Vector3(0.4, 1.2, 0.3))).toBeLessThan(1e-4);
    run(cast, 0.3, undefined, true);
    expect(box.position.length()).toBeLessThan(1e-6);
    f.release('L');
    // a chair that stands pulled out is drawn in by whoever sits on it, and pushed back before that one gets up
    const chair = new Object3D(), c = f.contacts('Sit')!, solid: Solid = { at: new Vector3(2, 0, 0.1), size: new Vector3(0.46, c.seat[1], 0.4) };
    scene.add(chair);
    chair.position.set(2, 0, 0);
    cast.solids.push(solid);
    const seat: Seat = { at: new Vector3(2, c.seat[1], c.seat[2]), yaw: 0, tuck: 0.2, chair, solid };
    ann.sit(seat);
    run(cast, 20);
    expect(ann.busy).toBe(false);
    expect(ann.at.z).toBeCloseTo(0.2, 3);
    expect(chair.position.z).toBeCloseTo(0.2, 3);
    expect(solid.at.z).toBeCloseTo(0.3, 3);
    let up = 0;
    ann.rise({ then: () => up++ });
    run(cast, 20);
    run(cast, 1, undefined, true);
    expect(up).toBe(1);
    expect(chair.position.z).toBeCloseTo(0, 3);
    expect(solid.at.z).toBeCloseTo(0.1, 3);
    // (and a sitter taken off it at a stroke leaves it where it stood)
    ann.sit(seat);
    run(cast, 20);
    ann.place(0, 0, 0);
    expect(chair.position.z).toBeCloseTo(0, 3);
    expect(seat.at.z).toBeCloseTo(c.seat[2], 3);
    f.dispose();
  });
});

describe('a flexoid that is led', () => {
  /** Leads one along a way for some seconds, its place given `hz` times a second, and says what came of it. */
  function lead(cast: Cast, p: Performer, seconds: number, where: (t: number) => [number, number, number | null], hz = 10, each?: (t: number) => void) {
    const every = Math.round(60 / hz), clips = new Set<string>(), held = new Map<string, Vector3>();
    let behind = 0, slid = 0, down = 0;
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      const [x, z, yaw] = where(i * DT);
      if (i % every === 0) p.lead(x, z, yaw);
      cast.update(DT);
      each?.(i * DT);
      clips.add(p.flexoid.playing ?? '');
      behind = Math.max(behind, Math.hypot(p.at.x - x, p.at.z - z));
      // a foot that is down stays where it came down
      const seen = new Set<string>();
      for (const c of p.feet.contacts) {
        const key = c.bone + c.part, was = held.get(key);
        seen.add(key);
        // (once it is under way: the first step out of a stand drags a foot along)
        if (was) i >= 60 && ((slid += Math.hypot(c.at.x - was.x, c.at.z - was.z)), (down += DT)), was.copy(c.at);
        else held.set(key, c.at.clone());
      }
      for (const key of [...held.keys()]) if (!seen.has(key)) held.delete(key);
    }
    return { clips: [...clips], behind, slide: slid / Math.max(down, 1e-6) };
  }

  it('goes where it is led on its own legs, and stands where the places stop', () => {
    // a figure as a client has it: from a build that was kept, with nothing built
    const kept = packGame(Flexoid.gameData(PRESETS.Scrapper, { lod: 2, face: true }));
    const cast = new Cast({ solids: [TABLE] }), ann = cast.add(Flexoid.fromGameData(unpackGame(kept))), ben = cast.add(new Flexoid(PRESETS.Knight));
    // someone stands where the way goes, and so does a table: whoever leads has seen to both, so neither turns it aside
    ben.place(0.15, 2.6, Math.PI);
    ann.place(0, 0, 0);
    const walk = lead(cast, ann, 3, (t) => [0, 1.3 * t, null]);
    expect(walk.clips).toEqual(['Idle', 'Walk']);
    expect(ann.state).toBe('going');
    expect(ann.busy).toBe(true);
    expect(Math.abs(ann.at.x)).toBeLessThan(1e-9);
    // a place behind what it was told last, and no more
    expect(walk.behind).toBeLessThan(1.3 * 0.1 + 0.03);
    expect(ann.at.z).toBeGreaterThan(3.6);
    expect(walk.slide).toBeLessThan(0.005);
    expect(Math.abs(wrap(ann.yaw))).toBeLessThan(0.02);
    // the places stop: it comes to a stand on the last of them
    const stop = lead(cast, ann, 1.2, () => [0, 3.9, null]);
    expect(stop.clips).toContain('Idle');
    expect(ann.flexoid.playing).toBe('Idle');
    expect(ann.state).toBe('still');
    expect(ann.busy).toBe(false);
    expect(ann.at.distanceTo(new Vector3(0, 0, 3.9))).toBeLessThan(1e-6);
    // faster, and the legs take the gait for it; places that come every frame are where it is every frame
    const fast = lead(cast, ann, 2.5, (t) => [0, 3.9 + 3.5 * t, null], 60);
    expect(ann.flexoid.playing).toBe('Run');
    expect(fast.clips).toEqual(expect.arrayContaining(['Walk', 'Jog', 'Run']));
    expect(fast.behind).toBeLessThan(3.5 * DT + 1e-6);
    // a place far off is gone to at a stroke
    ann.lead(20, 20, 1);
    expect(ann.at.distanceTo(new Vector3(20, 0, 20))).toBe(0);
    expect(ann.yaw).toBe(1);
    // handed back, it stands, and walks by itself again
    lead(cast, ann, 0.5, () => [20, 20, 1]);
    ann.lead(null);
    ann.goTo(20, 22);
    run(cast);
    expect(ann.at.distanceTo(new Vector3(20, 0, 22))).toBeLessThan(0.05);
    // and one that walks by itself is taken over by the first place it is given
    ann.goTo(20, 30);
    lead(cast, ann, 1, () => [20, 22, null]);
    expect(ann.at.distanceTo(new Vector3(20, 0, 22))).toBeLessThan(1e-6);
    expect(ann.busy).toBe(false);
  });

  it('faces as it is told: steps back and aside, turns where it stands, and looks about as ever', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper));
    ann.place(0, 0, 0);
    expect(lead(cast, ann, 2, (t) => [0, -0.7 * t, 0]).clips).toEqual(['Idle', 'WalkBack']);
    expect(lead(cast, ann, 2, (t) => [0.7 * t, -1.4, 0]).clips).toContain('StrafeLeft');
    expect(ann.flexoid.playing).toBe('StrafeLeft');
    lead(cast, ann, 2, (t) => [1.4 - 0.7 * t, -1.4, 0]);
    expect(ann.flexoid.playing).toBe('StrafeRight');
    expect(ann.yaw).toBeCloseTo(0, 6);
    // turned where it stands, its feet stepping round under it
    const feet = () => ['LeftFoot', 'RightFoot'].map((n) => bone(ann, n as 'LeftFoot'));
    lead(cast, ann, 1, () => [0, -1.4, 0]);
    const before = feet();
    lead(cast, ann, 2.5, (t) => [0, -1.4, Math.min(t, 1) * 2]);
    expect(ann.yaw).toBeCloseTo(2, 6);
    expect(ann.flexoid.playing).toBe('Idle');
    feet().forEach((f, i) => expect(f.distanceTo(before[i])).toBeGreaterThan(0.1));
    // and going where it is led it still watches what it is told to
    const lamp = new Vector3(3, 1.6, 2);
    ann.watch(lamp);
    lead(cast, ann, 1.5, (t) => [0, -1.4 + 1.3 * t, 0]);
    expect(ann.flexoid.playing).toBe('Walk');
    expect(ann.looks.head).toBeGreaterThan(20);
  });

  it('sits down where it was led to, stays seated wherever it is led meanwhile, and is led on once it is up', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid, log: string[] = [];
    const seat: Seat = { at: new Vector3(2, 0.45, 2), yaw: Math.PI / 2 }, front = ann.seatFront(seat);
    // before the seat, facing the way it does
    expect(front.yaw).toBe(seat.yaw);
    expect(front.x - seat.at.x).toBeGreaterThan(0.2);
    expect(front.z).toBeCloseTo(2, 5);
    ann.place(0, 0, 0);
    const far = Math.hypot(front.x, front.z), secs = far / 1.3;
    lead(cast, ann, secs + 0.8, (t) => [front.x * Math.min(1, t / secs), front.z * Math.min(1, t / secs), t < secs ? null : front.yaw]);
    expect(ann.at.distanceTo(new Vector3(front.x, 0, front.z))).toBeLessThan(1e-6);
    expect(ann.yaw).toBeCloseTo(seat.yaw, 5);
    ann.sit(seat, { then: () => log.push('sat') });
    // (whoever leads it goes on saying where it thinks it is)
    lead(cast, ann, 3, () => [front.x, front.z, front.yaw]);
    expect(log).toEqual(['sat']);
    expect(f.playing).toBe('Sit');
    expect(ann.fixed).toBe(true);
    expect(f.object.localToWorld(new Vector3(...f.contacts('Sit')!.seat)).distanceTo(seat.at)).toBeLessThan(0.002);
    const sat = ann.at.clone();
    lead(cast, ann, 0.5, () => [0, 0, 0]);
    expect(ann.at.distanceTo(sat)).toBe(0);
    ann.rise({ then: () => log.push('up') });
    lead(cast, ann, 3, () => [front.x, front.z, front.yaw]);
    expect(log).toEqual(['sat', 'up']);
    expect(ann.fixed).toBe(false);
    expect(f.playing).toBe('Idle');
    expect(ann.at.distanceTo(new Vector3(front.x, 0, front.z))).toBeLessThan(0.02);
    lead(cast, ann, 2, (t) => [front.x, front.z - 1.3 * t, null]);
    expect(f.playing).toBe('Walk');
    // found seated when the game begins: at a stroke, and it stays
    ann.sit(seat, { now: true });
    lead(cast, ann, 0.3, () => [5, 5, 0]);
    expect(f.playing).toBe('Sit');
    expect(ann.at.distanceTo(sat)).toBeLessThan(1e-9);
  });
});

