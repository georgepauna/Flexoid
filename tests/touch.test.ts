import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import '../src/node';
import { BODY_SPOTS, bodySpot, type BodySpotName, CLIP_INFO, type ClipName, Flexoid, mirrorSpot, partners, RESPONSES, spotOf, Toucher, TOUCHES } from '../src';

// The hands of one flexoid on another (src/world/touch.ts).

const person = (height: number): Flexoid => new Flexoid({ body: { height } }, { game: { lod: 3 } });
/** The second one where the clip of the first has it stand, or the other way round when both are mirrored. */
const beside = (b: Flexoid, one: ClipName, two: ClipName, mirror = false): void => {
  const w = partners(one).find((o) => o.clip === two)!, s = mirror ? -1 : 1;
  b.object.position.set(s * w.left, 0, w.ahead), (b.object.rotation.y = (s * w.yaw * Math.PI) / 180);
};
const spot = (f: Flexoid, name: BodySpotName, side: 'L' | 'R' = 'L'): Vector3 => (f.object.updateMatrixWorld(true), bodySpot(f, spotOf(name, side, f.rig)));
const grip = (f: Flexoid, hand: 'L' | 'R'): Vector3 => (f.object.updateMatrixWorld(true), f.grips[hand].getWorldPosition(new Vector3()));
/** Which way the palm of a hand faces. */
const palm = (f: Flexoid, hand: 'L' | 'R'): Vector3 => (f.object.updateMatrixWorld(true), new Vector3(0, -1, 0).transformDirection(f.getBone(hand === 'L' ? 'LeftHand' : 'RightHand').matrixWorld));
const SMALL = person(1.6), USUAL = person(1.75), TALL = person(1.9);

describe('hands on another', () => {
  it('finds the same spot on every body, on the left and on the right', () => {
    for (const f of [SMALL, TALL]) {
      f.play('TPose', { fade: 0 }), f.object.position.set(0, 0, 0), f.object.rotation.set(0, 0, 0), f.update(0);
      const k = f.rig.K;
      for (const name of Object.keys(BODY_SPOTS) as BodySpotName[]) {
        const l = spot(f, name, 'L'), r = spot(f, name, 'R');
        expect(new Vector3(-r.x, r.y, r.z).distanceTo(l), name).toBeLessThan(0.02 * k);
        expect(mirrorSpot(mirrorSpot(BODY_SPOTS[name], f.rig), f.rig), name).toEqual({ round: 0, ...BODY_SPOTS[name], ...(BODY_SPOTS[name].on === 'gripL' ? { round: undefined } : {}) });
      }
      const high = (['shin', 'thigh', 'belly', 'chest', 'cheek', 'head'] as const).map((n) => spot(f, n).y);
      expect(high).toEqual([...high].sort((a, b) => a - b));
      expect(spot(f, 'chest').z).toBeGreaterThan(0.05), expect(spot(f, 'back').z).toBeLessThan(-0.05);
    }
    expect(() => spotOf('elbow' as BodySpotName, 'L', USUAL.rig)).toThrow('no spot "elbow"');
  });

  it('lays them there in the clips for two, however tall either is', () => {
    const pairs = Object.entries(TOUCHES).flatMap(([one, others]) => Object.keys(others!).map((two) => [one, two] as [ClipName, ClipName]));
    expect(pairs.map(([one, two]) => `${one} ${two}`)).toEqual(['HelpUpGive HelpUpTake', 'HelpUpGive HelpUpTakeFront', 'HelpUpGive HelpUpTakeSide', 'ReviveGive ReviveTake', 'Drag Dragged', 'BindHands YieldBound', 'Take Give', 'Handshake Handshake', 'HighFive HighFive', 'Cuff Cuffed']);
    for (const [a, b] of [[SMALL, TALL], [TALL, SMALL]]) for (const [one, two] of pairs) for (const mirror of [false, true]) {
      const t = new Toucher(a, b);
      a.object.position.set(0, 0, 0), a.object.rotation.set(0, 0, 0), beside(b, one, two, mirror);
      a.play(one, { fade: 0, mirror }), b.play(two, { fade: 0, mirror, at: Math.max(0, -partners(one).find((o) => o.clip === two)!.after) });
      let on = 0;
      for (let s = 0; s < CLIP_INFO[one].duration; s += 0.1) {
        b.update(s ? 0.1 : 0), a.update(s ? 0.1 : 0), t.update();
        for (const h of ['L', 'R'] as const) (on += t.short[h] > 0 ? 1 : 0), expect(t.short[h], `${one} on ${two}${mirror ? ' mirrored' : ''}, ${h} at ${s.toFixed(1)}`).toBeLessThan(0.055);
      }
      expect(on, `${one} on ${two}`).toBeGreaterThan(one === 'HighFive' ? 1 : 4);
      t.release();
    }
  }, 60000);

  it.each([['two grown-ups', USUAL, SMALL, 0.6], ['a small one and a tall one', SMALL, TALL, 0.5], ['a tall one and a child', TALL, person(1.2), 0.55], ['a grown-up and a small child', person(1.65), person(1.1), 0.5]] as const)('keeps two hand in hand while they walk: %s', (_, a, b, gap) => {
    const t = new Toucher(a, b).hold('R', spotOf('hand', 'L', b.rig));
    a.object.rotation.set(0, 0, 0), b.object.rotation.set(0, 0, 0);
    a.play('Walk', { fade: 0 }), b.play('Walk', { fade: 0, at: 0.4 });
    const last = new Quaternion();
    for (let i = 0; i < 90; i++) {
      a.object.position.set(0, 0, i / 25), b.object.position.set(-gap, 0, i / 25);
      b.update(1 / 30), a.update(1 / 30), t.update();
      // palm to palm: the two are where each has the other, and face each other; what is between them is the fingers of both
      expect(t.short.R, `at ${i}`).toBeLessThan(0.01);
      expect(grip(a, 'R').distanceTo(grip(b, 'L')), `at ${i}`).toBeLessThan(0.05);
      expect(palm(a, 'R').dot(palm(b, 'L')), `at ${i}`).toBeLessThan(-0.7);
      // and the hold is a quiet one: no hand turns over in it as the arms swing
      const now = a.getBone('RightHand').getWorldQuaternion(new Quaternion());
      if (i) expect((now.angleTo(last) * 180) / Math.PI, `at ${i}`).toBeLessThan(15);
      last.copy(now);
    }
    // let go, the hand is the clip's again
    t.letGo('R'), b.update(0), a.update(0), t.update();
    const free = [grip(a, 'R'), grip(b, 'L')];
    t.release(), b.play('Walk', { fade: 0, at: b.clipTime }), a.play('Walk', { fade: 0, at: a.clipTime }), b.update(0), a.update(0);
    [grip(a, 'R'), grip(b, 'L')].forEach((v, i) => expect(v.distanceTo(free[i])).toBeLessThan(1e-4));
    expect(t.short).toEqual({ L: 0, R: 0 });
    t.release();
  });

  it('comes and goes by its weight, and leaves alone who is too far off', () => {
    const a = USUAL, b = TALL, t = new Toucher(a, b), to = spotOf('shoulder', 'R', b.rig);
    a.object.position.set(0, 0, 0), a.object.rotation.set(0, 0, 0), b.object.position.set(0, 0, 0.5), b.object.rotation.set(0, Math.PI, 0);
    a.play('Idle', { fade: 0 }), b.play('Idle', { fade: 0 }), b.update(0);
    const off = [0, 0.5, 1].map((w) => (a.update(0), t.hold('L', to, w).update(), grip(a, 'L').distanceTo(bodySpot(b, to))));
    expect(off[0]).toBeGreaterThan(0.3), expect(off[1]).toBeLessThan(off[0] * 0.8), expect(off[2]).toBeLessThan(0.045), expect(t.short.L).toBeLessThan(0.01);
    t.release();
    // a clip for two whose two stand metres apart: the hands do what the clip has them do
    a.play('Drag', { fade: 0 }), b.play('Dragged', { fade: 0 }), b.object.position.set(0, 0, -3), b.update(0), a.update(0);
    const own = grip(a, 'L');
    t.update();
    expect(grip(a, 'L').distanceTo(own)).toBeLessThan(1e-6);
    t.release();
  });

  it('lays the palm on the skin, and holds the hand of one who lies still', () => {
    const a = USUAL, b = SMALL, off = new Vector3(), t = new Toucher(a, b);
    a.object.position.set(0, 0, 0), a.object.rotation.set(0, 0, 0), b.object.position.set(0.1, 0, 0.45), b.object.rotation.set(0, Math.PI, 0);
    a.play('Idle', { fade: 0 }), b.play('Idle', { fade: 0 }), b.update(0);
    for (const name of ['forehead', 'cheek', 'shoulder', 'chest', 'upperArm'] as const) {
      const to = spotOf(name, 'R', b.rig);
      a.update(0), t.hold('L', to).update();
      b.object.updateMatrixWorld(true), bodySpot(b, to, new Vector3(), off);
      expect(palm(a, 'L').dot(off), name).toBeLessThan(-0.6), expect(t.short.L, name).toBeLessThan(0.02);
    }
    // the hand of one who lies in a bed: it is not lifted, and is the clip's to the last finger
    a.play('Kneel', { fade: 0 }), b.play('Lie', { fade: 0 }), a.object.position.set(0.6, 0, -0.1), a.object.rotation.set(0, -Math.PI / 2, 0), b.object.position.set(0, 0.45, 0), b.object.rotation.set(0, 0, 0), b.update(0), a.update(0);
    const still = grip(b, 'L');
    t.letGo('L').hold('R', spotOf('hand', 'L', b.rig), 1, b, 0).update();
    expect(grip(b, 'L').distanceTo(still)).toBeLessThan(1e-9), expect(t.short.R).toBeLessThan(0.03);
    expect(grip(a, 'R').distanceTo(still)).toBeLessThan(0.06);
    t.release();
  });

  it('says of every clip for two where the second stands and when they begin, from either side', () => {
    const say = (one: ClipName, two: ClipName) => partners(one).find((p) => p.clip === two);
    expect(say('Give', 'Take')).toEqual({ clip: 'Take', left: 0, ahead: 0.95, yaw: 180, after: expect.closeTo(0.6, 6) });
    expect(say('Take', 'Give')).toEqual({ clip: 'Give', left: 0, ahead: 0.95, yaw: 180, after: expect.closeTo(-0.6, 6) });
    expect(say('HelpUpGive', 'HelpUpTake')).toEqual({ clip: 'HelpUpTake', left: 0.14, ahead: 0.68, yaw: 90, after: 0 });
    expect(partners('Idle')).toEqual([]);
    for (const one of Object.keys(CLIP_INFO) as ClipName[]) {
      for (const r of RESPONSES[one]) if (r.as === 'join') expect(say(one, r.clip)?.after, `${one} ${r.clip}`).toBe(r.after);
      for (const p of partners(one)) if (!CLIP_INFO[one].with || RESPONSES[one].some((r) => r.as === 'join')) expect(say(p.clip, one)?.after, `${p.clip} ${one}`).toBeCloseTo(p.clip === one ? p.after : -p.after, 9);
    }
  });
});
