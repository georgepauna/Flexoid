import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { CLIP_INFO, ClipName, Flexoid, Locomotion, Planter } from '../src';
import { FACING_WAYS } from '../src/anim/facing';

const DEG = Math.PI / 180, SIDES = ['Left', 'Right'] as const;
const LIGHT = { faceResolution: 64 };
/** How far a foot has moved over the ground while it stands on one end of its sole, the most of both feet, metres. */
function standing(f: Flexoid): () => number {
  const at = SIDES.map(() => ({ on: '', p: new Vector3() })), p = new Vector3(), K = f.rig.K;
  return () => {
    let most = 0;
    f.object.updateMatrixWorld(true);
    SIDES.forEach((side, i) => {
      const foot = at[i];
      let on = '';
      for (const end of ['Toes', 'Foot'] as const) {
        f.bones[`${side}${end}`].getWorldPosition(p);
        if (p.y < (f.rig.joints[`${side}${end}`].y + 0.004) * K && (on = end)) break;
      }
      if (on && on !== foot.on) foot.p.copy(p);
      foot.on = on;
      if (on) most = Math.max(most, Math.hypot(p.x - foot.p.x, p.z - foot.p.z));
    });
    return most;
  };
}
/** Moved over the ground so far a second, that way off the one it faces. */
const move = (f: Flexoid, way: number, by: number) => void ((f.object.position.x += Math.sin(way * DEG) * by), (f.object.position.z += Math.cos(way * DEG) * by));

describe('going one way and facing another', () => {
  it('has a walk, a half run and a run for every way, that say where they go and when a foot comes down', () => {
    const clips = FACING_WAYS.flat();
    expect(FACING_WAYS.map((names) => CLIP_INFO[names[0]].heading)).toEqual([45, -45, 90, -90, 135, -135, 180]);
    for (const names of FACING_WAYS) expect(names.map((n) => CLIP_INFO[n].speed)).toEqual([1.3, 3, 6]);
    for (const name of clips) {
      const info = CLIP_INFO[name];
      expect([info.loop, info.heading, info.marks!.map((m) => [m.kind, m.bone])], name).toEqual([true, CLIP_INFO[FACING_WAYS.find((w) => w.includes(name))![0]].heading, [['step', 'LeftFoot'], ['step', 'RightFoot']]]);
    }
  });

  it('stands where it comes down in each of them, moved along its heading, with the chest and the head on whoever is faced', () => {
    const f = new Flexoid({}, LIGHT), ahead = new Vector3();
    for (const name of FACING_WAYS.flat()) {
      const { duration, speed, heading } = CLIP_INFO[name], N = 60;
      f.object.position.set(0, 0, 0);
      f.play(name, { fade: 0 });
      const slid = standing(f);
      let turned = 0;
      for (let i = 0; i <= 2 * N; i++) {
        f.update(i ? duration / N : 0);
        if (i) move(f, heading!, speed! * f.rig.K * (duration / N));
        expect(slid(), `${name} at ${((i / N) % 1).toFixed(2)} of it`).toBeLessThan(0.03);
        f.bones.Head.getWorldDirection(ahead);
        expect(Math.abs(Math.atan2(ahead.x, ahead.z)) / DEG, `the head in ${name}`).toBeLessThan(8);
        f.bones.Chest.getWorldDirection(ahead);
        turned += Math.atan2(ahead.x, ahead.z) / DEG / (2 * N + 1);
      }
      expect(Math.abs(turned), `the chest in ${name}`).toBeLessThan(13);
    }
  });

  /** The worst a foot that is down slides at a speed and a heading, once it goes there steadily; and what it goes at. */
  const steady = (f: Flexoid, speed: number, heading: number, before = heading) => {
    const go = new Locomotion(f, { top: 'sprint', fit: true }), DT = 1 / 120, steps: string[] = [];
    f.object.position.set(0, 0, 0);
    f.onMark = (m) => m.kind === 'step' && steps.push(m.bone);
    const on = (n: number, each?: () => void) => { for (let i = 0; i < n; i++) { const v = go.update(DT, speed); f.update(DT); move(f, go.way, v * DT); each?.(); } };
    go.heading = before;
    on(150);
    go.heading = heading;
    on(before === heading ? 0 : 150);
    const slid = standing(f);
    let worst = 0;
    steps.length = 0;
    on(speed < 1.5 ? 330 : 150, () => (worst = Math.max(worst, slid())));
    f.onMark = null;
    return { worst, go, steps };
  };

  it('blends them by the way it is to go and the speed, and a foot that is down slides nowhere', { timeout: 120_000 }, () => {
    const f = new Flexoid({}, LIGHT), bad: string[] = [];
    const see = (speed: number, heading: number, before?: number) => {
      const { worst, go, steps } = steady(f, speed, heading, before), at = `${speed} m/s at ${heading}°`;
      expect(go.speed, at).toBeCloseTo(speed, 5);
      expect(Math.abs(Math.sin((go.way - heading) * DEG)), at).toBeLessThan(1e-3);
      if (worst > 0.03) bad.push(`${at}${before === undefined ? '' : ` from ${before}`}: ${(worst * 100).toFixed(1)} cm`);
      // (the feet by turns)
      expect(steps.length, at).toBeGreaterThan(1);
      steps.forEach((s, i) => i && expect(s, at).not.toBe(steps[i - 1]));
    };
    for (const speed of [3, 4.5, 6]) for (let heading = -165; heading <= 180; heading += 15) see(speed, heading);
    for (let speed = 0.5; speed <= 6; speed += 0.5) see(speed, 90);
    // where both ways of doing it are to be had: what it comes from, it goes on with
    for (const speed of [1.3, 3, 6]) for (const heading of [100, 106]) see(speed, heading, 60), see(speed, heading, 150);
    expect(bad).toEqual([]);
  });

  it.each([1.3, 3, 6])('goes over into other steps when the way changes at once, at %s m/s, and no hand or foot leaps', { timeout: 120_000 }, (speed) => {
    const f = new Flexoid({}, { ...LIGHT, game: { lod: 3 } }), dt = 1 / 60, WAYS = [0, 45, 90, 135, 180, -135, -90, -45], ENDS = ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot'] as const;
    const go = new Locomotion(f), is = ENDS.map(() => new Vector3()), was = ENDS.map(() => new Vector3()), far = [0, 0], where = ['', ''];
    const step = (way: number, what: string) => {
      go.heading = way;
      go.update(dt, speed, true);
      f.update(dt);
      f.object.updateMatrixWorld(true);
      ENDS.forEach((b, i) => {
        was[i].copy(is[i]);
        f.bones[b].getWorldPosition(is[i]);
        const d = is[i].distanceTo(was[i]), k = i >> 1;
        if (what && d > far[k]) (far[k] = d), (where[k] = what);
      });
    };
    for (let i = 0; i < 60; i++) step(0, '');
    // every change between two of the eight ways, each in its turn at six moments of the stride
    for (let m = 0; m < 6; m++) for (let by = 1; by < 8; by++) for (let a = 0; a < 8; a++) {
      const from = WAYS[a], to = WAYS[(a + by) % 8];
      for (let i = 0; i < 20 + 7 * m; i++) step(from, `to ${from}`);
      for (let i = 0; i < 20; i++) step(to, `${from} to ${to}`);
    }
    // changed again before the last change is over
    for (let i = 0, k = 7; i < 120; i++) {
      const way = WAYS[(k = (k * 48271) % 2147483647) % 8];
      for (let j = 0; j < 18; j++) step(way, `again, to ${way}`);
    }
    // brought round, slower and faster
    for (const turn of [2, 4, 7, -2, -4, -7]) for (let a = 0; a < 2 * Math.PI; a += Math.abs(turn) * dt) step((((Math.sign(turn) * a) / DEG + 540) % 360 + 360) % 360 - 180, `round at ${turn}`);
    expect(far[0], `a hand, ${where[0]}`).toBeLessThan(0.2);
    expect(far[1], `a foot, ${where[1]}`).toBeLessThan(0.3);
  });
});
