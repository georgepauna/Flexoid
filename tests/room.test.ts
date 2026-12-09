import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { meeting, Met, Rooms, steer } from '../src/world/room';
import type { MeetEvent } from '../src/world/room';
import type { Room } from '../src/world/contact';

const R = 0.28, DT = 1 / 60;
const room = (x: number, z: number, vx = 0, vz = 0, mass = 70): Room => ({ at: new Vector3(x, 0, z), radius: R, height: 1.75, going: new Vector3(vx, 0, vz), mass });
const gap = (a: Room, b: Room) => Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z) - a.radius - b.radius;

/** Bodies that go as they mean to, as a game would run them: move, resolve, push. Gives the least gap and all that was told. */
function run(rooms: Room[], seconds: number, set?: (mets: Met[]) => void) {
  const all = new Rooms(), mets = rooms.map((r) => all.add(r));
  set?.(mets);
  const want = rooms.map((r) => r.going.clone()), shove = rooms.map(() => new Vector3());
  const told: MeetEvent[][] = rooms.map(() => []);
  let least = Infinity, most = 0;
  const slowest = rooms.map(() => 1), turn = rooms.map(() => 0);
  for (let t = 0; t < seconds; t += DT) {
    mets.forEach((m, i) => m.room.at.addScaledVector(want[i], m.slow * DT).addScaledVector(shove[i].multiplyScalar(Math.exp(-DT / 0.15)), DT));
    all.update(DT);
    mets.forEach((m, i) => {
      m.room.at.add(m.push);
      shove[i].add(m.shove);
      told[i].push(...m.events);
      slowest[i] = Math.min(slowest[i], m.slow);
      if (Math.abs(m.turn) > Math.abs(turn[i])) turn[i] = m.turn;
      most = Math.max(most, m.push.length());
    });
    for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) least = Math.min(least, gap(rooms[i], rooms[j]));
  }
  return { mets, told, least, most, slowest, turn };
}

describe('flexoids meeting', () => {
  it('what a meeting is goes from a bump to a brush to nothing as the paths part', () => {
    const kinds = [0, 0.1, 0.2, 0.35, 0.45, 0.52, 0.6, 0.8].map((off) => meeting(room(0, -0.6, 0, 1.4), room(off, 0)).kind);
    expect(kinds).toEqual(['bump', 'bump', 'slide', 'slide', 'brush', 'brush', 'clear', 'clear']);
    const p = meeting(room(0, -0.6, 0, 1.4), room(0.28, 0));
    expect(p.overlap).toBeCloseTo(0.5, 5);
    expect(p.closing).toBeGreaterThan(1.2);
    // two that stand together, one that walks away, one above the other: no meeting
    expect(meeting(room(0, 0), room(0.5, 0)).kind).toBe('clear');
    expect(meeting(room(0, 0, 0, -1.4), room(0, 0.6)).kind).toBe('clear');
    const up = room(0, 0);
    up.at.y = 3;
    expect(meeting(room(0, -0.6, 0, 1.4), up).kind).toBe('clear');
  });

  it('no two are ever in the same place: head on, glancing, overtaking, at a walk and at a run, light and heavy', () => {
    for (const speed of [1.4, 4.5, 7]) {
      for (const off of [0, 0.03, 0.15, 0.3, 0.45, 0.55]) {
        for (const [ma, mb] of [[70, 70], [45, 110], [110, 45]]) {
          for (const theirs of [0, -1.4, -speed, speed * 0.4]) {
            const r = run([room(0, -2, 0, speed, ma), room(off, 0, 0, theirs, mb)], 2.5);
            expect(r.least, `speed ${speed} offset ${off} masses ${ma}/${mb} other ${theirs}`).toBeGreaterThan(-0.002);
          }
        }
      }
    }
  });

  it('a bump stops them, a slide lets them past a little slower and pushed aside, a brush only turns a shoulder', () => {
    const bump = run([room(0, -1.5, 0, 1.4), room(0, 0)], 3);
    expect(bump.told[0].map((e) => e.kind)).toEqual(['bump']);
    expect(bump.slowest[0]).toBeLessThan(0.05);
    expect(bump.mets[0].room.at.z).toBeLessThan(0);

    const slide = run([room(0, -1.5, 0, 1.4), room(0.3, 0)], 3);
    expect(slide.told[0].map((e) => e.kind)).toEqual(['slide']);
    expect(slide.mets[0].room.at.z).toBeGreaterThan(1.5);
    expect(slide.slowest[0]).toBeLessThan(0.97);
    expect(slide.slowest[0]).toBeGreaterThan(0.5);
    expect(slide.mets[0].room.at.x).toBeLessThan(-0.15);
    // the other was on its left: that shoulder went back, and it is square again afterwards
    expect(slide.turn[0]).toBeGreaterThan(8);
    expect(Math.abs(slide.mets[0].turn)).toBeLessThan(0.5);

    const brush = run([room(0, -1.5, 0, 1.4), room(0.5, 0)], 3);
    expect(brush.told[0].map((e) => e.kind)).toEqual(['brush']);
    expect(brush.slowest[0]).toBe(1);
    expect(brush.turn[0]).toBeGreaterThan(4);
    expect(Math.abs(brush.mets[0].room.at.x)).toBeLessThan(0.1);

    const clear = run([room(0, -1.5, 0, 1.4), room(0.7, 0)], 3);
    expect(clear.told[0]).toEqual([]);
    expect(clear.turn[0]).toBe(0);
    expect(clear.most).toBe(0);
  });

  it('the heavier gives less, and one that stands its ground less still', () => {
    const moved = (ma: number, mb: number, planted = false) => {
      const r = run([room(0, -1.5, 0, 1.4, ma), room(0.25, 0, 0, -1.4, mb)], 2.5, (m) => (m[1].planted = planted));
      return [Math.abs(r.mets[0].room.at.x), Math.abs(r.mets[1].room.at.x - 0.25)];
    };
    const [light, heavy] = moved(45, 110);
    expect(light).toBeGreaterThan(heavy * 1.8);
    const [a, b] = moved(70, 70);
    expect(a).toBeCloseTo(b, 2);
    expect(moved(70, 70, true)[1]).toBeLessThan(b * 0.6);

    // run into one who stands: the one who stands is shoved back, more the lighter it is
    const shoved = (mb: number) => run([room(0, -2, 0, 4.5, 70), room(0, 0, 0, 0, mb)], 0.8).mets[1].room.at.z;
    expect(shoved(70)).toBeGreaterThan(0.1);
    expect(shoved(40)).toBeGreaterThan(shoved(70) * 1.15);
    expect(shoved(140)).toBeLessThan(shoved(70) * 0.8);
  });

  it('a bump is a blow on the chest from in front, on a shoulder from the side, with the weight behind it', () => {
    const r = run([room(0, -2, 0, 4.5, 90), room(0, 0, 0, 0, 60)], 1, (m) => (m[1].yaw = Math.PI));
    const hit = r.told[1][0];
    expect(hit.kind).toBe('bump');
    expect(hit.with).toBe(r.mets[0]);
    expect(hit.contact.bone).toBe('Chest');
    expect(hit.contact.blow!.mass).toBe(90);
    expect(hit.contact.blow!.speed).toBeGreaterThan(2);
    expect(hit.contact.blow!.dir.z).toBeGreaterThan(0.9);
    expect(hit.normal.z).toBeLessThan(-0.9);
    // the same at a walk is no blow to speak of
    expect(run([room(0, -2, 0, 1.4, 90), room(0, 0, 0, 0, 60)], 2.5).told[1][0].contact.blow!.speed).toBeLessThan(1);
    // from its left
    const side = run([room(2, 0, -4.5, 0), room(0, 0)], 1, (m) => (m[1].yaw = 0));
    expect(side.told[1][0].contact.bone).toBe('LeftShoulder');
  });

  it('two that stand touching are left alone, and three in a row find their room', () => {
    const still = run([room(0, 0), room(2 * R, 0), room(4 * R - 0.0005, 0)], 2);
    expect(still.most).toBeLessThan(0.001);
    expect(still.told.flat()).toEqual([]);
    // dropped into each other: apart within a frame or two, then at rest
    const heap = run([room(0, 0), room(0.3, 0), room(0.6, 0.05)], 1);
    expect(heap.least).toBeGreaterThan(-0.3);
    const rooms = heap.mets.map((m) => m.room);
    expect(Math.min(gap(rooms[0], rooms[1]), gap(rooms[1], rooms[2]), gap(rooms[0], rooms[2]))).toBeGreaterThan(-0.002);
    expect(heap.mets.every((m) => m.push.length() < 0.001)).toBe(true);
    // one walks into the back of two who stand in a row: all three stay apart, and it is held
    const row = run([room(0, -2, 0, 1.4), room(0, 0), room(0, 2 * R)], 3);
    expect(row.least).toBeGreaterThan(-0.002);
    expect(row.mets[0].room.at.z).toBeLessThan(0.2);
  });

  it('a meeting is told once, and again the next time', () => {
    const all = new Rooms(), a = room(0, -1.5, 0, 1.4), b = room(0.3, 0), ma = all.add(a), mb = all.add(b);
    const told: string[] = [];
    for (let t = 0; t < 8; t += DT) {
      // there and back
      a.going.z = t < 4 ? 1.4 : -1.4;
      a.at.addScaledVector(a.going, ma.slow * DT);
      all.update(DT);
      a.at.add(ma.push);
      b.at.add(mb.push);
      told.push(...ma.events.map((e) => e.kind));
      expect(mb.events.length).toBe(ma.events.length);
    }
    expect(told.length).toBe(2);
    // held against one who stands, for seconds: still one bump
    expect(run([room(0, -1, 0, 1.4), room(0, 0)], 5).told[0].length).toBe(1);
  });

  it('one that lies on the ground takes no part', () => {
    const r = run([room(0, -1.5, 0, 1.4), room(0, 0)], 3, (m) => (m[1].away = true));
    expect(r.told.flat()).toEqual([]);
    expect(r.most).toBe(0);
    expect(r.mets[0].room.at.z).toBeGreaterThan(2);
  });

  it('comes out the same every time', () => {
    const once = () => {
      const r = run([room(0, -2, 0, 4.5, 60), room(0.2, 0, 0, -1.4, 80), room(-0.3, 1, 0.3, -1, 70)], 2);
      return r.mets.map((m) => [m.room.at.x, m.room.at.z, m.turn, m.slow]).flat();
    };
    expect(once()).toEqual(once());
  });

  it('one who looks goes round whoever stands in the way, and one who looks late does not make it', () => {
    const walk = (care: number, from = -3) => {
      const me = room(0.05, from), other = room(0, 0), want = new Vector3(), go = new Vector3();
      const all = new Rooms(), mm = all.add(me), mo = all.add(other);
      mo.planted = true;
      const told: string[] = [];
      let least = Infinity;
      for (let t = 0; t < 5 && me.at.z < 2; t += DT) {
        want.set(-me.at.x * 0.5, 0, 1.4);
        steer(me, [other], want, care, 1.6, go);
        me.going.copy(go);
        me.at.addScaledVector(go, mm.slow * DT);
        all.update(DT);
        me.at.add(mm.push);
        other.at.add(mo.push);
        told.push(...mm.events.map((e) => e.kind));
        least = Math.min(least, gap(me, other));
      }
      return { told, least, z: me.at.z };
    };
    const careful = walk(1);
    expect(careful.told).toEqual([]);
    expect(careful.least).toBeGreaterThan(0.03);
    expect(careful.z).toBeGreaterThan(1.9);
    // with less care it leaves less room: a brush, then a slide, and still gets by
    expect(walk(0.5).told).toEqual(['brush']);
    expect(walk(0.3).told).toEqual(['slide']);
    expect(walk(0.3).z).toBeGreaterThan(1.9);
    expect(walk(0).told).toEqual(['bump']);
  });
});
