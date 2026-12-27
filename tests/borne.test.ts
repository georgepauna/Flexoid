import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import '../src/node';
import { Borne, BORNE_WAYS, type BorneWay, Flexoid, Load, loadOf } from '../src';
import { deepest, skinOf } from '../scripts/dev/borne';

// Somebody carried by somebody else (src/world/borne.ts), and a thing between several (src/world/load.ts).

const person = (height: number): Flexoid => new Flexoid({ body: { height } }, { game: { lod: 3 } });
const GROWN = person(1.75), SMALL = person(1.6), CHILD = person(1.0), OTHER = person(1.7);
const TRUNK = ['torso', 'head', 'legL', 'legR'];
/** The one has the other, both at the beginning of what they play for it. */
function carried(way: BorneWay, by: Flexoid, who: Flexoid, mirror = false, also: Flexoid | null = null): Borne {
  const { clip, by: does } = BORNE_WAYS[way];
  for (const f of [by, who, also]) f?.gesture(null, { fade: 0 }), f?.object.position.set(0, 0, 0), f?.object.rotation.set(0, 0, 0);
  if (way === 'lap') by.play(does, { fade: 0, mirror });
  else by.play('Idle', { fade: 0, mirror }), by.gesture(does, { fade: 0, mirror });
  if (also) also.object.position.z = 1, also.play('Idle', { fade: 0 }), also.gesture('BearLegs', { fade: 0 });
  who.play(clip, { fade: 0, mirror });
  return new Borne(who).on(by, way, 1, also);
}
const step = (dt: number, ...all: (Flexoid | Borne | null)[]): void => all.forEach((f) => (f instanceof Borne ? f.update() : f?.update(dt)));

describe('somebody carried', () => {
  it('sits a child on a lap through ten seconds, and not in it', () => {
    for (const by of [GROWN, SMALL]) {
      const b = carried('lap', by, CHILD);
      let last: Vector3 | null = null;
      for (let i = 0; i <= 25; i++) {
        step(i ? 0.4 : 0, by, CHILD, b);
        expect(deepest(skinOf(CHILD, TRUNK), skinOf(by, TRUNK)).deep, `${by.rig.K} at ${i * 0.4}`).toBeLessThan(0.018);
        // on the thigh, and not over it
        expect(deepest(skinOf(by, ['legR']), skinOf(CHILD, ['legL', 'legR', 'torso'])).deep).toBeGreaterThan(-0.01);
        expect(Math.max(...b.short)).toBeLessThan(0.01);
        if (last) expect(last.distanceTo(b.at)).toBeLessThan(0.03);
        last = b.at.clone();
      }
      b.off();
    }
  });

  it('has them on an arm, in both arms and between two, the hands where they hold', () => {
    for (const [way, who, also] of [['arm', CHILD, null], ['arms', OTHER, null], ['two', OTHER, SMALL], ['beside', OTHER, null]] as const) {
      const b = carried(way, GROWN, who, false, also);
      for (let i = 0; i < 4; i++) {
        step(i ? 1.4 : 0, GROWN, who, also, b);
        expect(deepest(skinOf(who, TRUNK), skinOf(GROWN, TRUNK)).deep, way).toBeLessThan(0.025);
        expect(Math.max(...b.short), way).toBeLessThan(way === 'beside' ? 0.05 : 0.015);
      }
      b.off();
    }
  });

  it('carries on the other side as on the one, and wherever the bearer goes', () => {
    const at = (mirror: boolean): [Vector3, number] => {
      const b = carried('arm', GROWN, CHILD, mirror);
      step(0.5, GROWN, CHILD, b);
      const out: [Vector3, number] = [b.at.clone(), b.yaw];
      GROWN.object.position.set(3, 0.5, -2), (GROWN.object.rotation.y = Math.PI / 2), GROWN.update(0), CHILD.update(0), b.update();
      // (a quarter turn to the left)
      expect(b.at.distanceTo(new Vector3(3 + out[0].z, 0.5 + out[0].y, -2 - out[0].x))).toBeLessThan(1e-3);
      b.off();
      return out;
    };
    const [one, yaw] = at(false), [two, other] = at(true);
    expect(two.distanceTo(new Vector3(-one.x, one.y, one.z))).toBeLessThan(2e-3), expect(other).toBeCloseTo(-yaw, 3);
    expect(one.x).toBeGreaterThan(0.03), expect(one.y).toBeGreaterThan(0.5);
  });

  it('is taken up by as much as it is told', () => {
    const b = carried('lap', GROWN, CHILD);
    const from = new Vector3(-0.6, 0, 0.4), to = (w: number): Vector3 => (CHILD.object.position.copy(from), CHILD.object.rotation.set(0, 0, 0), b.on(GROWN, 'lap', w), step(0, GROWN, CHILD, b), b.at.clone());
    const there = to(1);
    expect(to(0).distanceTo(from)).toBeLessThan(1e-6), expect(to(0.5).distanceTo(from.clone().lerp(there, 0.5))).toBeLessThan(1e-6);
    b.off();
  });
});

describe('a thing between several', () => {
  const grip = (f: Flexoid, h: 'L' | 'R') => (f.object.updateMatrixWorld(true), f.grips[h].getWorldPosition(new Vector3()));
  const place = (f: Flexoid, x: number, y: number, z: number) => (f.gesture(null, { fade: 0 }), f.object.position.set(x, y, z), f.object.rotation.set(0, 0, 0));
  it('is borne by two who walk, level or up a slope, and nobody lets go', () => {
    const of = loadOf('stretcher');
    for (const up of [0, 0.3]) {
      place(GROWN, 0, 0, 0), place(OTHER, 0, up, 2.32), GROWN.play('BearStretcher', { fade: 0 }), OTHER.play('BearStretcher', { fade: 0, at: 0.55 });
      const l = new Load(of).by(0, GROWN, 'R').by(1, GROWN, 'L').by(2, OTHER, 'R').by(3, OTHER, 'L');
      for (let i = 0; i < 12; i++) {
        GROWN.update(0.1), OTHER.update(0.1), l.update();
        for (const [n, f, h] of [[0, GROWN, 'R'], [1, GROWN, 'L'], [2, OTHER, 'R'], [3, OTHER, 'L']] as const) expect(grip(f, h).distanceTo(new Vector3(...of.handles[n].at).applyMatrix4(l.matrix)), `${n}`).toBeLessThan(0.012);
        const ahead = new Vector3(0, 1, 0).transformDirection(l.matrix);
        expect(ahead.z).toBeGreaterThan(0.98), expect(Math.abs(ahead.y - up / 2.32)).toBeLessThan(0.03);
      }
    }
  });

  it('is borne on four shoulders, and a pail hangs plumb between two', () => {
    const four = [GROWN, person(1.72), OTHER, person(1.78)], l = new Load(loadOf('stretcher'));
    four.forEach((f, i) => { const right = i % 2 === 0; place(f, right ? -0.46 : 0.46, 0, i < 2 ? 0 : 2.32), f.play('Walk', { fade: 0, at: 0.2 * i }), f.gesture('BearPole', { fade: 0, mirror: right }), l.by(i, f, right ? 'L' : 'R', 'shoulder'); });
    for (let i = 0; i < 6; i++) {
      four.forEach((f) => f.update(0.15)), l.update();
      expect(Math.max(...l.short.values())).toBeLessThan(0.01);
      const y = four.map((f, n) => new Vector3(...loadOf('stretcher').handles[n].at).applyMatrix4(l.matrix).y - f.getBone(n % 2 ? 'RightUpperArm' : 'LeftUpperArm').getWorldPosition(new Vector3()).y);
      for (const v of y) expect(v).toBeGreaterThan(0.02), expect(v).toBeLessThan(0.16);
    }
    place(GROWN, 0.36, 0, 0), place(OTHER, -0.36, 0, 0), GROWN.play('Walk', { fade: 0 }), OTHER.play('Walk', { fade: 0, at: 0.5 }), GROWN.gesture('CarryHung', { fade: 0 }), OTHER.gesture('CarryHung', { fade: 0, mirror: true });
    const pail = new Load(loadOf('bucket')).by(1, GROWN, 'R').by(0, OTHER, 'L');
    for (let i = 0; i < 6; i++) {
      GROWN.update(0.15), OTHER.update(0.15), pail.update();
      expect(Math.max(...pail.short.values())).toBeLessThan(0.02);
      const q = new Quaternion().setFromRotationMatrix(pail.matrix);
      expect(new Vector3(0, 0, 1).applyQuaternion(q).y).toBeLessThan(-0.999);
    }
    pail.leave(0), GROWN.update(0), OTHER.update(0), pail.update();
    expect([...pail.short.keys()]).toEqual([1]);
  });
});
