import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3, type Object3D } from 'three';
import '../src/node';
import { Flexoid } from '../src';
import type { ClipName } from '../src/anim/clips';
import { Watcher } from '../src/world/look';

const DEG = Math.PI / 180;
/** How far to its left a bone faces, degrees, by the way it faced at rest. */
const faces = (b: Object3D) => { const v = new Vector3(0, 0, 1).applyQuaternion(b.getWorldQuaternion(new Quaternion())); return Math.atan2(v.x, v.z) / DEG; };

describe('quiet acting', () => {
  it('waits for a minute, and sixteen moments at even gaps show no pose twice', () => {
    const f = new Flexoid({}, { game: { lod: 3 } });
    for (const c of ['StandGrave', 'SitCold'] as ClipName[]) {
      const D = f.play(c, { fade: 0 }).getClip().duration, seen: Quaternion[][] = [];
      expect(D, c).toBe(60);
      for (let i = 0; i < 16; i++) {
        f.play(c, { fade: 0, at: (i * D) / 16 }), f.update(0);
        seen.push(f.skeleton.bones.map((b) => b.quaternion.clone()));
        for (let j = 0; j < i; j++) expect(Math.max(...seen[i].map((q, k) => q.angleTo(seen[j][k]) / DEG)), `${c}: ${i} and ${j}`).toBeGreaterThan(2);
      }
    }
  });

  it('looks to a point at 60 degrees over a second, the eyes first and the chest last', () => {
    const f = new Flexoid({}, { game: { lod: 0 } }), eye = new Watcher(f), dt = 1 / 60;
    f.play('TPose', { fade: 0 }), f.update(0), f.object.updateWorldMatrix(true, true);
    const from = f.bones.Head.getWorldPosition(new Vector3()), at = from.clone().add(new Vector3(Math.sin(60 * DEG) * 3, 0, Math.cos(60 * DEG) * 3));
    f.expression.wandering = f.expression.blinking = false;
    const head0 = faces(f.bones.Head), chest0 = faces(f.bones.Chest);
    const when = { eyes: 0, neck: 0, head: 0, chest: 0 }, heads: number[] = [];
    eye.chest = 1;
    for (let i = 1; i <= 90; i++) {
      eye.turn(at, 1), f.expression.lookAt(at, false, true);
      f.update(dt), eye.update(dt), f.object.updateWorldMatrix(true, true);
      const t = i * dt, turned = faces(f.bones.Head) - head0;
      heads.push(turned);
      if (!when.eyes && f.expression.shown.look.x > 0.9) when.eyes = t;
      if (!when.neck && Math.abs(faces(f.bones.Neck)) > 3) when.neck = t;
      if (!when.head && turned > 6) when.head = t;
      if (!when.chest && faces(f.bones.Chest) - chest0 > 1.5) when.chest = t;
    }
    expect(when.eyes).toBeGreaterThan(0), expect(when.eyes).toBeLessThan(when.head);
    expect(when.neck).toBeGreaterThan(0), expect(when.head).toBeLessThan(when.chest);
    // half way at about half the time, and there at the end of it, to stay
    expect(heads[29]).toBeGreaterThan(8), expect(heads[29]).toBeLessThan(45);
    expect(heads[59]).toBeGreaterThan(56), expect(heads[59]).toBeLessThan(64);
    expect(Math.abs(heads[89] - heads[59])).toBeLessThan(1);
    // no jerk: nowhere more than twice the way in a frame that an even turn would go
    heads.forEach((h, i) => i && expect(h - heads[i - 1], `at ${i}`).toBeLessThan(3));
    // and back, in its own time
    for (let i = 0; i < 60; i++) eye.turn(null, 1), f.expression.lookAt(null), f.update(dt), eye.update(dt);
    f.object.updateWorldMatrix(true, true);
    expect(Math.abs(faces(f.bones.Head) - head0)).toBeLessThan(0.5);
  });

  // (the lids go down with eyes that look down, and those take their own time)
  it('wears grief that comes over four seconds, the same at any pace, and two faces at once', () => {
    const made = (faces: { face: 'grief' | 'angry'; amount?: number }[], over: number, fps: number, secs: number) => {
      const f = new Flexoid({ seed: 1 } as never, { game: { lod: 0 } }), e = f.expression;
      e.wandering = e.blinking = false, e.wear(faces as never, over);
      for (let i = 0; i < Math.round(secs * fps); i++) f.update(1 / fps);
      return { ...e.shown.shapes } as Record<string, number>;
    };
    const whole = made([{ face: 'grief' }], 0, 30, 6), half = made([{ face: 'grief' }], 4, 30, 2), done = made([{ face: 'grief' }], 4, 30, 4), fast = made([{ face: 'grief' }], 4, 120, 2);
    const most = Object.keys(whole).reduce((a, b) => (whole[b] > whole[a] ? b : a));
    expect(whole[most]).toBeGreaterThan(0.4);
    expect(half[most] / whole[most]).toBeCloseTo(0.5, 2);
    for (const k of Object.keys(whole)) expect(done[k], k).toBeCloseTo(whole[k], 3), expect(half[k], k).toBeCloseTo(fast[k], /^blink|^look/.test(k) ? 2 : 4);
    const anger = made([{ face: 'angry' }], 0, 30, 6), both = made([{ face: 'grief', amount: 0.5 }, { face: 'angry', amount: 0.5 }], 0, 30, 6);
    for (const k of ['browSad', 'browDown', 'frown', 'press']) expect(both[k], k).toBeCloseTo((whole[k] + anger[k]) / 2, 2);
  });
});
