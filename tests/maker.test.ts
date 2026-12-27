import { describe, expect, it } from 'vitest';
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
});
