import { type Mesh, type Object3D, type Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import '../src/node';
import { CLIP_INFO, type ClipName, Flexoid, type PropId, RESPONSES } from '../src';
import { CUT_AT, PARTS } from '../src/anim/parts';
import { clips } from '../native/test/flexoid';

// Big blows, shots and spells in three parts (src/anim/parts.ts): wound up, held back for as long as a game likes, let go; and what a game reads of a blow.

const THREE: [ClipName, ClipName, ClipName][] = Object.keys(PARTS).filter((n) => n.endsWith('Ready')).map((n) => [n, n.replace(/Ready$/, 'Hold'), n.replace(/Ready$/, n.replace(/Ready$/, 'Strike') in PARTS ? 'Strike' : 'Release')] as [ClipName, ClipName, ClipName]);
const show = (f: Flexoid, clip: ClipName, t: number): void => { f.play(clip, { fade: 0, at: Math.min(t, CLIP_INFO[clip].duration - 1e-4) }), f.update(0), f.object.updateMatrixWorld(true); };
const at = (o: Object3D): Vector3 => new Vector3().setFromMatrixPosition(o.matrixWorld);
const HANDS = ['LeftHand', 'RightHand'] as const, FEET = ['LeftFoot', 'RightFoot'] as const;

describe('blows, shots and spells in three parts', () => {
  const f = new Flexoid({}, { game: { lod: 3 } });
  const turns = (clip: ClipName, t: number): Map<string, Quaternion> => (show(f, clip, t), new Map(Object.entries(f.bones).map(([n, b]) => [n, b.quaternion.clone()])));

  it('meet in one pose, and the hold goes round without a jump', () => {
    expect(THREE.length).toBe(11);
    for (const [ready, hold, strike] of THREE) {
      const held = turns(hold, 0), feet = FEET.map((b) => at(f.bones[b]));
      expect([CLIP_INFO[ready].holds, CLIP_INFO[ready].into, CLIP_INFO[hold].loop, CLIP_INFO[strike].from], ready).toEqual([true, hold, true, hold]);
      for (const [clip, t] of [[ready, 9], [hold, 9], [strike, 0]] as [ClipName, number][]) {
        // (what hangs on a body and swings goes on swinging)
        for (const [bone, q] of turns(clip, t)) if (!/Cape|Pendant|Belt|Earring|Tail/.test(bone)) expect((q.angleTo(held.get(bone)!) * 180) / Math.PI, `${clip} at ${t}: ${bone}`).toBeLessThan(2.5);
        FEET.forEach((b, i) => expect(at(f.bones[b]).distanceTo(feet[i]), `${clip} at ${t}: ${b}`).toBeLessThan(0.02));
      }
    }
  });

  it('is alive while it is held, on feet that stay where they are', () => {
    for (const [, hold] of THREE) {
      const D = CLIP_INFO[hold].duration, all = Array.from({ length: 12 }, (_, i) => (show(f, hold, (i * D) / 12), { head: at(f.bones.Head), feet: FEET.map((b) => at(f.bones[b])) }));
      expect(Math.max(...all.map((a) => a.head.distanceTo(all[0].head))), `${hold}: the head`).toBeGreaterThan(0.012);
      for (const k of [0, 1]) expect(Math.max(...all.map((a) => a.feet[k].distanceTo(all[0].feet[k]))), `${hold}: ${FEET[k]}`).toBeLessThan(0.01);
    }
  });

  it('is told from every other by where the hands are', () => {
    const poses = THREE.map(([, hold]) => (show(f, hold, 0), HANDS.map((b) => at(f.bones[b]))));
    poses.forEach((a, i) => poses.slice(0, i).forEach((b, k) => expect(Math.max(a[0].distanceTo(b[0]), a[1].distanceTo(b[1])), `${THREE[i][1]} and ${THREE[k][1]}`).toBeGreaterThan(0.12)));
  });

  it('says when it lands, how far it gets and when the body is free again', () => {
    const told = new Map(clips().map((c) => [c.name, c]));
    for (const [name, cut] of Object.entries(CUT_AT) as [ClipName, number][]) {
      const part = told.get(`${name}${name === 'Cast' ? 'Release' : 'Strike'}`)!, whole = told.get(name)!;
      expect(part.blow.at, name).toBe(part.marks.find((m) => m.kind === 'strike' || m.kind === 'launch')!.at);
      expect(part.blow.at + cut, `${name}: the whole of it lands as much later`).toBeCloseTo(whole.blow.at, 1);
      expect([whole.blow.reach, whole.blow.by]).toEqual([part.blow.reach, part.blow.by]);
    }
    for (const [ready, , strike] of THREE) {
      const { blow, marks, seconds } = told.get(strike)!;
      expect(blow.free, `${strike}: both feet are down`).toBeGreaterThanOrEqual(Math.max(...marks.map((m) => m.at)));
      expect(blow.free, strike).toBeLessThanOrEqual(seconds);
      if (strike.startsWith('Cast')) expect(blow.at, strike).toBeLessThanOrEqual(0.25);
      expect([RESPONSES[ready].length, RESPONSES[strike as ClipName].length > 0], strike).toEqual([0, true]);
    }
    expect(told.get('Walk')!.blow.by).toBe('');
  });

  it('gets as far as it says, with the thing it was drawn with', () => {
    const who = new Flexoid({}, { game: { lod: 3 } }), v = new Vector3();
    for (const name of ['SmashStrike', 'GreatSlashStrike', 'LungeStrike', 'SpearThrustStrike', 'ShieldBashStrike', 'TackleStrike'] as const) {
      const { blow, marks } = CLIP_INFO[name], things = who.propsFor(name, { prefer: name === 'LungeStrike' ? ['sword' as PropId] : [] });
      for (const p of things) who.hold(p.object, p.hand, p.hold);
      show(who, name, marks!.find((m) => m.kind === 'strike')!.t + 0.01);
      let far = 0;
      const see = (p: Vector3): void => void (far = Math.max(far, Math.hypot(p.x, p.z)));
      for (const p of things) p.object.traverse((o) => { const a = (o as Mesh).geometry?.getAttribute('position'); for (let i = 0; a && i < a.count; i++) see(v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld)); });
      if (blow!.by === 'body') for (const b of ['RightUpperArm', 'RightLowerArm', 'RightHand'] as const) see(at(who.bones[b]));
      expect(Math.abs(far - blow!.reach), `${name}: ${far.toFixed(2)} m`).toBeLessThan(0.06);
      for (const p of things) p.object.removeFromParent();
    }
  });
});
