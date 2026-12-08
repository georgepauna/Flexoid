import { describe, expect, it } from 'vitest';
import { Object3D, PerspectiveCamera, Vector3 } from 'three';
import '../src/node';
import { Cast, clearView, closeUp, Flexoid, Framing, keepOut, overShoulder, Performer, PRESETS, Seat, Solid, twoShot, wayRound } from '../src';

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
    expect(foot().setY(0).distanceTo(stood!.setY(0))).toBeLessThan(0.15);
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
