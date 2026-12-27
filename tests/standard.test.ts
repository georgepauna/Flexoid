import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { blow, CLIP_INFO, type ClipName, Flexoid, makeProp } from '../src';
import { STANDARD } from '../src/anim/standard';
import { flown } from '../src/props/wind';
import { BANNER } from '../src/props/quest';
import { alone, Figure, make, makeProps } from '../native/test/flexoid';

/** Where a hand's grip is off the pole, how far the pole's fist and foot are up, and how near the pole comes to the head, at a moment of a clip. */
function held(f: Flexoid, clip: ClipName) {
  const [p] = f.propsFor(clip), at = (o: { getWorldPosition(v: Vector3): Vector3 }) => o.getWorldPosition(new Vector3());
  f.play(clip, { fade: 0 });
  let now = 0;
  return (t: number) => {
    f.update(t - now), (now = t), f.propAt(p, t), f.object.updateMatrixWorld(true), p.object.updateWorldMatrix(true, false);
    const o = at(p.object), up = new Vector3(0, 1, 0).transformDirection(p.object.matrixWorld);
    const off = (q: Vector3) => { const v = q.clone().sub(o); return v.addScaledVector(up, -v.dot(up)).length(); };
    return { o, up, foot: o.y - BANNER.foot * up.y, L: off(at(f.grips.L)), R: off(at(f.grips.R)), head: off(f.bones.Head.localToWorld(new Vector3(0, 0.08, 0.02))) };
  };
}

describe('a banner that is set in the ground', () => {
  it('goes into it in both fists, stands where the clip says, and comes out again', () => {
    for (const height of [1.5, 1.75, 1.95]) {
      const f = new Flexoid({ body: { height } }, { game: { lod: 3 } }), S = STANDARD.set, T = STANDARD.take;
      const set = held(f, 'BannerSet'), place = CLIP_INFO.BannerSet.world![0];
      for (const t of [0.6, 0.8, S.in, S.home]) {
        const h = set(t), say = `${height} set ${t}`;
        expect(h.L, say).toBeLessThan(0.03), expect(h.R, say).toBeLessThan(0.02), expect(h.head, say).toBeGreaterThan(0.08);
        if (t === 0.8) expect(h.foot, say).toBeGreaterThan(0.25);
        if (t === S.in) expect(h.foot, say).toBeLessThan(0);
        if (t === S.home) expect(h.o.distanceTo(new Vector3(...place.at)), say).toBeLessThan(0.02), expect(h.foot, say).toBeCloseTo(-BANNER.in, 1);
      }
      const take = held(f, 'BannerTake');
      for (const t of [T.right + 0.02, 0.9, T.out, 1.4]) {
        const h = take(t), say = `${height} take ${t}`;
        expect(h.L, say).toBeLessThan(0.03), expect(h.R, say).toBeLessThan(0.02), expect(h.head, say).toBeGreaterThan(0.08);
        if (t === T.out) expect(h.foot, say).toBeGreaterThan(-0.02);
      }
    }
  }, 60000);
  it('is a thing of the world\'s for a C++ game: it stands where it was set, in the wind, and nothing jumps as one takes the other\'s place', () => {
    const { standing, kept } = makeProps([{ id: 'banner', colors: [{ channel: 'main', color: '#7a1f2a' }] }, { id: 'bucket' }], { levels: [3], atlas: 128 }), f = new Figure(make('{"body":{"height":1.62}}', { levels: [3], clips: ['BannerSet'] }).kept);
    f.bring(kept), f.place([4, 0, -2], 50), f.play('BannerSet', { props: true, fade: 0 });
    const run = (n: number): void => { for (let i = 0; i < n; i++) f.update(1 / 60); };
    run(94);
    const held = f.standsAt('banner');
    run(40);
    const s = f.standsAt('banner'), p = f.pose().props[0].at, a = (50 * Math.PI) / 180, b = (s.yaw * Math.PI) / 180, own = alone(standing, 'banner', { speed: 5 }, 1).props[0];
    expect(Math.hypot(...held.at.map((v, i) => v - s.at[i]))).toBeLessThan(0.03);
    expect(Math.abs(s.at[1])).toBeLessThan(0.01), expect(Math.hypot(s.at[0] - 4, s.at[2] + 2)).toBeLessThan(0.65);
    // the pole's fist, by the figure's pose and by the thing that stands alone
    const world = (m: ArrayLike<number>, by: number, x: number, z: number): number[] => [m[3] * Math.cos(by) + m[11] * Math.sin(by) + x, m[7], m[11] * Math.cos(by) - m[3] * Math.sin(by) + z];
    world(own.at, b, s.at[0], s.at[2]).forEach((v, i) => expect(v).toBeCloseTo(world(p, a, 4, -2)[i], 3));
    expect(own.cloth).toBe(true), expect(own.shapes.length).toBe(3), expect(own.shapes[0]).toBeGreaterThan(0.1);
    expect(alone(standing, 'bucket').props[0].at[7]).toBeCloseTo(0.4, 0), expect(() => alone(standing, 'cup')).toThrow('no prop');
  }, 60000);
  it('has its cloth blown off the pole and never through it, more in more wind, and nothing leaps', () => {
    const b = makeProp('banner'), cloth = (speed: number, heading: number, t: number) => (expect(blow(b, { speed, heading }, t)).toBe(true), (b.children[1] as any).morphTargetInfluences as number[]);
    expect(blow(makeProp('sword'), { speed: 5 }, 0)).toBe(false);
    const [calm] = cloth(1, 0, 2), [hard] = cloth(12, 0, 2), [against] = cloth(12, 180, 2);
    expect(hard).toBeGreaterThan(3 * calm), expect(against).toBeGreaterThan(0), expect(against).toBeLessThan(hard);
    // the ripple under the pole's own line stays before it at any wind and from anywhere
    for (const speed of [0, 1, 5, 12, 25]) for (const ahead of [-1, 0, 1]) for (let t = 0; t < 7; t += 0.13) {
      const [blown, r1, r2] = flown(speed, ahead, 0, t), later = flown(speed + 0.05, ahead, 0, t + 0.01);
      for (let down = 0.05; down < BANNER.drop; down += 0.05) {
        const a = (2 * Math.PI * down) / 0.62, z = 0.015 + blown * down * (0.42 + (0.3 * down) / BANNER.drop) + 0.05 * Math.min(1, (1.25 * down) / BANNER.drop) * (r1 * Math.sin(a) + r2 * Math.cos(a));
        expect(z, `${speed} m/s ${ahead} at ${t.toFixed(2)}, ${down.toFixed(2)} down`).toBeGreaterThan(-0.012);
      }
      [blown, r1, r2].forEach((v, i) => expect(Math.abs(later[i] - v)).toBeLessThan(0.15));
    }
  });
  it('lets the weapon\'s point down to the ground and keeps the head up', () => {
    const f = new Flexoid({}, { game: { lod: 3 } }), [p] = f.propsFor('KneelArmedHold');
    f.play('KneelArmedHold', { fade: 0 }), f.update(0), f.propAt(p, 0), f.object.updateMatrixWorld(true), p.object.updateWorldMatrix(true, false);
    const hand = p.object.getWorldPosition(new Vector3()), point = new Vector3(0, 0.85, 0).applyMatrix4(p.object.matrixWorld);
    expect(point.y).toBeLessThan(0.35), expect(point.y).toBeGreaterThan(0), expect(hand.y).toBeGreaterThan(point.y + 0.2);
    expect(new Vector3(0, 0, 1).transformDirection(f.bones.Head.matrixWorld).y).toBeGreaterThan(-0.12);
  });
});
