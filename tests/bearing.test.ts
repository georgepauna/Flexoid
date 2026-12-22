import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import '../src/node';
import { BEARING_NAMES, BEARINGS, BODY_LANGUAGE, FACE_NAMES, Flexoid, ONSET_LENGTH, POSTURE, turnHead, withinLimits } from '../src/index';

const TRUNK = ['Spine', 'Chest', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder', 'LeftUpperArm', 'RightUpperArm'] as const;
const standing = (): Flexoid => {
  const f = new Flexoid({}, { faceResolution: 64 });
  f.play('Idle', { fade: 0 });
  f.update(0);
  f.object.updateMatrixWorld(true);
  return f;
};
const turns = (f: Flexoid) => TRUNK.map((n) => f.getBone(n).quaternion.clone());
const apart = (a: Quaternion[], b: Quaternion[]) => Math.max(...a.map((q, i) => (q.angleTo(b[i]) * 180) / Math.PI));
const run = (f: Flexoid, seconds: number, each?: () => void) => {
  for (let i = 0; i < Math.round(seconds * 30); i++) f.update(1 / 30), each?.();
};

describe('body language', () => {
  it('says what the body does with every expression: a bearing there is, and how much of it', () => {
    for (const name of BEARING_NAMES) for (const part of Object.keys(BEARINGS[name])) expect(POSTURE, name).toContain(part);
    expect(BEARINGS.easy).toEqual({});
    for (const name of FACE_NAMES) {
      const row = BODY_LANGUAGE[name];
      expect(BEARING_NAMES, name).toContain(row.as);
      expect(row.much ?? 1, name).toBeGreaterThan(0);
      expect(row.much ?? 1, name).toBeLessThanOrEqual(1);
    }
    expect(BODY_LANGUAGE.neutral.as).toBe('easy');
    // every bearing is some expression's
    const used = new Set(FACE_NAMES.map((n) => BODY_LANGUAGE[n].as));
    for (const name of BEARING_NAMES) expect(used.has(name), name).toBe(true);
  });

  it('is off until asked for, takes up what goes with the face, and gives the body back to the clip', () => {
    const f = standing(), plain = standing();
    f.express('ashamed');
    run(f, 1);
    run(plain, 1);
    expect(apart(turns(f), turns(plain)), 'a face alone leaves the body alone').toBeLessThan(1e-3);
    f.express('ashamed', { body: true });
    run(f, 2);
    run(plain, 2);
    expect(f.bearing.shown.nod).toBeCloseTo(BEARINGS.bowed.nod, 0);
    expect(apart(turns(f), turns(plain))).toBeGreaterThan(5);
    // the head is down: its top is further forward than the clip has it
    const top = (g: Flexoid) => new Vector3(0, 1, 0).applyQuaternion(g.getBone('Head').getWorldQuaternion(new Quaternion()));
    expect(top(f).z - top(plain).z).toBeGreaterThan(0.2);
    // half of the expression, half of the bearing; and more of the body for one who is loud with it
    f.express('ashamed', { amount: 0.5, body: true });
    run(f, 2);
    expect(f.bearing.shown.nod).toBeCloseTo(0.5 * BEARINGS.bowed.nod, 0);
    f.express('ashamed', { body: 1.5 });
    run(f, 2);
    expect(f.bearing.shown.nod).toBeCloseTo(1.5 * BEARINGS.bowed.nod, 0);
    // let go: it eases off, and the bones are the clip's again
    f.express(null);
    run(f, 0.2);
    run(plain, 8.2);
    expect(Math.abs(f.bearing.shown.nod), 'not at once').toBeGreaterThan(2);
    run(f, 4);
    expect(apart(turns(f), turns(plain))).toBeLessThan(1e-3);
    expect(f.bearing.shown.nod).toBeCloseTo(0, 3);
    f.dispose();
    plain.dispose();
  });

  it('keeps every bearing and every motion within what a body bends, on either side', () => {
    const f = standing(), b = f.bearing;
    for (const side of ['L', 'R'] as const)
      for (const name of BEARING_NAMES) {
        f.expression.side = side;
        b.as = name;
        b.settle(f.expression);
        expect(withinLimits(f), `${name} ${side}`).toEqual([]);
      }
    b.as = null;
    // a head to its own side: to the left of a left face, to the right of a right one
    const lean = (side: 'L' | 'R') => {
      f.expression.side = side;
      b.as = 'cocked';
      b.settle(f.expression);
      f.object.updateMatrixWorld(true);
      return new Vector3(0, 1, 0).applyQuaternion(f.getBone('Head').getWorldQuaternion(new Quaternion())).x;
    };
    const left = lean('L'), right = lean('R');
    expect(left).toBeGreaterThan(0.1);
    expect(right).toBeLessThan(-0.1);
    b.as = null;
    f.expression.side = 'L';
    // the motions, as they go: nothing out of range, nothing that is not a number
    b.follow = true;
    for (const name of ['terror', 'laugh', 'sob', 'cold', 'dizzy', 'breath', 'startled', 'resigned', 'indignant', 'greet'] as const) {
      f.expression.face = name;
      let moved = 0, last = { ...b.shown };
      run(f, 3, () => {
        for (const part of POSTURE) expect(Number.isFinite(b.shown[part]), `${name}: ${part}`).toBe(true);
        expect(withinLimits(f), name).toEqual([]);
        moved += POSTURE.reduce((sum, part) => sum + Math.abs(b.shown[part] - last[part]), 0);
        last = { ...b.shown };
      });
      expect(moved, `${name} moves`).toBeGreaterThan(5);
    }
    // a motion made once is over when it is over, and no motion at all where none is wanted
    f.expression.face = 'greet';
    run(f, ONSET_LENGTH.nod + 3);
    const still = { ...b.shown };
    run(f, 0.5);
    for (const part of POSTURE) expect(b.shown[part], part).toBeCloseTo(still[part], 2);
    b.moving = false;
    f.expression.face = 'terror';
    run(f, 4);
    const held = { ...b.shown };
    run(f, 0.3);
    for (const part of POSTURE) expect(b.shown[part], part).toBeCloseTo(held[part], 2);
    f.dispose();
  });

  it('sits under what a scene lays on the same bones, and both come off', () => {
    const f = standing(), plain = standing();
    f.bearing.as = 'slump';
    const frame = (yaw: number) => {
      f.update(1 / 30);
      plain.update(1 / 30);
      turnHead(f, f.object, yaw);
      turnHead(plain, plain.object, yaw);
    };
    for (let i = 0; i < 60; i++) frame(25);
    // the head is turned as far as it was sent, over the slump and not in its place
    const ahead = (g: Flexoid) => new Vector3(0, 0, 1).applyQuaternion(g.getBone('Head').getWorldQuaternion(new Quaternion()));
    expect(ahead(f).x).toBeGreaterThan(0.25);
    expect(ahead(f).y, 'and still hangs').toBeLessThan(ahead(plain).y - 0.2);
    expect(f.bearing.shown.nod).toBeCloseTo(BEARINGS.slump.nod, 1);
    // the turn taken off, the slump is as it was; the slump taken off, the clip
    for (let i = 0; i < 30; i++) frame(0);
    // (as the clip has it: somebody idle looks about)
    expect(Math.abs(ahead(f).x - ahead(plain).x)).toBeLessThan(0.08);
    f.bearing.as = null;
    for (let i = 0; i < 150; i++) frame(0);
    expect(apart(turns(f), turns(plain))).toBeLessThan(1e-3);
    f.dispose();
    plain.dispose();
  });
});
