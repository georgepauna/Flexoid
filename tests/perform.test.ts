import { describe, expect, it } from 'vitest';
import { BoxGeometry, Euler, Matrix4, Mesh, Object3D, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import '../src/node';
import { bestGrip, BONE_NAMES, Cast, CastEvent, clearView, closeUp, Flexoid, Framing, graspsFor, gripOn, handLaid, handled, handTurn, handledAs, HANDLED_KINDS, HandledKind, HandleGrasp, handlingFor, handlingOf, KindBox, ownBox, handOpen, handPads, hanging, keepOut, laidGap, Mounted, Pose, Solver, overShoulder, packGame, Performer, pointFor, PRESETS, Seat, Solid, solidWorld, SpotGrasp, twoShot, unpackGame, wayRound, withinLimits, writeInto } from '../src';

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

  it('from a start right up against something, or in it, no leg goes further in than the start lies, nor the last nearer than the place', () => {
    const T = TABLE as Solid & { size: Vector3 };
    for (const [from, to] of [[new Vector3(0, 0, 1.09), new Vector3(0, 0, 3)], [new Vector3(0, 0, 1.15), new Vector3(0, 0, 3)], [new Vector3(0.1, 0, 2.6), new Vector3(0.1, 0, 1.095)]]) {
      const way = wayRound(from, to, [TABLE], 0.3), marks = [from, ...way], most = Math.max(inside(T, from), inside(T, to)) + 1e-3;
      expect(way[way.length - 1].distanceTo(to)).toBe(0);
      for (let i = 1; i < marks.length; i++)
        for (let u = 0; u <= 1; u += 0.05) expect(inside(T, marks[i - 1].clone().lerp(marks[i], u))).toBeLessThan(most);
    }
  });

  it('into a gap narrower than a body is kept (a chair pulled out from its table) it goes round, not through', () => {
    const a = { at: new Vector3(0, 0, 0), size: new Vector3(1.6, 0.75, 0.8) }, b = { at: new Vector3(0, 0, 1.1), size: new Vector3(1.6, 0.75, 0.8) };
    const from = new Vector3(0, 0, -1.5), to = new Vector3(0, 0, 0.55), way = wayRound(from, to, [a, b], 0.34), marks = [from, ...way];
    expect(way.length).toBeGreaterThan(1);
    for (let i = 1; i < marks.length; i++)
      for (let u = 0; u <= 1; u += 0.05) for (const o of [a, b]) expect(inside(o, marks[i - 1].clone().lerp(marks[i], u))).toBeLessThan(0);
  });

  it('in by a door narrower than a body is kept, it comes no nearer to what the place lies against than the place lies', () => {
    const wall = (x: number, z: number, w: number, d: number) => ({ at: new Vector3(x, 0, z), size: new Vector3(w, 2.5, d) });
    const table = { at: new Vector3(0, 0, -0.6), size: new Vector3(1.8, 0.75, 0.8) }, from = new Vector3(-1.6, 0, 3.6);
    for (const [door, x] of [[0.65, 1.0], [0.55, 1.05]]) {
      const l = 0.67 - door / 2 + 3, r = 3 - 0.67 - door / 2, to = new Vector3(x, 0, -0.9);
      const way = wayRound(from, to, [wall(0, -3, 6, 0.2), wall(-3, 0, 0.2, 6), wall(3, 0, 0.2, 6), wall(-3 + l / 2, 3, l, 0.2), wall(3 - r / 2, 3, r, 0.2), table], 0.34), marks = [from, ...way];
      expect(way.length).toBeGreaterThan(1);
      for (let i = 1; i < marks.length; i++)
        for (let u = 0; u <= 1; u += 0.02) expect(inside(table, marks[i - 1].clone().lerp(marks[i], u))).toBeLessThan(inside(table, to) + 0.006);
    }
  });

  it('a big body in a gap it just fits, between a table and a bench, goes on along it and not the long way round', () => {
    const box = (x: number, z: number, w: number, d: number, h = 0.9) => ({ at: new Vector3(x, 0, z), size: new Vector3(w, h, d) });
    const solids = [box(0, 0, 2, 0.9, 0.75), box(0, 1.025, 1.8, 0.35, 0.45), ...[-0.7, 0, 0.7].map((x) => box(x, -1.055, 0.45, 0.45)), box(1.605, 0, 0.45, 0.45)];
    const from = new Vector3(-0.35, 0, 0.65), to = new Vector3(-1.92, 0, 0.5), marks = [from, ...wayRound(from, to, solids, 0.4, 2.05)];
    expect(marks.reduce((s, m, i) => (i ? s + m.distanceTo(marks[i - 1]) : 0), 0)).toBeLessThan(2 * from.distanceTo(to));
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

  it('a frame of no time moves nothing: not one who watches aside with a hand to the jaw and a bag hanging from the other, nor one who walks; and played on, it is where it would have been', () => {
    const kept = packGame(Flexoid.gameData(PRESETS.Scrapper, { lod: 2, face: true }));
    // the same scene twice: one played straight through, one with frames of no time in it
    const stage = () => {
      const cast = new Cast(), scene = new Object3D(), ann = cast.add(Flexoid.fromGameData(unpackGame(kept))), ben = cast.add(Flexoid.fromGameData(unpackGame(kept)));
      const bag = handled(new Object3D(), { grasps: [{ handle: [0, 0, 0], thick: 0.022, either: true, round: true, arc: 100 }], weight: [0, 0, 0.2] });
      scene.add(ann.root, ben.root, bag);
      ann.place(0, 0, 0);
      ben.place(1.6, 0.4, Math.PI);
      const head = ann.flexoid.getBone('Head'), q = new Quaternion(), h = new Quaternion(), o = new Vector3();
      // (a palm to its own jaw: the place and the turn of the hand are the head's, as it is turned to whom it watches)
      const jaw = () => head.localToWorld(o.set(-0.09, 0.02, 0.09)), lie = () => handTurn('R', new Vector3(-0.15, 0.95, -0.25).applyQuaternion(head.getWorldQuaternion(h)), new Vector3(-0.85, 0, 0.5).applyQuaternion(h), q);
      ann.watch(ben).reach('R', jaw, { grasp: false, turn: lie, pole: new Vector3(-0.25, -1, 0.2) }).take('L', bag, { now: true, keep: hanging });
      ben.goTo(1.6, -2.5);
      return { cast, scene, ann, ben, bag };
    };
    const all = (st: ReturnType<typeof stage>) => {
      st.scene.updateWorldMatrix(true, true);
      return [...Object.values(st.ann.flexoid.bones), ...Object.values(st.ben.flexoid.bones), st.bag].flatMap((b) => b.matrixWorld.toArray());
    };
    const far = (a: number[], b: number[]) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0);
    const one = stage(), two = stage();
    for (let i = 0; i < 90; i++) {
      one.cast.update(DT);
      two.cast.update(DT);
      // every now and then the second is paused for a few frames: nothing in it moves, and nothing is told
      if (i % 9 !== 4) continue;
      const was = all(two), told = two.cast.events.length;
      for (let k = 0; k < 3; k++) two.cast.update(0);
      expect(far(all(two), was), `still at frame ${i}`).toBeLessThan(1e-6);
      expect(two.cast.events.length).toBe(told);
    }
    // (the hand is at the jaw, and the walker under way: it was a scene with something in it)
    expect(one.ann.flexoid.getBone('RightHand').getWorldPosition(new Vector3()).distanceTo(one.ann.flexoid.getBone('Head').getWorldPosition(new Vector3()))).toBeLessThan(0.3);
    expect(one.ben.state).toBe('going');
    expect(far(all(one), all(two)), 'the same as played straight through').toBeLessThan(1e-4);
    for (const st of [one, two]) (st.ann.flexoid.dispose(), st.ben.flexoid.dispose());
  });

  it('backs off someone with its eyes on them, and goes aside of them, without turning round to set off (`facing`)', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight));
    ben.place(0, 1.0, Math.PI);
    ann.place(0, 0, 0);
    run(cast, 0.3, undefined, true);
    const clips = new Set<string>();
    let off = 0, there = 0;
    const each = () => (clips.add(ann.flexoid.playing ?? ''), (off = Math.max(off, Math.abs(wrap(Math.atan2(ben.at.x - ann.at.x, ben.at.z - ann.at.z) - ann.yaw)))));
    ann.goTo(0, -1.3, { face: ben, facing: true, then: () => there++ });
    expect(run(cast, 8, each)).toBeLessThan(4.5);
    expect(there).toBe(1);
    expect(Math.hypot(ann.at.x, ann.at.z + 1.3)).toBeLessThan(0.03);
    // its back was never turned to him, and its legs stepped back
    expect(off).toBeLessThan(12 * DEG);
    expect([...clips]).toContain('WalkBack');
    expect(ann.flexoid.playing).toBe('Idle');
    // aside of him: a step to the side, turned to him all the way as he comes to lie another way
    clips.clear();
    off = 0;
    ann.goTo(1.4, -1.3, { face: ben, facing: true, then: () => there++ });
    expect(run(cast, 8, each)).toBeLessThan(4.5);
    expect(there).toBe(2);
    expect(Math.hypot(ann.at.x - 1.4, ann.at.z + 1.3)).toBeLessThan(0.03);
    expect(off).toBeLessThan(25 * DEG);
    expect([...clips].some((c) => c.startsWith('Strafe'))).toBe(true);
    // (without it, the same walk is a turn round and a turn back)
    let turned = 0, was = ann.yaw;
    ann.goTo(0, -1.3, { face: ben, then: () => there++ });
    run(cast, 8, () => ((turned += Math.abs(wrap(ann.yaw - was))), (was = ann.yaw)));
    expect(there).toBe(3);
    expect(turned).toBeGreaterThan(120 * DEG);
    ann.flexoid.dispose();
    ben.flexoid.dispose();
  });

  it('one that starts right up against a table, or in it, walks off and round it no further in, and to a place right up against it', () => {
    const cast = new Cast({ solids: [TABLE] }), ann = cast.add(new Flexoid(PRESETS.Scrapper)), T = TABLE as Solid & { size: Vector3 };
    for (const [x, z, tx, tz] of [[0, 1.15, 0, 3], [0.1, 2.6, 0.1, 1.095]]) {
      let there = 0, deepest = -Infinity;
      ann.place(x, z, 0).goTo(tx, tz, { then: () => there++ });
      run(cast, 20, () => (deepest = Math.max(deepest, inside(T, ann.at))));
      expect(there).toBe(1);
      expect(deepest).toBeLessThan(Math.max(inside(T, new Vector3(x, 0, z)), inside(T, new Vector3(tx, 0, tz))) + 1e-3);
    }
    ann.flexoid.dispose();
  });

  it('gets round a corner it passed a little early, and goes between two it set off right up against no nearer to either', () => {
    const cast = new Cast({ solids: [TABLE] }), ann = cast.add(new Flexoid(PRESETS.Scrapper));
    let there = 0;
    ann.place(0.84, 1.5, 0).goTo(-2.2, 0.96, { then: () => there++ });
    run(cast, 20);
    expect(there).toBe(1);
    // a corridor 0.2 m wide, set off from its middle turned towards one side
    const a = { at: new Vector3(0, 0, -0.5), size: new Vector3(8, 0.75, 1) }, b = { at: new Vector3(0, 0, 0.7), size: new Vector3(8, 0.75, 1) }, alley = new Cast({ solids: [a, b] });
    cast.remove(ann);
    const ben = alley.add(ann.flexoid);
    let least = Infinity;
    for (const yaw of [Math.PI + 50 * DEG, Math.PI - 50 * DEG]) {
      ben.place(0, 0.1, yaw).goTo(3.2, 0.1, { then: () => there++ });
      run(alley, 15, () => (least = Math.min(least, -inside(a, ben.at), -inside(b, ben.at))));
    }
    expect(there).toBe(3);
    expect(least).toBeGreaterThan(0.098);
    ann.flexoid.dispose();
  });

  it('on the last of the way it comes no nearer to the table than the place lies, round one standing in the way; and it goes through a doorway a body fits', () => {
    const table = { at: new Vector3(0, 0, 0), size: new Vector3(1.6, 0.75, 0.8) }, cast = new Cast({ solids: [table] });
    const ann = cast.add(new Flexoid(PRESETS.Orc)), kid = cast.add(new Flexoid({ ...PRESETS.Scrapper, body: { ...PRESETS.Scrapper.body, height: 1.2 } }));
    kid.place(-0.22, -0.51, 0);
    let there = 0, deepest = -1;
    ann.place(0.884, -0.268, 3.2).goTo(-0.5, -0.44, { then: () => there++ });
    run(cast, 15, () => (deepest = Math.max(deepest, inside(table, ann.at))));
    expect(there).toBe(1);
    expect(deepest).toBeLessThan(-0.035);
    // a room with a door 0.65 m wide: narrower than the room a body is given, wider than it is held off each post
    const wall = (x: number, z: number, w: number, d: number) => ({ at: new Vector3(x, 0, z), size: new Vector3(w, 2.5, d) }), side = (3 - 0.325) / 2;
    const room = new Cast({ solids: [wall(0, -3, 6, 0.2), wall(-3, 0, 0.2, 6), wall(3, 0, 0.2, 6), wall(-3 + side, 3, 3 - 0.325, 0.2), wall(3 - side, 3, 3 - 0.325, 0.2)] });
    cast.remove(ann);
    const ben = room.add(ann.flexoid);
    ben.place(0, -1, 0).goTo(2, 5, { then: () => there++ });
    run(room, 20);
    expect(there).toBe(2);
    ann.flexoid.dispose();
    kid.flexoid.dispose();
  });

  it('in by a narrow door to a place right up against a table, past its corner; and put behind a box the place lies against, it finds the way round', () => {
    const wall = (x: number, z: number, w: number, d: number) => ({ at: new Vector3(x, 0, z), size: new Vector3(w, 2.5, d) });
    // a door 0.65 m wide off to one side, and the place 0.1 m off the table's end, the way to it by the table's near corner
    const l = 0.67 - 0.325 + 3, r = 3 - 0.67 - 0.325, table = { at: new Vector3(0, 0, -0.6), size: new Vector3(1.8, 0.75, 0.8) };
    const room = new Cast({ solids: [wall(0, -3, 6, 0.2), wall(-3, 0, 0.2, 6), wall(3, 0, 0.2, 6), wall(-3 + l / 2, 3, l, 0.2), wall(3 - r / 2, 3, r, 0.2), table] });
    const ann = room.add(new Flexoid(PRESETS.Scrapper));
    let there = 0, deepest = -1;
    ann.place(-1.6, 3.6, Math.PI).goTo(1.0, -0.9, { then: () => there++ });
    run(room, 15, () => (deepest = Math.max(deepest, inside(table, ann.at))));
    expect(there).toBe(1);
    expect(deepest).toBeLessThan(0);
    // moved by the scene behind a box as it sets off: round the box, not through it
    const box = { at: new Vector3(0, 0, 1.63), size: new Vector3(1.6, 0.45, 0.35) }, cast = new Cast({ solids: [box, { at: new Vector3(0, 0, 2.6), size: new Vector3(1.6, 0.75, 0.8) }] });
    room.remove(ann);
    const ben = cast.add(ann.flexoid);
    deepest = -1;
    ben.place(-0.69, 1.93, 0).goTo(-0.55, 1.97, { then: () => there++ });
    cast.update(DT);
    ben.at.set(-0.55, 0, 1.34);
    run(cast, 15, () => (deepest = Math.max(deepest, inside(box, ben.at))));
    expect(there).toBe(2);
    expect(deepest).toBeLessThan(-0.1);
    ann.flexoid.dispose();
  });

  it('held up by a child at the corner of what its place lies against, it is let near and not thrown back out; from right up against a table and its chair, it goes on along them', () => {
    const cast = new Cast({ solids: [{ at: new Vector3(0, 0, 0), size: new Vector3(1.6, 0.75, 0.8) }] });
    const ann = cast.add(new Flexoid(PRESETS.Scrapper)), kid = cast.add(new Flexoid({ ...PRESETS.Scrapper, body: { ...PRESETS.Scrapper.body, height: 1.2 } }));
    kid.place(0.6, -1.0, 0);
    let there = 0, step = 0;
    ann.place(1.6, -0.6, -Math.PI / 2).goTo(0.3, -0.58, { then: () => there++ });
    const was = ann.at.clone();
    run(cast, 10, () => ((step = there ? step : Math.max(step, Math.hypot(ann.at.x - was.x, ann.at.z - was.z))), was.copy(ann.at)));
    expect(there).toBe(1);
    expect(step).toBeLessThan(0.035);
    // a table a little turned, the chair it stands at pulled out, another beside that and a wall behind: out along the table
    const yaw = -0.018, b = (x: number, z: number, w: number, d: number, h = 0.9) => ({ at: new Vector3(x, 0, z), size: new Vector3(w, h, d), yaw });
    const room = new Cast({ solids: [b(0, 0, 1.206, 0.686, 0.75), b(-0.125, 0.815, 0.45, 0.45), b(0.365, 0.791, 0.45, 0.45), b(-0.209, -0.949, 0.45, 0.45), b(-1.161, 1.6, 1.32, 0.366, 2)] });
    cast.remove(ann);
    const ben = room.add(ann.flexoid);
    ben.place(-0.105, 0.497, 0).goTo(2.885, -1.349, { then: () => there++ });
    run(room, 12);
    expect(there).toBe(2);
    ann.flexoid.dispose();
    kid.flexoid.dispose();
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
    // (square but for what the clip has it look at, which is ahead of it again before the clip is round)
    let least = 1, most = 0;
    run(cast, 8, () => {
      const x = Math.abs(ann.flexoid.getBone('Head').getWorldDirection(new Vector3()).x);
      (least = Math.min(least, x)), (most = Math.max(most, x));
    }, true);
    expect(least).toBeLessThan(0.05);
    expect(most).toBeLessThan(0.45);
  });

  it('one who cannot turn their feet turns the upper body to whom they speak with: from the waist on a seat, about its own length lying', () => {
    // (ben sits as ann does and watches nothing: what the clip alone makes of a trunk at any moment)
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid;
    f.expression.wandering = false;
    const way = (bone: 'Hips' | 'Spine' | 'Chest' | 'Head', of = f) => of.getBone(bone).getWorldDirection(new Vector3());
    const yaw = (bone: 'Hips' | 'Spine' | 'Chest' | 'Head', of = f) => ((n) => Math.atan2(n.x, n.z) / DEG)(way(bone, of));
    ann.place(0, 0, 0).stand('Sit', 0);
    ben.place(0, -3, 0).stand('Sit', 0);
    run(cast, 0.5, undefined, true);
    const y = ann.eyes().y, at = (deg: number) => new Vector3(Math.sin(deg * DEG) * 1.4, y, Math.cos(deg * DEG) * 1.4);
    const square = { hips: yaw('Hips'), chest: yaw('Chest') };
    // someone beside it, 70 degrees round: watched as ever, the head goes and the chest helps a little
    ann.watch(at(70));
    run(cast, 2, undefined, true);
    expect(ann.looks.waist).toBe(0);
    const plain = yaw('Chest') - square.chest;
    expect(plain).toBeLessThan(18);
    // turned to: the trunk takes a good half of it, the waist some and the chest more, the head the rest; the hips stay on the seat
    ann.watch(at(70), { trunk: 1 });
    run(cast, 2, undefined, true);
    expect(ann.looks.waist).toBeGreaterThan(12);
    expect(ann.looks.chest).toBeGreaterThan(ann.looks.waist);
    expect(ann.looks.waist + ann.looks.chest).toBeGreaterThan(35);
    expect(ann.looks.waist + ann.looks.chest).toBeLessThan(40);
    expect(yaw('Chest') - square.chest, 'the shoulders are turned to them').toBeGreaterThan(plain + 15);
    expect(yaw('Spine') - square.hips, 'and the waist with them').toBeGreaterThan(8);
    expect(Math.abs(yaw('Hips') - square.hips)).toBeLessThan(0.5);
    expect(Math.abs(yaw('Head') - 70), 'the head faces them, the eyes making up the rest').toBeLessThan(14);
    expect(ann.facing / DEG).toBeCloseTo(ann.looks.head + ann.looks.chest + ann.looks.waist, 5);
    // no back twists further than a back does, however far round they are
    ann.watch(at(-120), { trunk: 1 });
    run(cast, 2.5, undefined, true);
    expect(ann.looks.waist + ann.looks.chest).toBeGreaterThan(-42.5);
    expect(ann.looks.waist + ann.looks.chest).toBeLessThan(-38);
    expect(withinLimits(f).filter((s) => s.joint === 'spine' || s.joint === 'neck')).toEqual([]);
    // and let go, it sits square again
    ann.watch(null);
    run(cast, 2.5, undefined, true);
    expect(Math.abs(ann.looks.waist)).toBeLessThan(0.3);
    expect(Math.abs(yaw('Chest') - yaw('Chest', ben.flexoid))).toBeLessThan(1);

    // on its back the look turns about the body's own length: the head rolls on its pillow to whoever stands by the bed
    ann.stand('Lie', 0);
    run(cast, 0.5, undefined, true);
    expect(way('Head').y, 'it faces the ceiling').toBeGreaterThan(0.95);
    const head = f.getBone('Head').getWorldPosition(new Vector3());
    for (const side of [1, -1]) {
      ann.watch(new Vector3(0.8 * side, 1.5, head.z + 0.5), { trunk: 0.3 });
      run(cast, 2.5, undefined, true);
      const nose = way('Head'), chest = way('Chest');
      expect(nose.x * side, 'the face is turned to them').toBeGreaterThan(0.3);
      expect(nose.y, 'and still up off the pillow').toBeGreaterThan(0.6);
      expect(chest.x * side, 'the shoulders a little').toBeGreaterThan(0.04);
      expect(chest.x * side).toBeLessThan(0.3);
    }
    ann.watch(null);
    run(cast, 2.5, undefined, true);
    expect(Math.abs(way('Head').x)).toBeLessThan(0.08);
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
    expect(bone(ann, 'Chest').z - chest0.z).toBeGreaterThan(0.025);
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

describe('an arm that reaches as an arm does', () => {
  /** What is odd about a body as it stands, the arm of `hand` above all: every joint past its range, and what is inside every range and still not how a body does it. */
  const odd = (p: Performer, hand: 'L' | 'R', to: Vector3 | null, was: { el: Vector3; wr: Vector3 } | null): { faults: string[]; now: { el: Vector3; wr: Vector3 } } => {
    const f = p.flexoid, K = f.rig.params.height / 1.75, side = hand === 'L' ? 'Left' : 'Right', faults: string[] = [];
    const S = bone(p, `${side}UpperArm`), E = bone(p, `${side}LowerArm`), W = bone(p, `${side}Hand`), cm = (v: number) => `${((v * 100) / K).toFixed(1)} cm`;
    for (const st of withinLimits(f, 1)) faults.push(`${st.joint} ${st.what} ${st.over.toFixed(0)} over`);
    // an elbow lifted over its shoulder with the hand hanging under it
    const wing = Math.min(E.y - S.y, E.y - W.y);
    if (wing > 0.04 * K) faults.push(`elbow over shoulder and hand ${cm(wing)}`);
    // an elbow, or the middle of a forearm, in the ribs
    const chest = f.getBone('Chest'), back = chest.getWorldQuaternion(new Quaternion()).invert(), cp = chest.getWorldPosition(new Vector3());
    const wide = f.rig.dims.shX * 0.86 * K, thick = (0.105 * (f.rig.params.chest ?? 1) + 0.03 * (f.rig.params.bust ?? 0)) * K;
    const into = (c: Vector3) => {
      const q = c.clone().sub(cp).applyQuaternion(back);
      if (q.y < -0.45 * K || q.y > 0.16 * K) return 0;
      const deep = (q.z < 0 ? 0.85 : 1) * thick, e = Math.hypot(q.x / wide, q.z / deep);
      return e < 1 ? (1 - e) * deep : 0;
    };
    const ribs = Math.max(into(E), into(E.clone().lerp(W, 0.5)));
    if (ribs > 0.015 * K) faults.push(`arm in the ribs ${cm(ribs)}`);
    // a hand in the trunk, or in the head (a ball about its middle)
    const head = f.getBone('Head'), hs = f.rig.dims.hs * K, skull = new Vector3(0, 0.095 * hs, 0.018 * K).applyQuaternion(head.getWorldQuaternion(new Quaternion())).add(head.getWorldPosition(new Vector3()));
    const G = f.grips[hand].getWorldPosition(new Vector3()), body = Math.max(into(W), into(G), 0.115 * hs - W.distanceTo(skull), 0.115 * hs - G.distanceTo(skull));
    if (body > 0.015 * K) faults.push(`hand in the body ${cm(body)}`);
    // an elbow that goes round faster than its hand moves has jumped from one side to another
    const now = { el: E.clone().sub(S), wr: W.clone().sub(S) }, jump = was ? now.el.distanceTo(was.el) - 1.5 * now.wr.distanceTo(was.wr) : 0;
    if (jump > 0.03 * K) faults.push(`elbow jumps ${cm(jump)}`);
    // a trunk bowed to what is over the shoulder, bowed double, leant back or far aside
    const up = bone(p, 'Neck').sub(bone(p, 'Hips')), fwd = Math.atan2(up.x * Math.sin(p.yaw) + up.z * Math.cos(p.yaw), up.y) / DEG, aside = Math.atan2(up.x * Math.cos(p.yaw) - up.z * Math.sin(p.yaw), up.y) / DEG;
    if (to && to.y > S.y + 0.16 * K && fwd > 20) faults.push(`bowed ${fwd.toFixed(0)} to a thing overhead`);
    if (fwd > 50 || fwd < -12 || Math.abs(aside) > 22) faults.push(`trunk ${fwd.toFixed(0)} forward, ${aside.toFixed(0)} aside`);
    return { faults, now };
  };

  it('sent anywhere round the body it gets there as an arm does or says at once that it cannot: no joint past its range, the elbow neither winged nor in the ribs, the trunk not bowed to what is overhead', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid, scene = new Object3D();
    // (and one like her who is sent nowhere, to tell a hand that has set out from one that only stands there)
    const idle = new Cast(), twin = idle.add(new Flexoid(PRESETS.Scrapper));
    scene.add(ann.root, twin.root);
    ann.place(0, 0, 0), twin.place(0, 0, 0);
    const both = (seconds: number, each?: () => void) => run(cast, seconds, () => (idle.update(DT), each?.()), true);
    both(0.3);
    const grip = () => f.grips.R.getWorldPosition(new Vector3()), home = () => twin.flexoid.grips.R.getWorldPosition(new Vector3());
    const bad: string[] = [];
    let got = 0, not = 0;
    // (the right hand: its own side is -X)
    for (const x of [-0.6, -0.4, -0.2, 0, 0.2])
      for (const y of [0.6, 0.9, 1.2, 1.5, 1.8])
        for (const z of [-0.3, 0, 0.25, 0.5]) {
          const to = new Vector3(x, y, z), name = `to ${x} ${y} ${z}`;
          let there = 0, failed = 0, n = 0, was: ReturnType<typeof odd>['now'] | null = null, moved = 0;
          const each = () => {
            n++;
            const o = odd(ann, 'R', to, was);
            was = o.now;
            for (const fault of o.faults) if (!bad.some((b) => b.startsWith(name))) bad.push(`${name}: ${fault} (frame ${n})`);
            if (failed) moved = Math.max(moved, grip().distanceTo(home()));
          };
          ann.reach('R', to, { ease: 0.3, then: () => (there = n + 1), fail: () => (failed = n + 1) });
          cast.update(DT), idle.update(DT), each();
          // said in the frame it is asked, before the hand has set out; and one that cannot is called back as `take` does
          if (failed) ann.reach('R', null, { ease: 0.2 });
          both(failed ? 0.5 : 1.3, each);
          if (failed === 1 && !there && moved < 0.01) not++;
          else if (there && !failed && grip().distanceTo(to) < 0.05) got++;
          else bad.push(`${name}: neither there nor said at once (there ${there}, failed ${failed}, ${grip().distanceTo(to).toFixed(3)} off, moved ${moved.toFixed(3)})`);
          ann.reach('R', null, { ease: 0.2 });
          both(0.45, each);
        }
    expect(bad).toEqual([]);
    // (both happen: what is before the body and at its side is got to, what is behind its back or far off is not)
    expect(got).toBeGreaterThan(30);
    expect(not).toBeGreaterThan(30);
    f.dispose();
    twin.flexoid.dispose();
  });

  it('the trunk bows to what is down and leans in to what is level, and does not bow to what is overhead: a handle over the shoulder and past the arm is not gone for', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid, scene = new Object3D();
    const knob = handled(new Object3D(), { grasps: [{ handle: [0, 0, 0], along: [1, 0, 0], thick: 0.022, either: true, round: true }] });
    scene.add(ann.root, knob);
    ann.place(0, 0, 0);
    run(cast, 0.3, undefined, true);
    const bowed = () => {
      const up = bone(ann, 'Neck').sub(bone(ann, 'Hips'));
      return Math.atan2(up.z, up.y) / DEG;
    };
    const sent = (x: number, y: number, z: number) => {
      let there = false, failed = 0, n = 0, most = 0;
      knob.position.set(x, y, z);
      ann.reach('R', knob, { ease: 0.3, then: () => (there = true), fail: () => (failed = n + 1) });
      run(cast, 1, () => (n++, (most = Math.max(most, bowed()))), true);
      const off = f.grips.R.getWorldPosition(new Vector3()).distanceTo(knob.position);
      ann.reach('R', null, { ease: 0.2 });
      run(cast, 0.5, undefined, true);
      return { there, failed, most, off };
    };
    // down on a low table, a long way out: bowed to
    const low = sent(-0.2, 0.8, 0.5);
    expect(low.there).toBe(true);
    expect(low.off).toBeLessThan(0.05);
    expect(low.most).toBeGreaterThan(20);
    // a little over the shoulder: leant in to, a little
    const high = sent(-0.2, 1.6, 0.55);
    expect(high.there).toBe(true);
    expect(high.most).toBeLessThan(12);
    // well over it, where only a deep bow would bring the shoulder near enough: said at once, and the trunk stays upright
    const over = sent(-0.2, 1.7, 0.55);
    expect([over.there, over.failed]).toEqual([false, 1]);
    expect(over.most).toBeLessThan(3);
    f.dispose();
  });

  it('a hand sent on from one place to another goes from where it is, neither home first nor there at a stroke; one called back from a handle that moves on comes away from where it let go', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid, scene = new Object3D();
    const door = new Object3D(), knob = handled(new Object3D(), { grasps: [{ handle: [0, 0, 0], thick: 0.022, either: true, round: true }] });
    scene.add(ann.root, door);
    door.add(knob);
    ann.place(0, 0, 0);
    run(cast, 0.3, undefined, true);
    const grip = () => f.grips.R.getWorldPosition(new Vector3()), home = grip();
    const a = new Vector3(-0.3, 1.45, 0.4), b = new Vector3(-0.1, 0.95, 0.42);
    ann.reach('R', a, { ease: 0.3 });
    run(cast, 0.8, undefined, true);
    expect(grip().distanceTo(a)).toBeLessThan(0.03);
    // sent on: every frame a little further along, on the way from the one to the other and not by where it hangs
    let was = grip(), step = 0, astray = 0, there = 0, n = 0;
    ann.reach('R', b, { ease: 0.4, then: () => (there = n) });
    const line = b.clone().sub(a), long = line.length();
    line.normalize();
    run(cast, 1.2, () => {
      n++;
      const g = grip(), along = Math.max(0, Math.min(long, g.clone().sub(a).dot(line)));
      step = Math.max(step, g.distanceTo(was));
      astray = Math.max(astray, g.distanceTo(a.clone().addScaledVector(line, along)));
      was = g;
    }, true);
    expect(there).toBeGreaterThan(10);
    expect(grip().distanceTo(b)).toBeLessThan(0.03);
    expect(step).toBeLessThan(0.05);
    expect(astray).toBeLessThan(0.06);
    expect(home.distanceTo(a.clone().lerp(b, 0.5))).toBeGreaterThan(0.2);
    ann.reach('R', null, { ease: 0.2 });
    run(cast, 0.6, undefined, true);
    // a hand laid on a handle; called back as the door swings on, it does not go after the handle
    knob.position.set(-0.25, 1.1, 0.45);
    ann.reach('R', knob, { ease: 0.3 });
    run(cast, 0.8, undefined, true);
    expect(grip().distanceTo(knob.getWorldPosition(new Vector3()))).toBeLessThan(0.03);
    const let_ = grip();
    ann.reach('R', null, { ease: 0.4 });
    let after = 0;
    run(cast, 0.4, () => ((door.position.x += 0.6 * DT), (after = Math.max(after, grip().x - let_.x))), true);
    expect(after).toBeLessThan(0.02);
    f.dispose();
  });
});

describe('hands that show', () => {
  it('points at what is out of reach: the arm out from the shoulder towards it, the forefinger along the way, until it is let go', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid, told: string[] = [];
    cast.on((e) => told.push(e.kind));
    ann.place(0, 0, 0);
    const far = new Vector3(6, 2.6, 5), tip = (name: 'LeftIndexDistal' | 'LeftMiddleDistal') => bone(ann, name);
    ann.point('L', far);
    run(cast, 1.2, undefined, true);
    // shoulder, wrist and the thing in one line, the arm all but straight
    const S = bone(ann, 'LeftUpperArm'), W = bone(ann, 'LeftHand'), way = far.clone().sub(S).normalize();
    expect(W.clone().sub(S).normalize().dot(way)).toBeGreaterThan(0.985);
    const E = bone(ann, 'LeftLowerArm');
    expect(W.distanceTo(S) / (E.distanceTo(S) + W.distanceTo(E))).toBeGreaterThan(0.93);
    // the forefinger goes on along it; the others are curled back into the hand
    const fore = tip('LeftIndexDistal').sub(W).dot(way), rest = tip('LeftMiddleDistal').sub(W).dot(way);
    expect(fore).toBeGreaterThan(0.11);
    expect(fore - rest).toBeGreaterThan(0.03);
    // it goes on pointing at a thing that moves; an open hand shows the way with all its fingers out
    far.set(-2, 1.2, 6);
    ann.point('L', far, { hand: 'open', palm: 'in' });
    run(cast, 1.2, undefined, true);
    const S2 = bone(ann, 'LeftUpperArm'), W2 = bone(ann, 'LeftHand'), way2 = far.clone().sub(S2).normalize();
    expect(W2.clone().sub(S2).normalize().dot(way2)).toBeGreaterThan(0.97);
    expect(tip('LeftMiddleDistal').sub(W2).dot(way2)).toBeGreaterThan(0.11);
    // (the palm to the side: the thumb is on top)
    expect(bone(ann, 'LeftThumbDistal').y).toBeGreaterThan(bone(ann, 'LeftLittleDistal').y);
    // none of that was refused or fell short; straight behind it, where no arm goes, it is not refused either (a reach would
    // not set out): it points as near that way as an arm does, stays out, and says once that it is short of it
    expect(told).not.toContain('short');
    let failed = 0;
    far.set(0.5, 1.4, -6);
    ann.point('L', far, { fail: () => failed++ });
    run(cast, 1.5, undefined, true);
    const S3 = bone(ann, 'LeftUpperArm'), near = bone(ann, 'LeftHand').sub(S3).normalize().dot(far.clone().sub(S3).normalize());
    expect([failed, told.filter((k) => k === 'short').length]).toEqual([1, 1]);
    expect(near).toBeGreaterThan(0.9);
    expect(near).toBeLessThan(0.99);
    // let go, the arm hangs again and the fingers are the clip's
    ann.point('L', null);
    run(cast, 1.5, undefined, true);
    expect(bone(ann, 'LeftHand').y).toBeLessThan(1.05);
    f.dispose();
  });

  it('brings a point of what it holds to a place: the end of a strap, not the fist that has it', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper));
    const strap = handled(new Object3D(), { grasps: [{ handle: [0, 0, 0], thick: 0.02, either: true, round: true }], spots: { tip: [0, 0.22, 0] } });
    ann.place(0, 0, 0).take('R', strap, { now: true });
    const end = () => strap.localToWorld(new Vector3(0, 0.22, 0)), place = new Vector3(-0.1, 1.25, 0.38);
    let there = 0;
    ann.reach('R', place, { by: 'tip', ease: 0.4, then: () => there++ });
    run(cast, 1.5, undefined, true);
    expect(there).toBe(1);
    expect(end().distanceTo(place)).toBeLessThan(0.012);
    // (the fist itself is a strap's length from there)
    expect(ann.flexoid.grips.R.getWorldPosition(new Vector3()).distanceTo(place)).toBeGreaterThan(0.18);
    // a point given in the thing's own space does as well, and the place may move
    place.set(-0.2, 1.1, 0.42);
    ann.reach('R', place, { by: [0, 0.1, 0], ease: 0.4 });
    run(cast, 1.5, undefined, true);
    expect(strap.localToWorld(new Vector3(0, 0.1, 0)).distanceTo(place)).toBeLessThan(0.012);
    ann.flexoid.dispose();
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
    // in the hand, and still in the scene: the cast puts it where the hand has it
    expect(ann.flexoid.holding('R')).toBe(cup);
    expect(cup.parent).toBe(scene);
    expect(cup.getWorldPosition(new Vector3()).distanceTo(ann.flexoid.grips.R.getWorldPosition(new Vector3()))).toBeLessThan(1e-4);
    // the eyes went with the hand, and are back on what was watched
    expect(down).toBeGreaterThan(8);
    expect(ann.looks.head).toBeGreaterThan(30);
    ann.give('R', ben, { then: () => log.push('given') });
    run(cast, 2.5, undefined, true);
    expect(log).toEqual(['taken', 'given']);
    const hand = (['L', 'R'] as const).find((h) => ben.flexoid.holding(h) === cup)!;
    expect(hand).toBeDefined();
    expect(ann.flexoid.holding('R')).toBeNull();
    expect(cup.parent).toBe(scene);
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

describe('a shot that holds still', () => {
  it('is not moved by a head that shakes or nods, comes round after a face no further than it must, and goes with one who walks off', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight));
    ann.place(0, 0, 0);
    ben.place(0.3, 1.6, Math.PI);
    run(cast, 1, undefined, true);
    // the shots, begun: each is filled again every frame from here on
    const close = closeUp(ann), both = twoShot(ann, ben), past = overShoulder(ben, ann), shots = [close, both, past], was = shots.map((s) => [s.from.clone(), s.at.clone()]);
    const lo = [new Vector3(), new Vector3()].map((v) => v.setScalar(Infinity)), hi = lo.map((v) => v.clone().negate());
    let moved = 0, loose = 0;
    const first = closeUp(ann).from.clone();
    for (const name of ['ShakeHead', 'Nod'] as const) {
      ann.gesture(name);
      for (let t = 0; t < 2; t += DT) {
        cast.update(DT);
        [ann.eyes(), ann.head()].forEach((p, i) => (lo[i].min(p), hi[i].max(p)));
        closeUp(ann, {}, close), twoShot(ann, ben, {}, both), overShoulder(ben, ann, {}, past);
        shots.forEach((s, i) => (moved = Math.max(moved, s.from.distanceTo(was[i][0]), s.at.distanceTo(was[i][1]))));
        // (and one begun anew in every frame, which keeps nothing, is where it was to within what the body sways)
        loose = Math.max(loose, closeUp(ann).from.distanceTo(first));
      }
    }
    // the eyes go a hand's breadth about, and what a camera is aimed at not much further than the body sways under them; still, the two are one
    const [eyes, head] = lo.map((v, i) => hi[i].distanceTo(v));
    expect(eyes).toBeGreaterThan(0.08);
    expect(head).toBeLessThan(0.55 * eyes);
    expect(ben.head().distanceTo(ben.eyes())).toBeLessThan(0.012);
    expect(moved).toBeLessThan(0.013);
    expect(loose).toBeLessThan(0.07);
    // a look turns the face (a shake did not), and a shot begun then is from the front of it
    ann.gesture(null);
    expect(Math.abs(wrap(ann.facing - ann.yaw))).toBeLessThan(0.02);
    ann.watch(new Vector3(3, 1.5, 0.2));
    run(cast, 1.5, undefined, true);
    expect(wrap(ann.facing - ann.yaw)).toBeGreaterThan(1.2);
    const nose = ann.flexoid.getBone('Head').getWorldDirection(new Vector3()), front = closeUp(ann);
    expect(front.from.clone().sub(ann.head()).normalize().dot(nose)).toBeGreaterThan(0.75);
    // the one that was on her before has come round after her, and only as far as leaves her face in it
    closeUp(ann, {}, close);
    expect(Math.abs(wrap(ann.facing - close.yaw!))).toBeCloseTo(50 * DEG, 5);
    expect(close.from.distanceTo(was[0][0])).toBeGreaterThan(0.3);
    // she walks off: the shot goes with her, no further behind than it leaves a head room
    ann.watch(null);
    ann.goTo(-3, -2, { straight: true });
    let behind = 0;
    const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
    run(cast, 12, () => (behind = Math.max(behind, flat(closeUp(ann, {}, close).at, ann.head()))));
    expect(flat(ann.at, new Vector3(-3, 0, -2))).toBeLessThan(0.1);
    expect(behind).toBeGreaterThan(0.03);
    expect(behind).toBeLessThan(0.07);
    // a new shot begins with nothing kept
    close.yaw = close.held = close.side = undefined;
    expect(closeUp(ann, {}, close).from.distanceTo(closeUp(ann).from)).toBeLessThan(1e-9);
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

  const aBurger = () => handled(new Object3D(), { grasps: [{ thumb: [-0.03, -0.034, -0.025], fingers: [-0.052, 0.036, -0.025], palm: [-1, 0, 0], round: true, flat: true }], mouth: [0, 0.004, -0.065], tip: 8, base: [0, -0.039, 0], level: true });

  it('fingers laid on a thing lie along its top with the thumb under it and the palm behind its edge, and over it with the thumb beside it while it lies; a handle is taken from the side the arm is on', () => {
    const burger = aBurger(), grasp = graspsFor(burger, 'R')[0] as SpotGrasp, T = new Vector3(...grasp.thumb), F = new Vector3(...grasp.fingers);
    // (a usual hand, and a big one)
    for (const f of [new Flexoid(PRESETS.Scrapper), new Flexoid({ body: { height: 1.98, arms: 1.4 } })]) {
      const K = f.rig.K, grip = gripOn(f.rig, 'R', burger, grasp), over = gripOn(f.rig, 'R', burger, grasp, 0, 0, 0);
      const on = (g: typeof grip, p: Vector3) => p.clone().applyQuaternion(g.quaternion).add(g.position), turned = (g: typeof grip, v: Vector3) => v.clone().applyQuaternion(g.quaternion);
      const has = handLaid(f.rig, 'R', F.y - T.y), lies = handLaid(f.rig, 'R', F.y - T.y, 0);
      expect(grip.fingers).toBe(has.q);
      expect([grip.lift, over.lift]).toEqual([1, 0]);
      for (const [g, pads] of [[grip, has], [over, lies]] as const) {
        // the fingers on their spot, along the top away from the palm's side, level: in the hand and over it alike
        expect(on(g, pads.fingers).distanceTo(F)).toBeLessThan(0.008);
        expect(turned(g, pads.lies!).x).toBeGreaterThan(0.995);
        expect(Math.abs(turned(g, pads.lies!).y)).toBeLessThan(0.02);
      }
      // in the hand the thumb is under it, its pad turned up to the fingers, and the wrist beside it below its top
      expect(Math.abs(on(grip, has.thumb).y - T.y)).toBeLessThan(0.012);
      expect(Math.hypot(on(grip, has.thumb).x, on(grip, has.thumb).z)).toBeLessThan(0.058);
      expect(turned(grip, has.thumbFaces).y).toBeGreaterThan(0.5);
      expect(grip.position.y).toBeLessThan(F.y);
      expect(grip.position.x).toBeLessThan(-0.065 - 0.05 * K);
      // over it the palm is raised, the thumb down beside it and short of what it lies on
      expect(over.position.y).toBeGreaterThan(F.y + 0.03 * K);
      expect(on(over, lies.thumb).x).toBeLessThan(-0.065);
      expect(on(over, lies.thumb).y).toBeGreaterThan(-0.039);
      // and the hand comes round the edge between the two without a jump
      let was = over, most = 0;
      for (let u = 0.05; u <= 1.001; u += 0.05) {
        const g = gripOn(f.rig, 'R', burger, grasp, 0, 0, u);
        most = Math.max(most, g.quaternion.angleTo(was.quaternion) / DEG);
        was = g;
      }
      expect(most).toBeLessThan(6);
      // a thin thing has the thumb up under the same fingers, and a thicker one than the hand opens for is as thick as that
      const gap = (w: number) => laidGap(handLaid(f.rig, 'R', w * K));
      expect(Math.abs(gap(0.015) - 0.015 * K)).toBeLessThan(0.004 * K);
      expect(gap(0.2)).toBeGreaterThan(0.075 * K);
      expect(handOpen(f.rig, 'R', 0.05 * K, true)).toBe(handLaid(f.rig, 'R', 0.05 * K));
      // the left hand is the right one's mirror image
      const left = gripOn(f.rig, 'L', burger, grasp);
      expect(left.position.distanceTo(grip.position.clone().multiply(new Vector3(-1, 1, 1)))).toBeLessThan(1e-4);
      f.dispose();
    }
    const f = new Flexoid(PRESETS.Scrapper);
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

  it('a burger is taken off a table with the hand over it, held with the thumb under it and the fingers on top, bitten level and put down as it was taken', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid, scene = new Object3D(), burger = aBurger(), lifts: number[] = [];
    scene.add(ann.root, burger);
    burger.position.set(-0.2, 0.84, 0.42);
    ann.place(0, 0, 0);
    run(cast, 0.3, undefined, true);
    cast.on((e) => e.kind === 'took' && lifts.push(f.gripOf('R')!.lift));
    let low = 1, last = -1;
    const each = () => (scene.updateWorldMatrix(true, true), (low = Math.min(low, upOf(burger))), f.gripOf('R') && (last = f.gripOf('R')!.lift));
    ann.take('R', burger);
    run(cast, 2, each, true);
    // taken with the hand laid over it: nothing gets under what lies on a table. Up, the thumb has come under it
    expect(f.holding('R')).toBe(burger);
    expect(lifts).toEqual([0]);
    expect(last).toBe(1);
    expect(low, 'level on the way up').toBeGreaterThan(0.97);
    const pads = handLaid(f.rig, 'R', 0.07), hand = f.getBone('RightHand'), onIt = (p: Vector3) => burger.worldToLocal(hand.localToWorld(p.clone()));
    expect(onIt(pads.thumb).y).toBeLessThan(-0.025);
    expect(onIt(pads.fingers).y).toBeGreaterThan(0.025);
    // bitten: the edge on the side of the index finger at the lips, the burger level and not on its edge
    const edge = pointFor(burger, f.gripOf('R'), 'R', [0, 0.004, -0.065]);
    let near = 1, up = 0;
    ann.gesture('Eat', { part: 'R', loop: false });
    run(cast, 2.2, () => {
      each();
      const far = burger.localToWorld(edge.clone()).distanceTo(f.getBone('Head').localToWorld(f.mouthAt.clone()));
      if (far < near) (near = far), (up = upOf(burger));
    }, true);
    expect(near, 'its edge is at the lips').toBeLessThan(0.03);
    expect(up, 'bitten level').toBeGreaterThan(0.95);
    expect(low).toBeGreaterThan(0.95);
    run(cast, 2, each, true);
    // put down on its base where it was told, the thumb out from under it by the time it lies
    const where = new Vector3(ann.at.x - 0.2, 0.8, ann.at.z + 0.42);
    ann.put('R', where);
    run(cast, 3, each, true);
    expect(last).toBe(0);
    expect(f.holding('R')).toBeNull();
    expect(burger.localToWorld(new Vector3(0, -0.039, 0)).distanceTo(where)).toBeLessThan(1e-4);
    expect(upOf(burger)).toBeGreaterThan(0.9999);
    f.dispose();
  });

  it('a hand laid on a handle closes on it, a held thing goes into the hand over a moment, and a chair is drawn in under a table', () => {
    const world: (Solid | Mounted)[] = [], cast = new Cast({ terrain: solidWorld(world) }), ann = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid, scene = new Object3D();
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
    // a chair that stands pulled out is drawn in by whoever sits on it, through the cast's writer, and its solid
    // with it; and it is pushed back before that one gets up
    const c = f.contacts('Sit')!, chair = handled(new Object3D(), { seats: [{ at: [0, c.seat[1], c.seat[2]], tuck: 0.2 }] });
    scene.add(chair);
    chair.position.set(2, 0, 0);
    world.push({ on: chair, at: [0, 0, 0.1], size: [0.46, c.seat[1], 0.4] });
    const parts = new Set<Object3D>();
    cast.write = (thing, m, why) => (why === 'part' && parts.add(thing), writeInto(thing, m, why));
    ann.sit(chair);
    run(cast, 20);
    expect(ann.busy).toBe(false);
    expect(ann.at.z).toBeCloseTo(0.2, 3);
    expect(chair.position.z).toBeCloseTo(0.2, 3);
    expect(cast.solids[0].at.z).toBeCloseTo(0.3, 3);
    expect([...parts]).toEqual([chair]);
    let up = 0;
    ann.rise({ then: () => up++ });
    run(cast, 20);
    run(cast, 1, undefined, true);
    expect(up).toBe(1);
    expect(chair.position.z).toBeCloseTo(0, 3);
    expect(cast.solids[0].at.z).toBeCloseTo(0.1, 3);
    // (and a sitter taken off it at a stroke leaves it as it is, for the scene to put back)
    ann.sit(chair);
    run(cast, 20);
    ann.place(0, 0, 0);
    expect(chair.position.z).toBeCloseTo(0.2, 3);
    f.dispose();
  });

  it('a case is taken by its handle from outside it, hangs in the hand as the scene says while it is carried, and is laid down as told, the wrist bent no further than it bends easily', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid, scene = new Object3D();
    // the handle along its own Y, the case (and its weight) on the handle's +Z side; taken from above the handle or from either side
    const bag = handled(new Object3D(), { grasps: [{ handle: [0, 0, 0], thick: 0.022, either: true, round: true, arc: 100 }], weight: [0, 0, 0.2] });
    scene.add(ann.root, bag);
    const stood = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, 0, -1), new Vector3(1, 0, 0), new Vector3(0, -1, 0)));
    bag.position.set(-0.22, 1.3, 0.5);
    bag.quaternion.copy(stood);
    scene.updateWorldMatrix(true, true);
    for (const from of [new Vector3(-0.2, 1.4, 0), new Vector3(-0.6, 1.2, 0.5), new Vector3(0.4, 1.9, 0.5), new Vector3(-0.2, 0.9, 0.9)])
      expect(Math.abs(bestGrip(f.rig, 'R', bag, from, new Vector3(1, 0, 0)).spin), 'not from inside the case').toBeLessThanOrEqual(100 * DEG + 1e-6);
    const down = () => new Vector3(0, 0, 1).applyQuaternion(bag.getWorldQuaternion(new Quaternion())).y;
    const bent = () => (2 * Math.acos(Math.min(1, Math.abs(f.getBone('RightHand').quaternion.w)))) / DEG;
    ann.place(0, 0, 0);
    run(cast, 0.3, undefined, true);
    let most = 0, least = -1, held = false;
    const each = () => {
      scene.updateWorldMatrix(true, true);
      most = Math.max(most, bent());
      if (held) least = Math.max(least, down());
    };
    // (its weight hangs under the hand, however the hand would have it)
    ann.take('R', bag, { keep: hanging, then: () => (held = true) });
    run(cast, 2.5, each, true);
    expect(f.holding('R')).toBe(bag);
    // carried: standing with the arm come back, and walking, the arm swinging
    run(cast, 1, each, true);
    ann.goTo(0.5, 2.5);
    run(cast, 8, each);
    expect(least, 'it hangs all the while it is in the hand').toBeLessThan(-0.97);
    expect(Math.abs(f.gripOf('R')!.spin), 'the handle has turned in the fist no further than it may').toBeLessThanOrEqual(100 * DEG + 1e-6);
    expect(most, 'taken and carried').toBeLessThan(62);
    // laid flat on something at the height of a table: it lies as told, and the hand has gone round the handle to lay it
    const flat = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(0, -1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1)));
    const spot = ann.flexoid.getBone('RightUpperArm').getWorldPosition(new Vector3()).add(new Vector3(0, -0.45, 0.4).applyQuaternion(ann.root.quaternion));
    held = false;
    most = 0;
    ann.put('R', spot, { onto: scene, turn: flat });
    run(cast, 2.5, each, true);
    scene.updateWorldMatrix(true, true);
    expect(f.holding('R')).toBeNull();
    expect(ann.has('R')).toBeNull();
    expect(bag.getWorldQuaternion(new Quaternion()).angleTo(flat)).toBeLessThan(0.02);
    expect(most, 'laid down').toBeLessThan(62);
    f.dispose();
  });
  it('a thing of a kind is handled as its kind is, by its size: a game says the kind and a hand has it right', () => {
    // each as a game's own mesh would be: plain, with the room it takes up, and nothing said of grasps
    const SIZES: Record<HandledKind, KindBox> = {
      key: { size: [0.022, 0.003, 0.07] }, sheet: { size: [0.21, 0.001, 0.297] }, book: { size: [0.15, 0.03, 0.22] }, bar: { size: [0.022, 0.022, 0.6] },
      cup: { at: [0, 0.0475, 0], size: [0.076, 0.095, 0.076] }, bucket: { at: [0, 0.19, 0], size: [0.26, 0.38, 0.26] }, sack: { at: [0, 0.25, 0], size: [0.34, 0.5, 0.3] }, box: { at: [0, 0.035, 0], size: [0.16, 0.07, 0.1] },
    };
    expect(Object.keys(SIZES).sort()).toEqual([...HANDLED_KINDS].sort());
    // what each says: every spot on its own skin, the level ones level, the hung ones with their weight under the hand
    for (const kind of HANDLED_KINDS) {
      const how = handlingFor(kind, SIZES[kind]), c = SIZES[kind].at ?? [0, 0, 0], s = SIZES[kind].size;
      const inside = (p: readonly number[]) => p.every((v, i) => Math.abs(v - c[i]) <= s[i] / 2 + 1e-9);
      expect(how.grasps!.length, kind).toBeGreaterThan(0);
      for (const g of how.grasps!) expect('handle' in g ? inside(g.handle) : inside(g.thumb) && inside(g.fingers), `${kind}: taken where it is`).toBe(true);
      expect([!!how.level, !!how.hangs], kind).toEqual([['sheet', 'book', 'cup', 'box'].includes(kind), ['bucket', 'sack'].includes(kind)]);
      expect(how.box).toEqual({ at: c, size: s });
    }
    expect(handlingFor('cup', SIZES.cup)).toMatchObject({ mouth: [0, 0.095, -0.038], base: [0, 0, 0], tip: 40 });
    // a box a hand opens round is taken across it; and a thing is measured where no size is given
    expect('flat' in handlingFor('box', { size: [0.12, 0.05, 0.07] }).grasps![0]).toBe(false);
    const made = new Object3D().add(new Mesh(new BoxGeometry(0.076, 0.095, 0.076).translate(0, 0.0475, 0)));
    expect(ownBox(made).size.map((v) => +v.toFixed(4))).toEqual([0.076, 0.095, 0.076]);
    expect(handlingOf(handledAs(made, 'cup', undefined, { tip: 25 }))).toMatchObject({ mouth: [0, 0.095, -0.038], tip: 25, level: true });
    // through a cast: each taken from before the body by the right hand, and had as its kind is
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid, scene = new Object3D().add(ann.root);
    ann.place(0, 0, 0);
    for (const kind of HANDLED_KINDS) {
      const thing = handledAs(new Object3D(), kind, SIZES[kind]), how = handlingOf(thing)!;
      scene.add(thing);
      thing.position.set(-0.18, 0.95, 0.42);
      scene.updateWorldMatrix(true, true);
      let took = false;
      ann.take('R', thing, { then: () => (took = true) });
      run(cast, 4);
      run(cast, 1.2, undefined, true);
      expect([took, f.holding('R') === thing], `${kind}: in the hand`).toEqual([true, true]);
      const up = new Vector3(...(how.up ?? [0, 1, 0])).applyQuaternion(thing.getWorldQuaternion(new Quaternion())).y;
      if (how.level) expect(up, `${kind}: carried level`).toBeGreaterThan(0.96);
      if (how.hangs) {
        const g = how.grasps![0] as HandleGrasp, by = thing.localToWorld(new Vector3(...g.handle)), weight = thing.localToWorld(new Vector3(...how.weight!));
        expect(Math.hypot(weight.x - by.x, weight.z - by.z), `${kind}: its weight under the hand`).toBeLessThan(0.02);
        expect(by.y - weight.y, `${kind}: hanging`).toBeGreaterThan(0.1);
      }
      // the hand is on it: the wrist within a hand's length of where the kind is taken
      const g = how.grasps![0], spot = thing.localToWorld(new Vector3(...('handle' in g ? g.handle : g.fingers)));
      expect(spot.distanceTo(bone(ann, 'RightHand')), `${kind}: the hand on it`).toBeLessThan(0.2);
      ann.reset();
      cast.update(DT);
      scene.remove(thing);
    }
    f.dispose();
  });
});

describe('things the scene has, and what the cast tells of them', () => {
  const aCup = () => handled(new Object3D(), { grasps: [{ thumb: [0, 0.028, -0.04], fingers: [0, 0.002, 0.038], palm: [-1, 0, 0], round: true }], mouth: [0, 0.188, 0], tip: 14, base: [0, -0.065, 0], level: true });

  it('a thing stays in the scene through every change of hands, each is told of in its turn, and the scene may take it back at any time', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight));
    const scene = new Object3D(), cup = aCup(), told: string[] = [];
    scene.add(ann.root, ben.root, cup);
    cup.position.set(-0.2, 1.0, 0.45);
    ann.place(0, 0, 0);
    ben.place(0, 1.15, Math.PI);
    const who = (p: Performer | null | undefined) => (p === ann ? 'ann' : p === ben ? 'ben' : 'nobody');
    const say = (e: CastEvent) => (e.kind === 'let' ? `${who(e.who)} lets go: ${e.why}` : e.kind === 'took' ? `${who(e.who)} takes it from ${who(e.from)}` : `${who(e.who)}: ${e.kind}`);
    cast.on((e) => told.push(say(e)));
    ann.take('R', cup);
    run(cast, 2, undefined, true);
    ann.give('R', ben, { hand: 'R' });
    run(cast, 3, undefined, true);
    expect(ben.flexoid.holding('R')).toBe(cup);
    ben.put('R', ben.root.localToWorld(new Vector3(-0.2, 0.95, 0.42)));
    run(cast, 2.5, undefined, true);
    expect(told).toEqual(['ann takes it from nobody', 'ann lets go: given', 'ben takes it from ann', 'ben lets go: put']);
    expect(cup.parent).toBe(scene);
    // taken up again, and moved by the scene: out of the hand at the next frame, and left where the scene put it
    ben.take('R', cup);
    run(cast, 2, undefined, true);
    expect(ben.has('R')?.thing).toBe(cup);
    cup.position.set(3, 0, 3);
    cast.update(DT);
    expect(ben.flexoid.holding('R')).toBeNull();
    expect(ben.has('R')).toBeNull();
    expect(cup.position.distanceTo(new Vector3(3, 0, 3))).toBe(0);
    // and a reset lets go of what is held where it is, and says so
    ann.take('R', cup, { now: true });
    cast.update(DT);
    expect(ann.flexoid.holding('R')).toBe(cup);
    cast.reset();
    cast.update(DT);
    expect(told.slice(4)).toEqual(['ben takes it from nobody', 'ben lets go: taken', 'ann takes it from nobody', 'ann lets go: reset']);
    expect(ann.flexoid.holding('R')).toBeNull();
    expect(cup.parent).toBe(scene);
    ann.flexoid.dispose();
    ben.flexoid.dispose();
  });

  it('a hand that cannot get to a thing says so and comes back empty; a pistol goes back to its holster when its hand takes something else; a gesture says when it is done', () => {
    const f = new Flexoid(PRESETS.Scrapper);
    f.setPart('hip', 'holster');
    const cast = new Cast(), ann = cast.add(f), scene = new Object3D(), far = aCup(), near = aCup(), told: string[] = [];
    scene.add(ann.root, far, near);
    cast.on((e) => told.push(e.kind));
    ann.place(0, 0, 0);
    far.position.set(-0.2, 1.0, 2.5);
    near.position.set(-0.2, 1.0, 0.45);
    let why = '', got = 0;
    ann.take('R', far, { fail: (w) => (why = w), then: () => got++ });
    run(cast, 3, undefined, true);
    expect(why).toBe('short');
    expect(got).toBe(0);
    expect(f.holding('R')).toBeNull();
    expect(told).toEqual(['short']);
    expect(far.position.z).toBe(2.5);
    // the pistol drawn, and the hand that has it takes a cup
    const gun = f.thing('hipR')!;
    f.hold(gun, 'R');
    ann.take('R', near, { now: true });
    expect(f.holding('R')).toBe(near);
    expect(gun.parent).toBe(f.carry.hipR!.node);
    // drawn again and laid on the table by the scene: it stays there when the hand takes something else
    f.hold(gun, 'R');
    scene.attach(gun);
    ann.take('R', near, { now: true });
    expect(gun.parent).toBe(scene);
    // a gesture played again before it is done says nothing of the first time
    let first = 0, second = 0;
    ann.gesture('Nod', { then: () => first++ });
    run(cast, 0.3, undefined, true);
    ann.gesture('Nod', { then: () => second++ });
    run(cast, 4, undefined, true);
    expect([first, second]).toEqual([0, 1]);
    f.dispose();
  });

  it('a case is drawn out of a cupboard before it comes down, kept out of the boards, and laid flat on its back with its handle to the one who lays it', () => {
    // a cupboard open towards her at shoulder height: a floor, a top, a back and two sides
    const world: Solid[] = [
      { at: new Vector3(0, 0.97, 0.73), size: new Vector3(0.7, 0.03, 0.36) },
      { at: new Vector3(0, 1.6, 0.73), size: new Vector3(0.7, 0.03, 0.36) },
      { at: new Vector3(0, 0.97, 0.92), size: new Vector3(0.7, 0.66, 0.03) },
      { at: new Vector3(-0.36, 0.97, 0.73), size: new Vector3(0.03, 0.66, 0.36) },
      { at: new Vector3(0.36, 0.97, 0.73), size: new Vector3(0.03, 0.66, 0.36) },
    ];
    const terrain = solidWorld(world), cast = new Cast({ terrain }), ann = cast.add(new Flexoid(PRESETS.Scrapper)), f = ann.flexoid, scene = new Object3D();
    const bag = handled(new Object3D(), {
      grasps: [{ handle: [0, 0, 0], thick: 0.022, either: true, round: true, arc: 100 }],
      weight: [0, 0, 0.2],
      box: { at: [0, 0, 0.2], size: [0.1, 0.44, 0.3] },
      lies: { flat: { base: [-0.05, 0, 0.2], up: [1, 0, 0] } },
    });
    scene.add(ann.root, bag);
    // standing on its end in it, the handle up, its back to the back of the cupboard
    bag.position.set(-0.1, 1.37, 0.72);
    bag.rotation.set(Math.PI / 2, Math.PI / 2, 0, 'YXZ');
    // (she stands up to it: its handle is as far as an arm and a lean take a hand that is level with the shoulder)
    ann.place(0, 0.12, 0);
    run(cast, 0.3, undefined, true);
    const box = { at: new Vector3(), size: new Vector3(0.1, 0.44, 0.3), turn: new Quaternion() }, hit = { t: 0, depth: 0, normal: new Vector3(), by: null as unknown };
    const start = bag.getWorldPosition(new Vector3());
    let deepest = 0, held = false, out: number | null = null;
    const each = () => {
      bag.updateWorldMatrix(true, false);
      bag.matrixWorld.decompose(new Vector3(), box.turn, new Vector3());
      box.at.set(0, 0, 0.2).applyMatrix4(bag.matrixWorld);
      if (held && terrain.overlap!(box, [bag, ann.root], hit)) deepest = Math.max(deepest, hit.depth);
      // where it was when it first came down below where it stood
      const p = bag.getWorldPosition(new Vector3());
      if (out === null && p.y < start.y - 0.1) out = p.z;
    };
    ann.take('R', bag, { keep: hanging, way: new Vector3(0, 0, -1), then: () => (held = true) });
    run(cast, 4, each, true);
    expect(f.holding('R')).toBe(bag);
    // (the front of the cupboard at 0.55, the case 0.05 deep on the near side of its handle and on the far)
    expect(out, 'out of the cupboard before it came down').toBeLessThan(0.55 - 0.05);
    expect(deepest, 'kept out of the boards').toBeLessThan(0.01);
    // laid flat at her right, its lid up and its handle to her
    const spot = new Vector3(-0.45, 0.8, 0.45);
    ann.put('R', spot, { lie: 'flat', face: ann });
    run(cast, 3, undefined, true);
    scene.updateWorldMatrix(true, true);
    expect(f.holding('R')).toBeNull();
    const q = bag.getWorldQuaternion(new Quaternion());
    expect(new Vector3(1, 0, 0).applyQuaternion(q).y).toBeGreaterThan(0.999);
    const handle = new Vector3(0, 0, -1).applyQuaternion(q).setY(0).normalize(), to = ann.at.clone().sub(spot).setY(0).normalize();
    expect(handle.dot(to)).toBeGreaterThan(0.99);
    expect(bag.localToWorld(new Vector3(-0.05, 0, 0.2)).distanceTo(spot)).toBeLessThan(1e-4);
    f.dispose();
  });

  it('two sit on one couch, each on a seat of its own, and go with it when it is moved', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight)), scene = new Object3D();
    const couch = handled(new Object3D(), { seats: [{ at: [0, 0.45, 0] }, { at: [0.7, 0.45, 0] }] });
    scene.add(couch, ann.root, ben.root);
    couch.position.set(1, 0, 2);
    couch.rotation.y = Math.PI / 2;
    // (she is nearer its far end, and has that; he has the other)
    ann.place(0, 1.2).sit(couch, { now: true });
    ben.sit(couch, { now: true });
    const seated = (p: Performer) => (scene.updateMatrixWorld(true), p.flexoid.object.localToWorld(new Vector3(...p.flexoid.contacts('Sit')!.seat)));
    const seat = (i: number) => (scene.updateMatrixWorld(true), couch.localToWorld(new Vector3(i * 0.7, 0.45, 0)));
    cast.update(DT);
    expect(seated(ann).distanceTo(seat(1))).toBeLessThan(0.002);
    expect(seated(ben).distanceTo(seat(0))).toBeLessThan(0.002);
    expect(ann.yaw).toBeCloseTo(Math.PI / 2, 5);
    couch.position.x += 0.5;
    couch.rotation.y += 0.3;
    cast.update(DT);
    expect(seated(ann).distanceTo(seat(1))).toBeLessThan(0.002);
    expect(seated(ben).distanceTo(seat(0))).toBeLessThan(0.002);
    expect(ben.yaw).toBeCloseTo(Math.PI / 2 + 0.3, 5);
    ann.flexoid.dispose();
    ben.flexoid.dispose();
  });

  it('a hand told to take what the scene has just moved out of it goes for it, and one the game puts in another hand stays there', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight)), scene = new Object3D(), cup = aCup(), told: string[] = [];
    scene.add(ann.root, ben.root, cup);
    ann.place(0, 0, 0);
    ben.place(0, 1.1, Math.PI);
    cast.on((e) => void ((e.kind === 'took' || e.kind === 'let') && told.push(`${e.who === ann ? 'ann' : 'ben'} ${e.kind}${e.kind === 'let' ? ': ' + e.why : ''}`)));
    cup.position.set(-0.3, 0.9, 0.35);
    ann.take('R', cup, { now: true });
    run(cast, 0.5, undefined, true);
    cup.position.set(-0.25, 0.95, 0.4);
    let took = 0;
    ann.take('R', cup, { then: () => took++ });
    expect(took).toBe(0);
    run(cast, 3, undefined, true);
    expect([took, ann.flexoid.holding('R') === cup]).toEqual([1, true]);
    expect(told).toEqual(['ann took', 'ann let: taken', 'ann took']);
    // handed over, and the game puts it in his hand itself on the way: it is his, and given
    let given = 0;
    ann.give('R', ben, { then: () => given++ });
    run(cast, 0.2, undefined, true);
    ben.flexoid.hold(cup, 'L');
    run(cast, 2, undefined, true);
    expect([given, ben.flexoid.holding('L') === cup, ann.flexoid.holding('R')]).toEqual([1, true, null]);
    ann.flexoid.dispose();
    ben.flexoid.dispose();
  });

  it('what the scene knocks away as it is put down stays where the scene put it; what the game passes from hand to hand goes nowhere once let go, and what it took from a cart goes back there', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight)), scene = new Object3D(), cup = aCup(), told: string[] = [];
    scene.add(ann.root, ben.root, cup);
    ann.place(0, 0, 0);
    ben.place(1.2, 0, Math.PI);
    cast.on((e) => void (e.kind === 'let' && told.push(e.why)));
    cup.position.set(-0.25, 1.0, 0.35);
    ann.take('R', cup, { now: true });
    run(cast, 0.5, undefined, true);
    let put = 0;
    ann.put('R', new Vector3(-0.3, 0.9, 0.45), { ease: 0, then: () => put++ });
    cup.position.x += 0.4;
    const knocked = cup.position.clone();
    run(cast, 1, undefined, true);
    expect([put, told, cup.position.distanceTo(knocked)]).toEqual([0, ['taken'], 0]);
    // from her hand into his, and let go by both: in nothing, not back in her hand
    const a = ann.flexoid, b = ben.flexoid, apple = new Object3D();
    a.hold(apple, 'R');
    b.hold(apple, 'L');
    a.release('R');
    b.release('L');
    expect(apple.parent).toBeNull();
    // out of a cart turned a little: back in it when the hand takes something else, and put down turned in its frame
    const cart = new Object3D(), mug = aCup(), plate = new Object3D();
    scene.add(cart, plate);
    cart.add(mug);
    cart.position.set(-0.4, 0.8, 0.4);
    cart.rotation.y = 30 * DEG;
    plate.position.set(-0.3, 1.0, 0.4);
    a.hold(mug, 'R');
    ann.take('R', plate, { now: true });
    expect(mug.parent).toBe(cart);
    cast.free(plate);
    a.hold(mug, 'R');
    ann.put('R', new Vector3(-0.2, 0.95, 0.35), { turn: new Euler(), then: () => put++ });
    run(cast, 3, undefined, true);
    expect([put, mug.parent === cart]).toEqual([1, true]);
    expect(mug.quaternion.angleTo(new Quaternion())).toBeLessThan(DEG);
    // taken where it is in the cart: the scene put in something else keeps it in the hand, the cart taken out of the
    // scene takes it out of the hand with it
    told.length = 0;
    ann.take('R', mug, { now: true });
    run(cast, 0.2, undefined, true);
    new Object3D().add(scene);
    run(cast, 0.1, undefined, true);
    expect([a.holding('R') === mug, told]).toEqual([true, []]);
    scene.remove(cart);
    run(cast, 0.1, undefined, true);
    expect([a.holding('R') ?? null, told]).toEqual([null, ['taken']]);
    a.dispose();
    b.dispose();
  });

  it('what the game puts on a shelf stays where it put it; a pistol passed to the other hand still goes back to its holster; 10 cm is 10 cm in a scaled model', () => {
    const f = new Flexoid(PRESETS.Scrapper);
    f.setPart('hip', 'holster');
    const cast = new Cast(), ann = cast.add(f), scene = new Object3D(), shelf = new Object3D(), cup = aCup();
    scene.add(ann.root, shelf);
    shelf.position.set(1, 0.3, 1);
    ann.place(0, 0, 0);
    // one that was in nothing, the hand's own, put on a shelf by the game
    ann.take('R', cup, { now: true });
    run(cast, 0.3, undefined, true);
    shelf.attach(cup);
    const was = cup.getWorldPosition(new Vector3());
    run(cast, 0.3, undefined, true);
    expect(cup.getWorldPosition(new Vector3()).distanceTo(was)).toBeLessThan(1e-4);
    expect(f.holding('R')).toBeNull();
    // the pistol from one hand to the other, and that hand takes the cup
    const gun = f.thing('hipR')!;
    ann.take('R', gun, { now: true });
    ann.take('L', gun, { now: true });
    run(cast, 0.2, undefined, true);
    scene.add(cup);
    cup.position.set(0.2, 1.0, 0.45);
    ann.take('L', cup, { now: true });
    expect(gun.parent).toBe(f.carry.hipR!.node);
    // a cup in a model in centimetres, and in one ten times as big: moved 3 cm it is still held, 30 cm it is not
    for (const k of [0.01, 10]) {
      const node = new Object3D(), c = aCup();
      scene.add(node);
      node.scale.setScalar(k);
      node.add(c);
      c.position.set(0.3 / k, 0.9 / k, 0.35 / k);
      ann.take('L', c, { now: true });
      run(cast, 0.3, undefined, true);
      c.position.x += 0.03 / k;
      run(cast, 0.1, undefined, true);
      expect(f.holding('L')).toBe(c);
      c.position.x += 0.3 / k;
      run(cast, 0.1, undefined, true);
      expect(f.holding('L')).toBeNull();
    }
    f.dispose();
  });

  it('what is cut short is still told, and once; a keep is its own take’s; what the scene takes away stays away', () => {
    const world: (Solid | Mounted)[] = [], cast = new Cast({ terrain: solidWorld(world) });
    const ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight)), f = ann.flexoid;
    const scene = new Object3D(), cup = aCup(), far = aCup(), told: string[] = [];
    scene.add(ann.root, ben.root, cup, far);
    ann.place(0, 0, 0);
    ben.place(0, 1.15, Math.PI);
    cup.position.set(-0.2, 1.0, 0.45);
    far.position.set(-0.2, 1.0, 2.5);
    const who = (p: Performer | null | undefined) => (p === ann ? 'ann' : p === ben ? 'ben' : 'nobody');
    cast.on((e) => told.push(e.kind === 'let' ? `${who(e.who)} lets go: ${e.why}` : e.kind === 'took' ? `${who(e.who)} takes it from ${who(e.from)}` : `${who(e.who)}: ${e.kind}`));
    const until = (ok: () => boolean) => {
      for (let t = 0; t < 3 && !ok(); t += DT) cast.update(DT);
    };
    // put down, and the cast reset (or another takes it up) before it lies: the hold is still told of as over
    const down = ann.root.localToWorld(new Vector3(-0.2, 0.95, 0.42));
    ann.take('R', cup, { now: true });
    ann.put('R', down);
    until(() => !f.holding('R'));
    cast.reset();
    cast.update(DT);
    ann.take('R', cup, { now: true });
    ann.put('R', down);
    until(() => !f.holding('R'));
    ben.take('R', cup, { now: true });
    cast.update(DT);
    expect(told).toEqual(['ann takes it from nobody', 'ann lets go: reset', 'ann takes it from nobody', 'ann lets go: put', 'ben takes it from nobody']);
    // taken out of the scene from a hand: it stays out
    cup.removeFromParent();
    cast.update(DT);
    expect(ben.flexoid.holding('R')).toBeNull();
    expect(cup.parent).toBeNull();
    expect(told.slice(5)).toEqual(['ben lets go: taken']);
    // and one that was in nothing, which the hand has as its own
    const apple = aCup();
    ben.take('R', apple, { now: true });
    expect(apple.parent).toBe(ben.flexoid.grips.R);
    cast.update(DT);
    apple.removeFromParent();
    cast.update(DT);
    expect(ben.flexoid.holding('R')).toBeNull();
    expect(apple.parent).toBeNull();
    expect(told.slice(6)).toEqual(['ben takes it from nobody', 'ben lets go: taken']);
    // a box on what one carries is not in one's own way
    scene.add(cup);
    world.push({ on: cup, at: [0, -0.065, 0], size: [0.08, 0.2, 0.08] });
    ann.take('R', cup, { now: true });
    const stood = ann.at.clone();
    run(cast, 1, undefined, true);
    expect(ann.at.distanceTo(stood)).toBeLessThan(0.01);
    world.length = 0;
    // a keep given with a take that came to nothing is gone with it
    cast.free(cup);
    let why = '';
    ann.take('R', far, { keep: hanging, fail: (w) => (why = w) });
    run(cast, 3, undefined, true);
    expect(why).toBe('short');
    ann.take('R', cup, { now: true });
    expect(ann.has('R')!.keep).toBeNull();
    // a gesture stopped just before its end says nothing, though it fades out past that
    let nodded = 0;
    ann.gesture('Nod', { then: () => nodded++ });
    run(cast, 1, undefined, true);
    ann.gesture(null);
    run(cast, 1, undefined, true);
    expect(nodded).toBe(0);
    // a hand that is not there takes nothing, and nothing is told
    f.setMissing({ hand: 'L' });
    const n = told.length;
    let none = '';
    ann.take('L', cup, { now: true, fail: (w) => (none = w) });
    cast.update(DT);
    expect(none).toBe('short');
    expect(f.holding('L')).toBeNull();
    expect(f.holding('R')).toBe(cup);
    expect(told.slice(n)).toEqual([]);
    // handed to one who has a hand on one side only: it goes to the hand there is
    cast.free(cup);
    ben.take('R', cup, { now: true });
    let given = 0;
    ben.give('R', ann, { then: () => given++ });
    run(cast, 3, undefined, true);
    expect(given).toBe(1);
    expect(f.holding('R')).toBe(cup);
    // and a give to one who leaves the cast is given up on: the hand comes back with it
    let failed = 0;
    ann.give('R', ben, { fail: () => failed++ });
    run(cast, 0.2, undefined, true);
    cast.remove(ben);
    run(cast, 1, undefined, true);
    expect(failed).toBe(1);
    expect(f.holding('R')).toBe(cup);
    expect(ann.busy).toBe(false);
    f.dispose();
    ben.flexoid.dispose();
  });

  it('a give the other falls short of in the very frame the giver sends its hand elsewhere says nothing; two who stand too far apart to meet do not set out', () => {
    // a child the giver can hold a thing out to and that cannot get to it: in which frame its reach falls short, and
    // then that frame with the giver's hand sent on
    const once = (k: number, apart = 1.4, small = true) => {
      const kid = { ...PRESETS.Detective, body: { ...PRESETS.Detective.body, ...(small ? { height: 1.2 } : {}) } };
      const cast = new Cast(), a = cast.add(new Flexoid(PRESETS.Knight)), b = cast.add(new Flexoid(kid)), scene = new Object3D(), cup = new Object3D();
      scene.add(a.root, b.root, cup);
      a.place(0, 0, 0);
      b.place(0, apart, Math.PI);
      cup.position.set(0.25, 1.0, 0.35);
      a.take('L', cup, { now: true });
      let i = 1, failed = 0;
      a.give('L', b, { fail: () => (failed = i) });
      for (; i < 200 && !failed; i++) {
        if (i === k) a.reach('L', new Vector3(0.3, 1.1, 0.4));
        cast.update(DT);
      }
      a.flexoid.dispose();
      b.flexoid.dispose();
      return failed;
    };
    const n = once(0);
    expect(n).toBeGreaterThan(1);
    expect(once(n)).toBe(0);
    // (where the two hands would meet is further than the giver's own arm goes: said in the frame it is asked)
    expect(once(0, 2.6, false)).toBe(1);
  });

  it('a give either side goes on from is over, an errand that is overtaken says nothing even in the frame it was due, and a clip baked again still says when it is done', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight)), f = ann.flexoid;
    const scene = new Object3D(), cup = aCup(), far = aCup(), told: string[] = [];
    scene.add(ann.root, ben.root, cup, far);
    ann.place(0, 0, 0);
    ben.place(0, 1.15, Math.PI);
    far.position.set(-0.2, 1.0, 3);
    const who = (p: Performer | null | undefined) => (p === ann ? 'ann' : p === ben ? 'ben' : 'nobody');
    cast.on((e) => told.push(e.kind === 'let' ? `${who(e.who)} lets go: ${e.why}` : e.kind === 'took' ? `${who(e.who)} takes it from ${who(e.from)}` : `${who(e.who)}: ${e.kind}`));
    const arm = (p: Performer) => (p as unknown as { arms: Record<'R', { on: unknown; weight: number }> }).arms.R;
    const n = { given: 0, failed: 0 };
    const give = (from: Performer, to: Performer) => from.give('R', to, { hand: 'R', then: () => n.given++, fail: () => n.failed++ });
    ann.take('R', cup, { now: true });
    // his hand sent elsewhere on the way: it is given up on, and hers comes back with it
    give(ann, ben);
    run(cast, 0.15, undefined, true);
    ben.reach('R', null);
    run(cast, 2, undefined, true);
    expect(n).toEqual({ given: 0, failed: 1 });
    expect([f.holding('R'), arm(ann).weight]).toEqual([cup, 0]);
    // hers: nothing is said, and his comes back without it
    give(ann, ben);
    run(cast, 0.15, undefined, true);
    ann.reach('R', null);
    run(cast, 2, undefined, true);
    expect(n).toEqual({ given: 0, failed: 1 });
    expect([f.holding('R'), arm(ben).weight]).toEqual([cup, 0]);
    // his sent on the moment he has it: it is given all the same, and her hand comes back
    let off = cast.on((e) => void (e.kind === 'took' && e.who === ben && ben.reach('R', null)));
    give(ann, ben);
    run(cast, 3, undefined, true);
    off();
    expect(n).toEqual({ given: 1, failed: 1 });
    expect([ben.flexoid.holding('R'), arm(ann).weight]).toEqual([cup, 0]);
    // and the giver's sent on the moment it has let go: that errand is its own, and comes to its end
    let short = 0;
    off = cast.on((e) => void (e.kind === 'let' && e.who === ben && e.why === 'given' && ben.take('R', far, { fail: () => short++ })));
    give(ben, ann);
    run(cast, 4, undefined, true);
    off();
    expect([n.given, short, f.holding('R')]).toEqual([2, 1, cup]);
    // given again while the first give is on its way: the second is the give, and the first says nothing
    give(ann, ben);
    run(cast, 0.15, undefined, true);
    give(ann, ben);
    run(cast, 3, undefined, true);
    expect([n.given, n.failed, ben.flexoid.holding('R')]).toEqual([3, 1, cup]);
    // and to a hand that has something: by the grasp all the same, nothing jumping into it
    const full = aCup();
    scene.add(full);
    ann.take('R', full, { now: true });
    give(ben, ann);
    let leapt = -1, at = cup.getWorldPosition(new Vector3());
    run(cast, 3, () => {
      const p = cup.getWorldPosition(new Vector3());
      if (leapt < 0 && f.holding('R') === cup) leapt = p.distanceTo(at);
      at = p;
    }, true);
    expect(n.given).toBe(4);
    expect(leapt).toBeGreaterThanOrEqual(0);
    expect(leapt).toBeLessThan(0.005);
    cast.free(full);
    // two hands that are done in the same frame, the first sending the other elsewhere: the other's take says nothing
    cast.free(cup);
    cup.position.set(0.2, 1.0, 0.45);
    const b = aCup();
    scene.add(b);
    b.position.set(-0.2, 1.0, 0.45);
    ben.place(3, 0);
    let x = 0, y = 0;
    ann.take('L', cup, { then: () => ann.reach('R', new Vector3(-0.3, 1.2, 0.4), { then: () => x++ }) });
    ann.take('R', b, { then: () => y++ });
    run(cast, 3, undefined, true);
    expect([x, y]).toEqual([1, 0]);
    // a hand that has something takes something else by its grasp all the same: nothing jumps into it
    const c = aCup();
    scene.add(c);
    c.position.set(-0.25, 0.95, 0.5);
    let jump = -1, was = c.position.clone();
    ann.take('R', c);
    run(cast, 3, () => {
      const p = c.getWorldPosition(new Vector3());
      if (jump < 0 && f.holding('R') === c) jump = p.distanceTo(was);
      was = p;
    }, true);
    expect(jump).toBeGreaterThanOrEqual(0);
    expect(jump).toBeLessThan(0.005);
    // a gesture and a clip baked again for new proportions as they play: each says when it is done
    ann.reach('R', null, { ease: 0 });
    let pointed = 0, bowed = 0;
    ann.gesture('Point', { then: () => pointed++ });
    ann.play('Bow', { then: () => bowed++ });
    run(cast, 0.3, undefined, true);
    f.setBody({ height: 1.9 });
    run(cast, 6);
    expect([pointed, bowed, ann.busy]).toEqual([1, 1, false]);
    // and the other hand and back again as a clip plays, and that clip played again
    let struck = 0;
    ann.play('Attack', { then: () => struck++ });
    run(cast, 0.2, undefined, true);
    f.setLeftHanded(true);
    f.setLeftHanded(false);
    run(cast, 4);
    ann.play('Attack', { then: () => struck++ });
    run(cast, 4);
    expect([struck, ann.busy]).toEqual([2, false]);
    // one who leaves the cast as a give comes to nothing in its fail: only that one leaves, and its eyes and hands are its own again
    ann.watch(ben);
    ann.give('L', ben, { fail: () => cast.remove(ann) });
    cast.update(DT);
    cast.remove(ann);
    expect(cast.all).toEqual([ben]);
    expect([f.firmly.L, f.firmly.R]).toEqual([false, false]);
    f.dispose();
    ben.flexoid.dispose();
  });

  it('a seat is had from when one is sent to it, one who sits gets up to go elsewhere, and a reset stands everyone up', () => {
    const couch = handled(new Object3D(), { seats: [{ at: [0, 0.45, 0] }, { at: [0.7, 0.45, 0] }] });
    const cast = new Cast({ terrain: solidWorld([{ on: couch, at: [0.35, 0, -0.1], size: [1.5, 0.45, 0.7] }]) });
    const ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight)), scene = new Object3D();
    scene.add(couch, ann.root, ben.root);
    couch.position.set(0, 0, 2);
    const seated = (p: Performer) => (scene.updateMatrixWorld(true), p.flexoid.object.localToWorld(new Vector3(...p.flexoid.contacts('Sit')!.seat)));
    const seat = (i: number) => (scene.updateMatrixWorld(true), couch.localToWorld(new Vector3(i * 0.7, 0.45, 0)));
    // both nearer its right-hand seat, and sent in the same frame: the first has it, the other the one left
    ann.place(0.9, 3.4, Math.PI);
    ben.place(0.5, 3.6, Math.PI);
    ann.sit(couch);
    ben.sit(couch);
    run(cast, 15);
    expect(seated(ann).distanceTo(seat(1))).toBeLessThan(0.002);
    expect(seated(ben).distanceTo(seat(0))).toBeLessThan(0.002);
    // sent to the seat that is his: she says it is taken, and stays as she is
    let why = '';
    ann.sit(couch, { seat: 0, fail: (w) => (why = w) });
    run(cast, 0.5, undefined, true);
    expect(why).toBe('taken');
    expect([ann.fixed, ann.flexoid.playing]).toEqual([true, 'Sit']);
    // told how to stand as she gets up, and then sent somewhere: she gets up, and goes
    let walked = 0;
    ann.rise();
    run(cast, 0.3, undefined, true);
    ann.stand('Idle');
    ann.goTo(1.4, 3.6, { then: () => walked++ });
    run(cast, 12);
    expect(walked).toBe(1);
    expect([ann.seat, ann.fixed]).toEqual([null, false]);
    // sent somewhere while he sits: he gets up and goes
    let gone = 0;
    ben.goTo(-1, 4, { then: () => gone++ });
    run(cast, 12);
    expect(gone).toBe(1);
    expect([ben.seat, ben.fixed]).toEqual([null, false]);
    expect(Math.hypot(ben.at.x + 1, ben.at.z - 4)).toBeLessThan(0.1);
    // and a reset has one who sits standing before her seat, where nothing pushes her
    ann.sit(couch, { now: true });
    expect(ann.flexoid.playing).toBe('Sit');
    cast.reset();
    expect([ann.seat, ann.fixed, ann.flexoid.playing]).toEqual([null, false, 'Idle']);
    const stood = ann.at.clone();
    run(cast, 0.5, undefined, true);
    expect(ann.at.distanceTo(stood)).toBeLessThan(0.01);
    expect(ann.at.z - seat(1).z).toBeGreaterThan(0.25);
    ann.flexoid.dispose();
    ben.flexoid.dispose();
  });

  it('a bench at a table is drawn in once whoever sits on it, one stopped as it sits down stands where it stood, and one just up gets round the table', () => {
    const table: Solid & { size: Vector3 } = { at: new Vector3(0, 0, 2.6), size: new Vector3(1.6, 0.75, 0.8) };
    const bench = handled(new Object3D(), { seats: [{ at: [-0.35, 0.45, 0], tuck: 0.2 }, { at: [0.35, 0.45, 0], tuck: 0.2 }] });
    const cast = new Cast({ terrain: solidWorld([table, { on: bench, at: [0, 0, -0.05], size: [1.2, 0.45, 0.35] }]) });
    const ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight)), scene = new Object3D();
    scene.add(bench, ann.root, ben.root);
    // pulled out from the table: the front of it half a metre from the edge
    bench.position.set(0, 0, 1.68);
    ann.place(-0.5, 0.6, 0);
    ben.place(0.5, 0.6, 0);
    let sat = 0, drew: Performer | null = null;
    cast.on((e) => void (e.kind === 'moved' && (drew ??= e.who)));
    ann.sit(bench, { then: () => sat++ });
    ben.sit(bench, { then: () => sat++ });
    run(cast, 15);
    expect(sat).toBe(2);
    expect(bench.position.z).toBeCloseTo(1.88, 3);
    // a reset now would stand each before its seat as it stood to sit, out of the table
    for (const p of [ann, ben]) expect(inside(table, p.standing())).toBeLessThan(-0.05);
    // the one who did not draw it in gets up first: it pushes it back, the other on it, and stands out of the table
    const first = drew === ann ? ben : ann, second = first === ann ? ben : ann;
    first.rise();
    run(cast, 6);
    expect(bench.position.z).toBeCloseTo(1.68, 3);
    expect(inside(table, first.at)).toBeLessThan(-0.05);
    expect(second.fixed).toBe(true);
    second.rise();
    run(cast, 6);
    expect(bench.position.z).toBeCloseTo(1.68, 3);
    // just up from it, right up against the table: round it to the far side, and nowhere into it
    let there = 0, deepest = -1;
    second.goTo(0, 3.4, { then: () => there++ });
    run(cast, 15, () => (deepest = Math.max(deepest, inside(table, second.at))));
    expect(there).toBe(1);
    expect(deepest).toBeLessThan(-0.05);
    // told how to stand in the last moment of getting up, that is how it stands even where it is then put somewhere
    ben.sit(bench, { now: true });
    ben.rise();
    for (let t = 0; t < 8 && ben.seat; t += DT) cast.update(DT);
    expect([ben.seat, ben.busy]).toEqual([null, true]);
    ben.stand('Wait');
    ben.place(2, 0);
    expect([ben.stance, ben.flexoid.playing]).toEqual(['Wait', 'Wait']);
    // stopped by a reset as it comes back onto the seat: it stands where it stood to sit, not in the table
    ann.sit(bench);
    let stood: Vector3 | null = null;
    run(cast, 15, () => void (ann.seat && !stood && ((stood = ann.at.clone()), cast.reset())), true);
    expect(stood).not.toBeNull();
    expect(inside(table, ann.at)).toBeLessThan(-0.1);
    // and with no clip to get up with, it is up at once, and goes where it is sent
    cast.remove(ann);
    const f = ann.flexoid, alone = new Cast(), cal = alone.add(f, { play: (name, o) => (name === 'StandUp' ? null : f.play(name, o)) });
    scene.add(cal.root);
    let up = 0, went = 0;
    cal.sit({ at: new Vector3(0, 0.45, -2), yaw: 0 }, { now: true, then: () => up++ });
    expect(up).toBe(1);
    cal.rise({ then: () => up++ });
    cal.goTo(1, -1, { then: () => went++ });
    run(alone, 8);
    expect([up, went, cal.seat]).toEqual([1, 1, null]);
    f.dispose();
    ben.flexoid.dispose();
  });

  it('a bench drawn in by one who then goes from the cast is pushed back by the next up, who walks off from behind it', () => {
    const table: Solid & { size: Vector3 } = { at: new Vector3(0, 0, 2.6), size: new Vector3(1.6, 0.75, 0.8) };
    const bench = handled(new Object3D(), { seats: [{ at: [-0.35, 0.45, 0], tuck: 0.2 }, { at: [0.35, 0.45, 0], tuck: 0.2 }] });
    const cast = new Cast({ terrain: solidWorld([table, { on: bench, at: [0, 0, -0.05], size: [1.2, 0.45, 0.35] }]) });
    const ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight)), scene = new Object3D();
    scene.add(bench, ann.root, ben.root);
    bench.position.set(0, 0, 1.68);
    ann.place(-0.5, 0.6, 0);
    ben.place(0.5, 0.6, 0);
    let sat = 0, drew: Performer | null = null;
    cast.on((e) => void (e.kind === 'moved' && (drew ??= e.who)));
    ann.sit(bench, { then: () => sat++ });
    ben.sit(bench, { then: () => sat++ });
    run(cast, 15);
    expect([sat, bench.position.z.toFixed(2)]).toEqual([2, '1.88']);
    const stays = drew === ann ? ben : ann;
    cast.remove(drew!);
    stays.rise();
    run(cast, 6);
    expect(bench.position.z).toBeCloseTo(1.68, 3);
    expect(inside(table, stays.at)).toBeLessThan(-0.05);
    let back = 0;
    stays.goTo(stays === ann ? -0.5 : 0.5, 0.6, { then: () => back++ });
    run(cast, 15);
    expect(back).toBe(1);
    ann.flexoid.dispose();
    ben.flexoid.dispose();
  });

  it('a bench is drawn in once the one still coming to it goes elsewhere, and one who gets up as another draws it in waits and pushes it back', () => {
    const table: Solid & { size: Vector3 } = { at: new Vector3(0, 0, 2.6), size: new Vector3(1.6, 0.75, 0.8) };
    const bench = handled(new Object3D(), { seats: [{ at: [-0.35, 0.45, 0], tuck: 0.2 }, { at: [0.35, 0.45, 0], tuck: 0.2 }] });
    const cast = new Cast({ terrain: solidWorld([table, { on: bench, at: [0, 0, -0.05], size: [1.2, 0.45, 0.35] }]) });
    const ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight)), scene = new Object3D();
    scene.add(bench, ann.root, ben.root);
    bench.position.set(0, 0, 1.68);
    ann.place(-0.5, 0.6, 0);
    ben.place(2.5, -3, 0);
    let sat = 0;
    ann.sit(bench, { then: () => sat++ });
    ben.sit(bench, { then: () => sat++ });
    for (let t = 0; t < 30 && !(sat && !ann.busy); t += DT) cast.update(DT);
    // the one it waited for goes elsewhere: then it is drawn in
    expect([sat, bench.position.z.toFixed(2)]).toEqual([1, '1.68']);
    ben.goTo(3, -3);
    run(cast, 15, undefined, true);
    expect(bench.position.z).toBeCloseTo(1.88, 3);
    ann.rise();
    run(cast, 8);
    expect(bench.position.z).toBeCloseTo(1.68, 3);
    // ben sits, ann sits last and draws it in, and ben gets up while she does
    ben.sit(bench, { now: true, seat: 1 });
    ann.sit(bench, { seat: 0 });
    for (let t = 0; t < 30 && bench.position.z < 1.72; t += DT) cast.update(DT);
    let hips = -1;
    ben.rise();
    run(cast, 10, () => (hips = Math.max(hips, inside(table, ben.flexoid.getBone('Hips').getWorldPosition(new Vector3())))));
    expect(bench.position.z).toBeCloseTo(1.68, 3);
    expect(hips).toBeLessThan(-0.05);
    expect(inside(table, ben.at)).toBeLessThan(-0.05);
    ann.flexoid.dispose();
    ben.flexoid.dispose();
  });

  it('a bench is not drawn in under one sitting down, nor into one standing before it; sat again at a stroke it is as far in; what it was at as it sat is overtaken by getting up', () => {
    const table: Solid & { size: Vector3 } = { at: new Vector3(0, 0, 2.6), size: new Vector3(1.6, 0.75, 0.8) };
    const bench = handled(new Object3D(), { seats: [{ at: [-0.35, 0.45, 0], tuck: 0.2 }, { at: [0.35, 0.45, 0], tuck: 0.2 }] });
    const cast = new Cast({ terrain: solidWorld([table, { on: bench, at: [0, 0, -0.05], size: [1.2, 0.45, 0.35] }]) });
    const ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight)), scene = new Object3D();
    scene.add(bench, ann.root, ben.root);
    bench.position.set(0, 0, 1.68);
    // the two sit together: it does not move while either is sitting down
    ann.place(-0.5, 0.6, 0);
    ben.place(0.5, 0.6, 0);
    let under = 0, z = bench.position.z;
    ann.sit(bench);
    ben.sit(bench);
    run(cast, 20, () => ((under += [ann, ben].some((p) => p.state === 'acting') ? Math.abs(bench.position.z - z) : 0), (z = bench.position.z)), true);
    expect(under).toBe(0);
    expect(bench.position.z).toBeCloseTo(1.88, 3);
    // sat again at a stroke on the same seat, and up: it is pushed back, and he stands out of the table
    ann.rise();
    run(cast, 8);
    ben.sit(bench, { now: true, seat: 1 });
    expect(bench.position.z).toBeCloseTo(1.68, 3);
    ben.rise();
    run(cast, 8);
    // one stands right before a seat: who sits on the other waits to draw it in until that one has gone
    ben.place(0.35, 2.03, Math.PI);
    const stood = ben.at.clone();
    ann.place(-0.5, 0.6, 0);
    ann.sit(bench, { seat: 0 });
    run(cast, 15, undefined, true);
    expect(bench.position.z).toBeCloseTo(1.68, 3);
    expect(ben.at.distanceTo(stood)).toBeLessThan(0.02);
    ben.goTo(2, 0);
    run(cast, 10, undefined, true);
    expect(bench.position.z).toBeCloseTo(1.88, 3);
    ann.sit(bench, { now: true, seat: 0 });
    ann.rise();
    run(cast, 8);
    expect(bench.position.z).toBeCloseTo(1.68, 3);
    expect(inside(table, ann.at)).toBeLessThan(-0.05);
    // a clip played as it sits is overtaken by getting up to go elsewhere
    ann.sit(bench, { now: true });
    let played = 0;
    ann.play('Startled', { then: () => played++ });
    run(cast, 0.6, undefined, true);
    ann.goTo(-2, 0);
    run(cast, 10);
    expect(played).toBe(0);
    ann.flexoid.dispose();
    ben.flexoid.dispose();
  });

  it('a chair in a row at a table is come to by the gap a body fits; one held up at a corner by a child in the way still gets to its seat', () => {
    // three chairs 0.38 m short of a table: in by the end of the row, and along between the chairs and the table
    const world: (Solid | Mounted)[] = [{ at: new Vector3(0, 0, 1.2), size: new Vector3(3, 0.75, 0.8) }], cast = new Cast({ terrain: solidWorld(world) }), scene = new Object3D();
    const chairs = [-0.7, 0, 0.7].map((x) => {
      const c = handled(new Object3D(), { seats: [{ at: [0, 0.45, -0.05], tuck: 0.2 }] });
      c.position.set(x, 0, 0.22);
      scene.add(c);
      world.push({ on: c, size: [0.46, 0.45, 0.4] });
      return c;
    });
    const ann = cast.add(new Flexoid(PRESETS.Knight)), kid = cast.add(new Flexoid({ ...PRESETS.Scrapper, body: { ...PRESETS.Scrapper.body, height: 1.2 } }));
    scene.add(ann.root, kid.root);
    kid.place(4, -2, 0);
    let sat = 0;
    ann.place(0, -1, 0).sit(chairs[1], { then: () => sat++ });
    run(cast, 20);
    expect(sat).toBe(1);
    // a bench at a table, and a child standing still at the far end of the gap between them: the one sent round the
    // table to the near seat comes past the table's corner to it
    const table = { at: new Vector3(0, 0, 2.6), size: new Vector3(1.6, 0.75, 0.8) }, bench = handled(new Object3D(), { seats: [-0.55, 0, 0.55].map((x) => ({ at: [x, 0.45, 0] as [number, number, number], tuck: 0.2 })) });
    const room = new Cast({ terrain: solidWorld([table, { on: bench, at: [0, 0, -0.05], size: [1.6, 0.45, 0.35] }]) });
    scene.add(bench);
    bench.position.set(0, 0, 1.68);
    cast.remove(ann);
    cast.remove(kid);
    const ben = room.add(ann.flexoid), cal = room.add(kid.flexoid);
    cal.place(-0.7, 1.95, 0);
    ben.place(0.3, 3.24, Math.PI).sit(bench, { seat: 2, then: () => sat++ });
    run(room, 20);
    expect(sat).toBe(2);
    ann.flexoid.dispose();
    kid.flexoid.dispose();
  });

  it('a bench is drawn in with one standing behind it or beside it; a seat that is part of nothing, sat on again at a stroke, is as far in', () => {
    const table: Solid & { size: Vector3 } = { at: new Vector3(0, 0, 2.6), size: new Vector3(1.6, 0.75, 0.8) };
    const bench = handled(new Object3D(), { seats: [{ at: [-0.35, 0.45, 0], tuck: 0.2 }, { at: [0.35, 0.45, 0], tuck: 0.2 }] });
    const cast = new Cast({ terrain: solidWorld([table, { on: bench, at: [0, 0, -0.05], size: [1.2, 0.45, 0.35] }]) });
    const ann = cast.add(new Flexoid(PRESETS.Scrapper)), ben = cast.add(new Flexoid(PRESETS.Knight)), scene = new Object3D();
    scene.add(bench, ann.root, ben.root);
    bench.position.set(0, 0, 1.68);
    for (const [x, z] of [[0, 1.2], [1.0, 1.68]]) {
      ben.place(x, z, Math.PI);
      ann.place(-0.5, 0.6, 0).sit(bench, { seat: 0 });
      run(cast, 15);
      expect(bench.position.z).toBeCloseTo(1.88, 3);
      ann.rise();
      run(cast, 8);
      expect(bench.position.z).toBeCloseTo(1.68, 3);
    }
    const seat: Seat = { at: new Vector3(0, 0.45, -2), yaw: 0, tuck: 0.2 };
    ben.place(3, 0);
    ann.place(0, -3, 0).sit(seat);
    run(cast, 15);
    const sat = ann.at.clone();
    expect(sat.z).toBeGreaterThan(-1.8);
    ann.sit(seat, { now: true });
    run(cast, 1, undefined, true);
    expect(ann.at.distanceTo(sat)).toBeLessThan(0.002);
    ann.flexoid.dispose();
    ben.flexoid.dispose();
  });

  it('stands the other way round where asked, and again after a walk, a clip played out and a seat', () => {
    const couch = handled(new Object3D(), { seats: [{ at: [0, 0.45, 0] }] });
    const cast = new Cast({ terrain: solidWorld([{ on: couch, at: [0, 0, -0.1], size: [0.8, 0.45, 0.7] }]) });
    const f = new Flexoid({}), plays: [string, boolean | undefined][] = [];
    const ann = cast.add(f, { play: (name, o) => (plays.push([name, o.mirror]), f.play(name, o)) }), ben = cast.add(new Flexoid({}), { stance: 'Listen', mirror: true });
    couch.position.set(0, 0, -2);
    ann.place(0, 0, 0);
    ben.place(2, 0, 0);
    // how far to its left the hips are of the middle between the feet: the leg the weight is on
    const lean = (p: Performer) => (p.root.updateMatrixWorld(true), p.root.worldToLocal(bone(p, 'Hips')).x - (p.root.worldToLocal(bone(p, 'LeftFoot')).x + p.root.worldToLocal(bone(p, 'RightFoot')).x) / 2);
    const way = () => plays.filter(([name]) => name === ann.stance).map(([, mirror]) => mirror);
    // two who listen, one of them the other way round: the weight of each on the other leg
    ann.stand('Listen', 0);
    run(cast, 1, undefined, true);
    expect(Math.abs(lean(ann)), 'Listen stands on one leg').toBeGreaterThan(0.01);
    expect(lean(ann) + lean(ben)).toBeCloseTo(0, 2);
    expect(way()).toEqual([undefined]);
    ann.stand('Listen', { mirror: true, fade: 0 });
    run(cast, 1, undefined, true);
    expect(lean(ann) * lean(ben)).toBeGreaterThan(0.01 * 0.01);
    expect(f.mixer.existingAction(f.getClip('Listen', true))?.isRunning()).toBe(true);
    // and so it stands again after a walk, a clip played out, a turn on the spot, and a seat it got up from
    plays.length = 0;
    ann.goTo(0, 1.5);
    run(cast, 10);
    ann.play('Nod');
    run(cast, 10);
    ann.turnTo(1.2);
    run(cast, 10);
    expect(ann.flexoid.playing).toBe('Listen');
    expect(way().length).toBeGreaterThan(1);
    expect(way().every((mirror) => mirror === true)).toBe(true);
    ann.sit(couch);
    run(cast, 15);
    expect([!!ann.seat, ann.stance]).toEqual([true, 'Sit']);
    plays.length = 0;
    ann.rise();
    run(cast, 15);
    expect([ann.seat, ann.stance, ann.flexoid.playing]).toEqual([null, 'Listen', 'Listen']);
    expect(way().at(-1)).toBe(true);
    // a clip that loops, played, is the stance: the other way round too; and as the character plays it where nothing is said
    plays.length = 0;
    ann.play('Wait', { mirror: true, fade: 0 });
    expect([ann.stance, plays.at(-1)]).toEqual(['Wait', ['Wait', true]]);
    ann.stand('Wait', { mirror: false });
    expect(plays.at(-1)).toEqual(['Wait', false]);
    ann.stand('Wait', 0.2);
    expect(plays.at(-1)).toEqual(['Wait', undefined]);
  });

  it('a seat turned on a thing that is mirrored faces the way it is turned there; a way to sit asked for as it sits down is how it sits once down', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), scene = new Object3D();
    const couch = handled(new Object3D(), { seats: [{ at: [0, 0.45, 0], turn: 90 }] }), chair = handled(new Object3D(), { seats: [{ at: [0, 0.45, -0.05], tuck: 0.2 }] });
    scene.add(couch, chair, ann.root);
    // turned to the couch's own +X, which is the scene's -X
    couch.scale.x = -1;
    ann.sit(couch, { now: true });
    expect(Math.sin(ann.yaw)).toBeCloseTo(-1, 3);
    // and asked to wave as it sits down on a chair with a tuck: it sits, is drawn in, and waves sitting
    chair.position.set(0, 0, -1.03);
    let sat = 0;
    ann.place(0, -2.2, 0).sit(chair, { then: () => sat++ });
    run(cast, 20, () => void (ann.flexoid.playing === 'SitDown' && ann.stance !== 'Wave' && ann.play('Wave')));
    expect([sat, +chair.position.z.toFixed(3), ann.flexoid.playing]).toEqual([1, -0.83, 'Wave']);
    // seated, a SitDown the game plays itself is a clip like any other: a way to sit asked for meanwhile comes at once
    ann.play('SitDown');
    run(cast, 0.2, undefined, true);
    ann.stand('Sit');
    expect(ann.flexoid.playing).toBe('Sit');
    // with no clip to sit down with, one asked for as it slides back onto the seat is played once, not again once down
    cast.remove(ann);
    const f = ann.flexoid, alone = new Cast();
    let waves = 0, asked = false;
    const cal = alone.add(f, { play: (name, o) => (name === 'SitDown' ? null : (name === 'Wave' && waves++, f.play(name, o))) });
    scene.add(cal.root);
    cal.place(0, -2.2, 0).sit(chair, { then: () => sat++ });
    run(alone, 20, () => void (cal.seat && !asked && ((asked = true), cal.stand('Wave'))));
    expect([sat, waves, f.playing]).toEqual([2, 1, 'Wave']);
    f.dispose();
  });

  it('a box on something mirrored is as big as ever, and one on what a body carries is not in its way', () => {
    const chair = new Object3D(), bag = new Object3D();
    chair.position.set(1, 0, 0);
    chair.scale.x = -1;
    const t = solidWorld([{ on: chair, size: [1, 1, 1] }, { on: bag, size: [0.2, 0.2, 0.2] }]);
    const [s] = t.solids!() as (Solid & { size: Vector3 })[];
    expect(s.size.toArray()).toEqual([1, 1, 1]);
    const box = { at: new Vector3(1.3, 0.5, 0), size: new Vector3(0.1, 0.1, 0.1), turn: new Quaternion() }, hit = { t: 0, depth: 0, normal: new Vector3(), by: null as unknown };
    expect(t.overlap!(box, [], hit)?.depth).toBeCloseTo(0.25, 5);
    expect(t.solids!()).toHaveLength(2);
    expect(t.solids!([bag])).toHaveLength(1);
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
    expect(walk.clips).toEqual(['Idle', 'Amble', 'Saunter', 'Walk']);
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
    expect(fast.clips).toEqual(expect.arrayContaining(['Jog', 'Run']));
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

  it('seen from afar it is posed every third frame, its feet and its face let be, and misses nothing', () => {
    const kept = packGame(Flexoid.gameData(PRESETS.Scrapper, { lod: 2, face: true }));
    const make = (every: number) => {
      const cast = new Cast(), p = cast.add(Flexoid.fromGameData(unpackGame(kept))), f = p.flexoid, o = { cast, p, marks: [] as [string, number][], poses: 0, waved: [] as number[], planted: 0 };
      const update = f.mixer.update.bind(f.mixer);
      f.mixer.update = (dt) => (o.poses++, update(dt));
      f.onMark = (m, clip) => o.marks.push([clip + m.kind + m.bone, frame]);
      p.every = every;
      p.place(0, 0, 0);
      return o;
    };
    let frame = 0;
    const near = make(1), far = make(3), both = [near, far];
    far.p.planting = false;
    const go = (seconds: number, where: (t: number) => [number, number], hz = 10) => {
      for (let i = 0; i < Math.round(seconds * 60); i++, frame++) {
        for (const o of both) {
          if (i % (60 / hz) === 0) o.p.lead(...where(i * DT));
          o.cast.update(DT);
          o.planted += o.p.feet.contacts.length;
        }
        // where it is and the way it faces are every frame's
        expect(far.p.at.distanceTo(near.p.at)).toBeLessThan(1e-9);
        expect(far.p.yaw).toBeCloseTo(near.p.yaw, 9);
        expect(far.p.state).toBe(near.p.state);
      }
    };
    // a new one is posed in its first frame, whatever its turn
    go(1 / 60, () => [0, 0]);
    expect(far.poses).toBe(1);
    go(3 - 1 / 60, (t) => [0, 1.3 * t]);
    expect(far.p.flexoid.playing).toBe('Walk');
    // a third of the poses, and the gait in step: the same footfalls, none left out and none twice, each within its three frames
    expect(near.poses).toBe(180);
    expect(far.poses).toBeLessThan(66);
    expect(near.marks.length).toBeGreaterThan(4);
    expect(far.marks.map((m) => m[0])).toEqual(near.marks.map((m) => m[0]));
    far.marks.forEach((m, i) => expect(Math.abs(m[1] - near.marks[i][1])).toBeLessThanOrEqual(3));
    const stride = (o: typeof near) => o.p.flexoid.mixer.existingAction(o.p.flexoid.getClip('Walk'))!.time;
    expect(Math.abs(stride(far) - stride(near))).toBeLessThan(0.02);
    // its feet are the clip's (the near one's are held)
    expect(far.planted).toBe(0);
    expect(near.planted).toBeGreaterThan(100);
    // it stands, plays a clip out and says when it is done, as late as its turn at most
    go(1.5, () => [0, 3.9]);
    expect(far.p.flexoid.playing).toBe('Idle');
    for (const o of both) o.p.play('Kick', { then: () => o.waved.push(frame) });
    go(2, () => [0, 3.9], 60);
    expect([near.waved.length, far.waved.length]).toEqual([1, 1]);
    expect(far.waved[0] - near.waved[0]).toBeGreaterThanOrEqual(0);
    expect(far.waved[0] - near.waved[0]).toBeLessThanOrEqual(3);
    expect(far.marks.map((m) => m[0])).toEqual(near.marks.map((m) => m[0]));
    expect(far.marks.slice(-2).map((m) => m[0])).toEqual(['KickstrikeRightFoot', 'KickstepRightFoot']);
    expect(far.p.flexoid.playing).toBe('Idle');
    // (a clip that loops is not played out: it is how it stands from then on, and nothing is said; once round is `loop: false`)
    expect(near.p.play('Wave', { then: () => near.waved.push(-1) })).toBeNull();
    expect(near.p.stance).toBe('Wave');
    near.p.stand('Idle');
    expect(near.p.play('Wave', { loop: false, then: () => near.waved.push(frame) })).not.toBeNull();
    far.p.play('Wave', { loop: false, then: () => far.waved.push(frame) });
    go(3.2, () => [0, 3.9], 60);
    expect([near.waved.length, far.waved.length]).toEqual([2, 2]);
    expect(far.waved[1] - near.waved[1]).toBeLessThanOrEqual(3);
    expect([near.p.stance, near.p.flexoid.playing, far.p.flexoid.playing]).toEqual(['Idle', 'Idle', 'Idle']);
    // near again: every frame from the next, the feet still the clip's until they are asked for
    far.p.every = 1;
    const before = far.poses;
    go(0.5, () => [0, 3.9], 60);
    expect(far.poses - before).toBe(30);
    expect(far.planted).toBe(0);
    far.p.planting = true;
    go(0.5, () => [0, 3.9], 60);
    expect(far.planted).toBeGreaterThan(20);
    // the face: off, nothing of it is worked out and it stays as it was
    const face = far.p.flexoid.expression, was = { ...face.shown.shapes };
    face.on = false;
    face.face = 'grin';
    go(0.5, () => [0, 3.9], 60);
    expect(face.shown.shapes).toEqual(was);
    face.on = true;
    go(0.5, () => [0, 3.9], 60);
    expect(face.shown.shapes.smile).toBeGreaterThan(0.8);
    // those of one cast take turns
    const cast = new Cast(), posed = [0, 1, 2].map(() => [] as number[]);
    const three = posed.map((at) => {
      const p = cast.add(Flexoid.fromGameData(unpackGame(kept))), update = p.flexoid.mixer.update.bind(p.flexoid.mixer);
      p.flexoid.mixer.update = (dt) => (at.push(n), update(dt));
      p.every = 3;
      return p;
    });
    let n = 0;
    for (; n < 9; n++) cast.update(DT);
    // (each in its first frame, then every third, no two in the same)
    for (const at of posed) expect(at[0]).toBe(0), at.slice(2).forEach((k, i) => expect(k - at[i + 1]).toBe(3));
    expect(new Set(posed.map((at) => at[1] % 3)).size).toBe(3);
    // among themselves: with the one between them near, the two that are far still have a frame each
    [2, 1, 2].forEach((every, i) => (three[i].every = every));
    for (; n < 21; n++) cast.update(DT);
    const late = posed.map((at) => at.filter((k) => k >= 13));
    expect(late[1].length, 'the near one: every frame').toBe(8);
    expect(late[0].length + late[2].length, 'the far two: one of them a frame').toBe(8);
    expect(late[0].filter((k) => late[2].includes(k)), 'and never both').toEqual([]);
    for (const o of both) o.p.flexoid.dispose();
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

describe('a flexoid with nothing under it', () => {
  it('falls as anything does when the ground goes, and is down again where there is some', () => {
    let open = false;
    const cast = new Cast({ terrain: { ground: (x) => (open && Math.abs(x) < 1 ? -4 : 0) } }), ann = cast.add(new Flexoid(PRESETS.Scrapper)), told: string[] = [];
    cast.on((e) => (e.kind === 'fell' || e.kind === 'landed') && told.push(e.kind === 'landed' ? `landed ${e.drop.toFixed(1)}` : e.kind));
    ann.place(0, 0, 0);
    run(cast, 0.5, undefined, true);
    expect(ann.at.y).toBe(0);
    open = true;
    const clips = new Set<string>();
    let t = 0, fastest = 0, last = 0, down = Infinity;
    for (; t < 3; t += DT) {
      cast.update(DT);
      clips.add(ann.flexoid.playing ?? '');
      // never faster than a thing falls, and no lower at any moment than a thing let go would be
      fastest = Math.max(fastest, (last - ann.at.y) / DT - 9.81 * (t + DT));
      expect(ann.at.y).toBeGreaterThan(-0.5 * 9.81 * (t + DT) ** 2 - 1e-6);
      last = ann.at.y;
      if (ann.at.y <= -4 && down === Infinity) down = t;
    }
    expect(told).toEqual(['fell', 'landed 4.0']);
    expect(fastest).toBeLessThan(1e-6);
    // (4 m takes 0.9 s)
    expect(down).toBeGreaterThan(0.88);
    expect(down).toBeLessThan(0.95);
    expect(ann.at.y).toBe(-4);
    expect(clips.has('Fall') && clips.has('Land')).toBe(true);
    expect(ann.flexoid.playing).toBe('Idle');
    expect(ann.busy).toBe(false);
  });

  it('sent somewhere over a drop, it comes down and goes on to the place', () => {
    const cast = new Cast({ terrain: { ground: (_x, z, y) => (z < 3 && !(y !== undefined && y < 0.7) ? 1.2 : 0) } }), ann = cast.add(new Flexoid(PRESETS.Scrapper)), told: string[] = [];
    cast.on((e) => (e.kind === 'fell' || e.kind === 'landed') && told.push(e.kind === 'landed' ? `landed ${e.drop.toFixed(1)}` : e.kind));
    let there = 0;
    ann.place(0, 0, 0).goTo(0, 6, { straight: true, then: () => there++ });
    expect(ann.at.y).toBe(1.2);
    const clips = new Set<string>();
    run(cast, 15, () => clips.add(ann.flexoid.playing ?? ''));
    expect(told).toEqual(['fell', 'landed 1.2']);
    expect(there).toBe(1);
    expect(Math.hypot(ann.at.x, ann.at.z - 6)).toBeLessThan(0.05);
    expect(ann.at.y).toBe(0);
    expect(clips.has('Fall') && clips.has('Land')).toBe(true);
    // and one that only goes as far as the edge stays up there
    const bob = cast.add(new Flexoid(PRESETS.Scrapper));
    bob.place(1, 0, 0).goTo(1, 2.6, { pace: 'Run', straight: true });
    run(cast, 8);
    expect(bob.at.y).toBe(1.2);
    expect(told).toHaveLength(2);
  });

  it('leaps a gap on its way at a run, off a foot that is on the ground at its edge, and falls into one that is too wide', () => {
    // (a bank lower than a step under its top is a wall to whoever is down there)
    const trial = (wide: number, from = 0, leaps = true, pace: 'Run' | 'Sprint' | 'Walk' = 'Run') => {
      const cast = new Cast({ terrain: { ground: (_x, z, y) => ((z > 5 && z < 5 + wide) || (y !== undefined && y < -0.5) ? -6 : 0) } }), ann = cast.add(new Flexoid(PRESETS.Scrapper)), told: string[] = [];
      cast.on((e) => (e.kind === 'fell' || e.kind === 'landed' || e.kind === 'leapt') && told.push(`${e.kind} ${e.who.at.z.toFixed(2)}`));
      ann.leaps = leaps;
      ann.place(0, from, 0).goTo(0, 12, { pace, straight: true });
      // how low it gets and how high, its lowest foot, how fast it goes before the edge and at its fastest, and the fastest it drops
      let low = 0, top = 0, feet = 0, ran = 0, fast = 0, drops = 0, vy = 0;
      const was = ann.at.clone();
      run(cast, 14, () => {
        const v = (ann.at.z - was.z) / DT, y = (ann.at.y - was.y) / DT;
        (low = Math.min(low, ann.at.y)), (top = Math.max(top, bone(ann, 'Hips').y)), (fast = Math.max(fast, v));
        // (on its way down: the frame it leaves the ground in is a push, not a fall)
        if (y < 0 && vy < 0) drops = Math.max(drops, (vy - y) / DT);
        if (ann.at.z < 4) ran = Math.max(ran, v);
        feet = Math.min(feet, bone(ann, 'LeftToes').y, bone(ann, 'RightToes').y);
        was.copy(ann.at);
        vy = y;
      });
      return { told, low, top, feet, ran, fast, drops, at: ann.at.clone() };
    };
    const hips = bone(new Cast().add(new Flexoid(PRESETS.Scrapper)), 'Hips').y;
    // from wherever it sets out: the strides before the edge are made to end at it
    for (const from of [0, 0.3, 0.6, 0.9, 1.2]) {
      const over = trial(1.6, from);
      expect(over.told.map((x) => x.split(' ')[0]), `from ${from}`).toEqual(['leapt']);
      // pushed off at the edge, short of it, and never below the ground it ran on
      const off = Number(over.told[0].split(' ')[1]);
      expect(off, `from ${from}`).toBeLessThan(5.01);
      expect(off, `from ${from}`).toBeGreaterThan(4.8);
      expect(over.low).toBe(0);
      expect(Math.hypot(over.at.x, over.at.z - 12)).toBeLessThan(0.05);
      // no foot reaches down into the gap it is over: the legs are the leap's
      expect(over.feet, `from ${from}`).toBeGreaterThan(-0.03);
      // further than its gait leaps, it is not thrown faster through the air than it ran: it is up for longer, as
      // high as that takes, and comes down as a thrown thing does
      expect(over.fast, `from ${from}`).toBeLessThan(1.16 * over.ran);
      expect(over.top - hips, `from ${from}`).toBeGreaterThan(0.12);
      expect(over.drops, `from ${from}`).toBeLessThan(9.81 * 1.02);
    }
    // a wider one at a sprint; and a crack no wider than a foot is long is walked over
    const wide = trial(2.6, 0, true, 'Sprint');
    expect(wide.told.map((x) => x.split(' ')[0])).toEqual(['leapt']);
    expect(wide.feet).toBeGreaterThan(-0.03);
    expect(wide.fast).toBeLessThan(1.16 * wide.ran);
    expect(wide.top - hips).toBeGreaterThan(0.12);
    expect(trial(0.25, 0, false, 'Walk').told).toEqual([]);
    // too wide a gap is run into, and so is any gap by one that does not look for them
    for (const down of [trial(4.5), trial(2.6, 0, false, 'Walk')]) {
      expect(down.told.map((x) => x.split(' ')[0])).toEqual(['fell', 'landed']);
      expect(down.at.y).toBe(-6);
    }
  });

  it('jumps when it is told to, where it stands and on its way, and gets there all the same', () => {
    const cast = new Cast(), ann = cast.add(new Flexoid(PRESETS.Scrapper)), told: string[] = [];
    cast.on((e) => e.kind === 'leapt' && told.push(e.kind));
    let top = 0, stood = false, there = false;
    ann.jump(1.2, () => (stood = true));
    for (let i = 0; i < 200; i++) (cast.update(DT), (top = Math.max(top, bone(ann, 'LeftToes').y)));
    expect(top).toBeGreaterThan(0.9);
    expect(stood).toBe(true);
    expect(ann.at.toArray()).toEqual([0, 0, 0]);
    // sent off in mid air, it goes when it is down
    ann.jump(0.5).goTo(0, 10, { pace: 'Run', then: () => (there = true) });
    for (let i = 0; i < 110; i++) cast.update(DT);
    expect(ann.at.z).toBeGreaterThan(0.8);
    ann.jump(1);
    for (top = 0; !there && top < 9; ) (cast.update(DT), (top = Math.max(top, ann.at.y)));
    expect(there).toBe(true);
    expect(told.length).toBe(3);
    expect(top).toBeGreaterThan(0.2);
    expect(ann.at.y).toBe(0);
    for (let i = 0; i < 60; i++) cast.update(DT);
    expect(Math.abs(ann.at.z - 10)).toBeLessThan(0.05);
  });
});
