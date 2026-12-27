import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AnimationClip, BoxGeometry, CylinderGeometry, Group, Material, Mesh, QuaternionKeyframeTrack, Scene, SkinnedMesh } from 'three';
import { Flexoid, FlexoidConfig, handled, handlingFor, packGame, PRESETS } from '../src';
import type { GameData } from '../src';
import * as play from '../src/play';

const { PlayFigure, unpackGame } = play;

/** What a source file brings along when it runs: itself and all it imports, but for what are types only. */
function brings(entry: string): Map<string, string> {
  const root = join(__dirname, '../src'), name = (f: string) => relative(root, f).replace(/\\/g, '/'), seen = new Map<string, string>(), next: [string, string][] = [[join(root, entry), '']];
  for (let n = next.pop(); n; n = next.pop()) {
    const [file, by] = n;
    if (seen.has(name(file))) continue;
    seen.set(name(file), by);
    const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of text.matchAll(/^(?:import|export)\s(?!type\s)[^;'"]*?from '(\.[^']+)'|^import '(\.[^']+)'/gm)) {
      const at = join(dirname(file), m[1] ?? m[2]);
      next.push([[at + '.ts', join(at, 'index.ts')].find(existsSync)!, name(file)]);
    }
  }
  return seen;
}

describe('the light door', () => {
  it('brings along none of what makes a figure', () => {
    const files = brings('play.ts'), size = (of: Map<string, string>) => [...of.keys()].reduce((n, f) => n + statSync(join(__dirname, '../src', f)).size, 0);
    // (the reader of imports sees what there is to see)
    expect([...brings('index.ts').keys()]).toEqual(expect.arrayContaining(['parts/all.ts', 'props/index.ts', 'game/bake.ts', 'anim/clips.ts', 'body/head.ts']));
    expect([...files].filter(([f]) => /^(parts|props|presets|textures|real|materials|flesh|config|random|catalogue)\b|^body\/(?!muscle)|^game\/(?!data|lend|pack)|^anim\/(?!pose|limits|gait|fit|manner|reach)|^core\/(builder|prims|weld|weather|occlusion|sky)|^Flexoid/.test(f)).map(([f, by]) => `${f} by ${by}`)).toEqual([]);
    // (wounds and bandages are in it: they are put on a figure that plays)
    expect(size(files)).toBeLessThan(750_000);
    expect(size(files)).toBeLessThan(0.2 * size(brings('index.ts')));
  });

  /** All there is to see of a figure: its bones, its meshes with their shapes, what it keeps where. */
  const print = (f: Flexoid | InstanceType<typeof PlayFigure>) => {
    f.object.updateMatrixWorld(true);
    const r = (n: number) => Math.round(n * 1e5) / 1e5 + 0, out: unknown[] = [f.mouthAt.toArray(), f.beforeEye, f.level, f.levels, f.stats(), Object.keys(f.carry)];
    f.object.traverse((o) => {
      const m = o as SkinnedMesh, g = m.geometry;
      out.push([o.name, o.visible, o.parent?.name, ...o.matrixWorld.elements.map(r), g ? [g.getAttribute('position').array, g.getAttribute('color')?.array, g.index!.array, m.morphTargetInfluences?.map(r), m.isSkinnedMesh && !!m.customDepthMaterial, (m.material as Material).customProgramCacheKey()] : 0]);
    });
    return out;
  };
  const cube = () => new Mesh(new BoxGeometry(0.3, 0.2, 0.04)), rod = () => new Mesh(new CylinderGeometry(0.016, 0.016, 0.6).rotateX(Math.PI / 2));
  const FOOTMAN: FlexoidConfig = { ...PRESETS.Footman, leftHanded: true };
  const packed = (config: FlexoidConfig, clips: Parameters<typeof Flexoid.gameData>[4] = []) => packGame(Flexoid.gameData(config, [{ lod: 2, face: true }, { lod: 3, face: true }], undefined, 'all', clips));

  it('shows a build as a Flexoid does, and does with it what a Flexoid does', () => {
    const bytes = packed(FOOTMAN, ['Walk', 'DrawSword', 'SheatheSword', 'Wave']);
    const f = Flexoid.fromGameData(unpackGame(bytes)), p = PlayFigure.fromGameData(unpackGame(bytes)), both = [f, p] as const;
    const same = (what: string) => expect(print(p), what).toEqual(print(f));
    same('as it is made');
    expect(p.clipNames.sort()).toEqual(['DrawSword', 'SheatheSword', 'Walk', 'Wave']);
    expect(p.thingsOut().length).toBeGreaterThan(0);

    // a pose of the game's own, on the bones
    for (const x of both) x.bones.Head.rotation.set(0.1, 0.4, 0), x.bones.LeftUpperArm.rotation.set(0, 0, -1), x.update(1 / 60);
    same('posed');
    // things in the hands: a fist as far closed as the thing is thick, two fingers, a thing that says how it is taken, one that comes in over a moment
    const scene = both.map((x) => new Scene().add(x.object));
    for (const x of both) x.hold(rod(), 'R').hold(rod(), 'L', { fingers: 'pinch' });
    same('a rod in each hand');
    for (const x of both) x.release('L', 0.2), x.update(0.1);
    same('letting go');
    both.forEach((x, i) => {
      const box = handled(new Group().add(cube()), handlingFor('box', { size: [0.3, 0.2, 0.04] }));
      box.position.set(0.3, 1, 0.4);
      scene[i].add(box);
      x.hold(box, 'L', { ease: 0.3 });
      x.update(0.1);
    });
    expect(f.gripOf('L')).not.toBeNull();
    same('a box on its way into the hand');
    for (const x of both) x.release('L'), x.release('R');
    // the face, and a posture
    for (const x of both) {
      x.expression.blinking = x.expression.wandering = false;
      x.express('angry', { body: true });
      for (let i = 0; i < 10; i++) x.update(1 / 30);
    }
    expect((p.object.getObjectByName('game_face') as SkinnedMesh).morphTargetInfluences!.some((w) => w > 0.3)).toBe(true);
    // another level, there at once, and back
    for (const x of both) x.setLevel(1);
    expect(p.stats().triangles).toBeLessThanOrEqual(2500);
    same('further off');
    for (const x of both) x.setLevel(0), x.stop();
    same('near again');
    expect(() => p.setLevel(2)).toThrow(RangeError);
    for (const x of both) x.dispose();
  });

  it('plays the clips kept with the build: crossed over, their moments told, the sword drawn and put away', () => {
    const data = unpackGame(packed(FOOTMAN, ['Walk', 'DrawSword', 'SheatheSword']));
    const f = Flexoid.fromGameData(data), p = new PlayFigure(data), told: Record<'f' | 'p', string[]> = { f: [], p: [] };
    f.onMark = (m, clip) => told.f.push(`${clip} ${m.kind} ${m.bone}`);
    p.onMark = (m, clip) => told.p.push(`${clip} ${m.kind} ${m.bone}`);
    for (const x of [f, p]) x.expression.blinking = x.expression.wandering = false;
    const hand = 'L', sword = Object.values(p.carry).find((c) => c.holds === 'sword')!;
    for (const [clip, frames, held] of [['Walk', 20, false], ['DrawSword', 60, true], ['SheatheSword', 80, false], ['Walk', 10, false]] as const) {
      f.play(clip), p.play(clip);
      expect(p.playing).toBe(clip);
      for (let i = 0; i < frames; i++) f.update(1 / 30), p.update(1 / 30);
      expect(p.clipTime).toBeCloseTo(f.clipTime, 6);
      expect(p.holding(hand)?.name ?? null, clip).toBe(held ? 'sword' : null);
      expect(sword.node.children.length).toBe(held ? 0 : 1);
      expect(print(p), clip).toEqual(print(f));
    }
    expect(told.p.some((t) => t.startsWith('Walk step'))).toBe(true);
    expect(told.p).toEqual(told.f);
    // what the build was made without is not there, and a clip of the game's own plays by the names of the bones
    expect(() => p.play('Dance')).toThrow(/no clip "Dance"/);
    const nod = new AnimationClip('nod', 1, [new QuaternionKeyframeTrack('Head.quaternion', [0, 1], [0, 0, 0, 1, Math.sin(0.25), 0, 0, Math.cos(0.25)])]);
    p.play(nod, { loop: false, fade: 0 });
    for (let i = 0; i < 40; i++) p.update(1 / 30);
    expect(p.playing).toBe('nod');
    expect(p.bones.Head.rotation.x).toBeCloseTo(0.5, 4);
    p.stop();
    expect(p.playing).toBeNull();
    for (const x of [f, p]) x.dispose();
  });

  it('knows of the character what a finished figure has to: its style, the cane in the hand, the slate worn on the other side, the hand that is not there', () => {
    const worn = { top: 'shirt', bottom: 'jeans' };
    for (const config of [{ parts: { ...worn, aid: 'cane' } }, { style: 'cartoon', parts: worn }, { style: 'semirealistic', age: 'elder', parts: worn }, { style: 0.1, parts: worn }, { leftHanded: true, parts: { ...worn, hip: 'datapad' } }, { missing: { hand: 'L' }, parts: worn }, { missing: { hand: 'L' }, parts: { ...worn, falsehand: 'hook' } }] as FlexoidConfig[]) {
      const data = unpackGame(packGame(Flexoid.gameData(config, { lod: 3 }, undefined, 'all'))), what = JSON.stringify(config);
      const f = Flexoid.fromGameData(data), p = PlayFigure.fromGameData(data);
      expect(print(p), what).toEqual(print(f));
      expect([p.canHold('L'), p.canHold('R')], what).toEqual([f.canHold('L'), f.canHold('R')]);
      expect(p.thingsOut().map((t) => t.userData), what).toEqual(f.thingsOut().map((t) => t.userData));
      expect(data.aid, what).toBe(config.parts!.aid ? f.aid!.hand : undefined);
      if (config.parts!.aid) expect(p.bones[data.aid === 'L' ? 'LeftIndexProximal' : 'RightIndexProximal'].quaternion.w, 'closed on the handle').toBeLessThan(0.95);
      for (const x of [f, p]) x.hold(rod(), 'L');
      expect(print(p), what).toEqual(print(f));
      for (const x of [f, p]) x.dispose();
    }
  });

  it('shares a build with others of it, of either kind, and refuses one that is not whole', () => {
    const data = Flexoid.gameData({ parts: { top: 'tee', bottom: 'jeans' } }, { lod: 3 });
    const a = PlayFigure.fromGameData(data, { share: true }), b = PlayFigure.fromGameData(data, { share: true }), f = Flexoid.fromGameData(data, { share: true });
    const mesh = (x: { object: Group }) => x.object.getObjectByName('game_opaque') as SkinnedMesh;
    expect(mesh(a).geometry).toBe(mesh(b).geometry);
    expect(mesh(a).geometry).toBe(mesh(f).geometry);
    let gone = 0;
    mesh(a).geometry.addEventListener('dispose', () => gone++);
    a.dispose(), f.dispose();
    expect(gone).toBe(0);
    b.dispose();
    expect(gone).toBe(1);
    const without: GameData = { ...data, source: undefined };
    expect(() => new PlayFigure(without)).toThrow(/does not say what it was made from/);
    expect(() => new PlayFigure({ ...data, source: { ...data.source!, config: { ...data.source!.config, body: { height: 1.9 } } } })).toThrow(/another body/);
  });

  it('has the names a game goes by', () => {
    expect(play.BONE_NAMES).toContain('LeftHand');
    expect(play.FACE_NAMES).toContain('smile');
    for (const name of ['InkRenderer', 'PaintHold', 'gameMeshes', 'tintGame', 'cullFigure'] as const) expect(typeof play[name], name).toBe('function');
  });
});
