import '../src/node';
import { Quaternion } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { clips, Figure, make, type Mark } from '../native/test/flexoid';
import { Cast, Flexoid } from '../src';
import { CLIP_INFO, type ClipName } from '../src/anim/clips';

// What a game whose rules decide when a blow lands asks of the figure that shows it: the moments of a clip before it is
// played, and a clip whose speed changes while it plays (native/include/flexoid.h, and here what it is in TypeScript).

const DT = 1 / 60;
let kept: Uint8Array;
beforeAll(() => { kept = make('{}', { levels: [3], clips: ['Idle', 'Run', 'Attack', 'Throw'] }).kept; }, 60000);
const figure = (): Figure => new Figure(kept, 5);
/** Steps until a mark of that kind comes back, or `most` have gone; what came, and how many steps it took. */
const until = (f: Figure, kind: string, most = 600): { marks: Mark[]; steps: number } => {
  const marks: Mark[] = [];
  for (let i = 1; i <= most; i++) if (marks.push(...f.update(DT)), marks.some((m) => m.kind === kind)) return { marks, steps: i };
  return { marks, steps: most };
};
const all = (f: Figure, steps: number): Mark[] => Array.from({ length: steps }, () => f.update(DT)).flat();

describe('what a clip says beforehand', () => {
  const of = Object.fromEntries(clips().map((c) => [c.name, c]));
  it('lists its moments with their times', () => {
    expect(of.Attack.marks.filter((m) => m.kind === 'strike')).toEqual([{ kind: 'strike', bone: 'RightHand', at: 0.54 }]);
    expect(of.Attack.marks.filter((m) => m.kind === 'step')).toHaveLength(4);
    for (const c of clips()) expect(c.marks, c.name).toEqual((CLIP_INFO[c.name as ClipName].marks ?? []).map((m) => ({ kind: m.kind, bone: m.bone, at: m.t })));
  });
  it('says what goes before and after it, and what is laid over a gait', () => {
    expect([of.Parry.from, of.Parry.into, of.Knockdown.holds, of.Throw.gesture, of.Attack.gesture]).toEqual(['Guard', 'Guard', true, 'both', '']);
    for (const c of clips()) for (const next of [c.from, c.into]) if (next) expect(of[next], `${c.name} and ${next}`).toBeDefined();
  });
});

describe('what goes before and after a clip', () => {
  // what hangs, the fingers and the bones that follow the others are where they come to by themselves
  const FOLLOWS = /Hair|Cape|Coat|Skirt|Lap|Hem|Bend|Fall|Drape|Tail|Finger|Thumb|Index|Middle|Ring|Little|Grip|Pend|Earr|Belt|Deltoid|Twist|Gear|Shoulder$/;
  // degrees that are known to be more: the hand behind the body at the belt, the gun still settling, the load still coming to rest
  const MORE: { [clip: string]: number } = { ViewShellIn: 21, ViewShellOut: 24, ViewRack: 13, Lift: 17 };
  const f = new Flexoid({});
  /** How a clip has the bones at its first moment or its last. */
  const pose = (name: ClipName, last: boolean): Map<string, Quaternion> => new Map(f.getClip(name).tracks.flatMap((t) => {
    const bone = t.name.slice(0, t.name.lastIndexOf('.')), at = last ? t.values.length - 4 : 0;
    return t.name.endsWith('.quaternion') && !FOLLOWS.test(bone) ? [[bone, new Quaternion().fromArray(t.values, at)] as const] : [];
  }));
  const names = (Object.keys(CLIP_INFO) as ClipName[]).filter((n) => CLIP_INFO[n].from || CLIP_INFO[n].into);
  it('is a pose the two have in common', () => {
    expect(names.length).toBeGreaterThan(70);
    for (const n of names) {
      const { from, into, ends } = CLIP_INFO[n];
      for (const [other, last] of [[from, false], [into, true]] as [ClipName | undefined, boolean][]) {
        // (one that ends somewhere else than it began, in the water or on a horse, is there by the way the figure is moved as well)
        if (!other || (last && ends)) continue;
        const a = pose(n, last), b = pose(other, !!CLIP_INFO[other].holds);
        for (const [bone, q] of a) if (b.has(bone)) expect((q.angleTo(b.get(bone)!) * 180) / Math.PI, `${n} and ${other}: ${bone}`).toBeLessThan(MORE[n] ?? 7.5);
      }
    }
  }, 60000);
  it('has a performer who strikes out of a stance of their own go back to that', () => {
    const cast = new Cast(), a = cast.add(new Flexoid({}));
    const after = (name: ClipName): string | null => { a.play(name); for (let i = 0; i < 240; i++) cast.update(DT); return a.flexoid.playing; };
    a.stand('Idle');
    expect([after('Punch'), after('Parry')]).toEqual(['Idle', 'Idle']);
    expect([after('DrawSword'), after('DropProne')]).toEqual(['Guard', 'AimProne']);
  });
  it('has a performer wait with a clip that is told to', () => {
    const cast = new Cast(), a = cast.add(new Flexoid({}));
    let over = false;
    a.play('Attack', { then: () => (over = true) });
    a.flexoid.pause(0.4);
    const go = (n: number): void => { for (let i = 0; i < n; i++) cast.update(DT); };
    go(180);
    expect([over, a.flexoid.playing, a.flexoid.staying]).toEqual([false, 'Attack', true]);
    a.flexoid.resume(), go(180);
    expect(over).toBe(true);
  });
});

describe('a clip whose speed changes while it plays', () => {
  it('changes it at the blow, without a jump and without a second blow', () => {
    const f = figure(), long = f.play('Attack', { speed: 0.5, fade: 0 }), { marks, steps } = until(f, 'strike');
    const blow = marks.find((m) => m.kind === 'strike')!, t = f.time();
    expect(blow.at).toBe(0.54);
    expect(Math.abs(steps * DT - 0.54 / 0.5)).toBeLessThan(DT + 1e-6);
    expect(f.pace(2)).toBe(true);
    expect(f.time()).toBe(t);
    // the rest of it takes half as long as it was drawn for
    let n = 0, more: Mark[] = [];
    while (f.time() < long && n < 600) (more = more.concat(f.update(DT))), n++;
    expect(more.filter((m) => m.kind === 'strike')).toEqual([]);
    expect(Math.abs(n * DT - (long - t) / 2)).toBeLessThan(DT + 1e-6);
  });
  it('tells the same time of a mark at any speed', () => {
    for (const speed of [0.3, 1, 3]) { const f = figure(); f.play('Attack', { speed }); expect(until(f, 'strike').marks.at(-1), `${speed}`).toMatchObject({ kind: 'strike', at: 0.54 }); }
  });
  it('waits in the wind-up as long as it is told, and strikes when it goes on', () => {
    // (steps too long to meet the moment: it stays there and not beyond, whatever the frame rate)
    for (const dt of [1 / 144, 1 / 60, 1 / 13]) {
      const f = figure();
      f.play('Attack', { fade: 0 });
      expect(f.pause(0.5)).toBe(true);
      const before: Mark[] = [];
      for (let t = 0; t < 1; t += dt) before.push(...f.update(dt));
      expect(f.time()).toBe(0.5);
      expect(before.map((m) => m.kind)).not.toContain('strike');
      const still = f.pose();
      for (let i = 0; i < 30; i++) expect(f.update(dt)).toEqual([]);
      const { bones, eye, hips } = f.pose();
      expect({ bones, eye, hips }).toEqual({ bones: still.bones, eye: still.eye, hips: still.hips });
      expect(f.resume()).toBe(true);
      expect(f.resume()).toBe(false);
      const after: Mark[] = [];
      for (let t = 0; t < 1; t += dt) after.push(...f.update(dt));
      expect(after.filter((m) => m.kind === 'strike')).toHaveLength(1);
    }
  });
  it('stays where it is when that moment has gone by, and a gait comes round to it', () => {
    const f = figure();
    f.play('Attack', { fade: 0 }), all(f, 60);
    const t = f.time();
    f.pause(0.5), all(f, 5);
    expect(f.time()).toBe(t);
    f.play('Run', { fade: 0 });
    all(f, 20), f.pause(0.05), all(f, 90);
    expect(f.time()).toBe(0.05);
    f.resume(), all(f, 1);
    expect(f.time()).toBeCloseTo(0.05 + DT, 6);
  });
  it('is over with the next clip, and has nothing to do where none plays', () => {
    const f = figure();
    expect([f.pace(2), f.pause(), f.resume(), f.paceGesture(2)]).toEqual([false, false, false, false]);
    f.play('Attack'), f.pause(0.2), all(f, 30), f.play('Idle'), all(f, 30);
    expect(f.time()).toBeCloseTo(30 * DT, 6);
    for (const bad of [-1, NaN, Infinity]) expect(() => f.pace(bad)).toThrow(/speed of 0 or more/);
  });
});

describe('a gesture whose speed changes while it plays', () => {
  it('waits right before its mark and tells it once', () => {
    for (const dt of [1 / 144, 1 / 60, 1 / 13]) {
      const f = figure(), go = (s: number): Mark[] => { const out: Mark[] = []; for (let t = 0; t < s; t += dt) out.push(...f.update(dt)); return out.filter((m) => m.kind === 'launch'); };
      f.play('Run'), f.gesture('Throw', { hold: 0.57 });
      expect(go(1.5)).toEqual([]);
      f.letGo();
      expect(go(1.5)).toEqual([{ kind: 'launch', bone: 'RightHand', clip: 'Throw', at: 0.58 }]);
    }
  });
  it('goes on at another speed, over a gait that keeps its own', () => {
    const f = figure();
    f.play('Run'), f.gesture('Throw', { speed: 0.5 }), all(f, 30);
    const t = f.time();
    expect(f.paceGesture(4)).toBe(true);
    // (0.25 s into it: a third of a second to go, at four times the speed)
    expect(until(f, 'launch').steps * DT).toBeLessThan(0.33 / 4 + 2 * DT);
    expect(f.paceGesture(1, 'head')).toBe(false);
    expect(f.time()).toBeGreaterThan(t);
  });
});
