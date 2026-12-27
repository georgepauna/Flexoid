import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import { Flexoid, PRESETS, type FlexoidConfig } from '../src';
import { packGame } from '../src/game/pack';
import type { GameOptions } from '../src/game/data';

const how: GameOptions = { lod: 3, face: true };
/** One change after another, each over what came before. */
const CHANGES: [string, (c: FlexoidConfig) => FlexoidConfig][] = [
  ['skin, hair, eyes, lips and nails in other colours', (c) => ({ ...c, colors: { skin: '#5a7387', hair: '#c9c4b8', eyes: '#3f8f5a', mouth: '#8a2b3a', nails: '#202020' } })],
  ['another cut of hair, and no hat over it', (c) => ({ ...c, parts: { ...c.parts, hat: null, hair: 'ponytail' } })],
  ['another face', (c) => ({ ...c, body: { ...c.body, noseSize: 1.3, jaw: 1.2 }, face: { brows: 'thick', lines: 'aged' } })],
  ['one piece torn, the rest worn', (c) => ({ ...c, condition: 'worn', parts: { ...c.parts, bottom: { id: 'trousers', condition: 'torn' } } })],
  ['a piece in another colour', (c) => ({ ...c, parts: { ...c.parts, bottom: { id: 'trousers', condition: 'torn', colors: { main: '#7a5a2c' } } } })],
];

describe('somebody who is changed', () => {
  for (const style of ['inked', 'faceted'] as const) it(`is who would be made anew, byte for byte: ${style}`, () => {
    const maker = Flexoid.maker(how, undefined, 'all');
    let c: FlexoidConfig = { ...PRESETS.Outlaw, style };
    maker.make(c);
    for (const [what, change] of CHANGES) {
      c = { ...change(c), style };
      expect(Buffer.compare(packGame(maker.make(c)), packGame(Flexoid.gameData(c, how, undefined, 'all'))), what).toBe(0);
    }
    maker.dispose();
  });

  it('goes on into another look, and at every level of it', () => {
    const levels: GameOptions[] = [{ lod: 3 }, { lod: 2, face: true }], maker = Flexoid.maker(levels), c = PRESETS.Outlaw;
    maker.make(c);
    expect(Buffer.compare(packGame(maker.make({ ...c, style: 'faceted' })), packGame(Flexoid.gameData({ ...c, style: 'faceted' }, levels)))).toBe(0);
  });

  it('gives the level that is seen first, and the others after it', () => {
    const levels: GameOptions[] = [{ lod: 2, face: true }, { lod: 3 }], maker = Flexoid.maker(levels), c: FlexoidConfig = { ...PRESETS.Outlaw, colors: { skin: '#5a7387' } };
    maker.make(PRESETS.Outlaw);
    expect(Buffer.compare(packGame(maker.make(c, [1])), packGame(Flexoid.gameData(c, levels[1])))).toBe(0);
    expect(Buffer.compare(packGame(maker.make(c)), packGame(Flexoid.gameData(c, levels)))).toBe(0);
    expect(Buffer.compare(packGame(maker.make(c, [1, 0])), packGame(Flexoid.gameData(c, [levels[1], levels[0]])))).toBe(0);
  });

  it('goes on in the clip as the one with other hair, and as one with another body', () => {
    const maker = Flexoid.maker([{ lod: 3, face: true }], undefined, 'all'), c = PRESETS.Outlaw, hair: FlexoidConfig = { ...c, parts: { ...c.parts, hat: null, hair: 'ponytail' } };
    const f = Flexoid.fromGameData(maker.make(c)), same = Flexoid.fromGameData(maker.make(c)), all = [f, same], where = (x: Flexoid): number[] => (x.object.updateMatrixWorld(true), x.skeleton.bones.flatMap((b) => [...b.matrixWorld.elements]));
    for (const x of all) x.play('Walk'), x.gesture('Wave'), x.express('angry'), x.update(0.4);
    f.setGameData(maker.make(hair));
    expect(where(f)).toEqual(where(same));
    for (const x of all) x.update(0.1);
    expect(where(f)).toEqual(where(same));
    expect(f.clipTime).toBe(same.clipTime);
    expect(f.toJSON().parts!.hat ?? null).toBe(null);
    f.setGameData(maker.make({ ...hair, body: { ...hair.body, height: 1.5 } }));
    // (what a C++ game's figure does by itself: the moment it was at, on the new skeleton, which stands with its arms out until then)
    f.update(0);
    expect(f.getBone('LeftHand').getWorldPosition(new Vector3()).y).toBeLessThan(f.getBone('LeftUpperArm').getWorldPosition(new Vector3()).y - 0.1);
    f.update(0.1), same.update(0.1);
    expect(f.clipTime).toBeCloseTo(same.clipTime, 9);
    expect(where(f)).not.toEqual(where(same));
  });
});
