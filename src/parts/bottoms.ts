import { Ctx, Cover, registerPart } from './types';
import { band, LAYER } from './util';

/** Pelvis shell from the crotch up to the waistband. */
function seat(c: Ctx, channel: string, offset: number, rise = 0.035): number {
  const top = c.t.torso.m('belt', rise);
  c.loft(channel, 'torso', { from: 0, to: top, offset, lipEnd: 0.006, rows: 60 });
  return top;
}

/** Both trouser legs down to a point on the leg tube. `shape` adds looseness along the leg. */
function legs(c: Ctx, channel: string, to: (side: 'L' | 'R') => number, offset: number | ((k: number, theta: number) => number), lip = 0.006): void {
  c.sides((side) => c.loft(channel, c.tube('leg', side), { from: 0, to: to(side), offset, lipEnd: lip, rows: 26 }));
}

const seatCover = (c: Ctx, top: number): Cover => ({ tube: 'torso', from: 0, to: top - 0.012 });
const legCover = (c: Ctx, to: number): Cover[] => [
  { tube: 'legL', from: 0, to: to - 0.02 },
  { tube: 'legR', from: 0, to: to - 0.02 },
];

registerPart({
  id: 'briefs',
  slot: 'bottom',
  label: 'Briefs',
  channels: { main: { label: 'Fabric', color: '#3b4a6b' }, band: { label: 'Waistband', color: '#e9e6df' } },
  build(c) {
    const top = seat(c, 'main', LAYER.under, 0.0);
    band(c, 'band', 'torso', top - 0.012, top + 0.002, LAYER.under, 0.003);
    legs(c, 'main', () => c.t.legL.m('hip', 0.045), LAYER.under, 0.004);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt')), ...legCover(c, c.t.legL.m('hip', 0.045))],
});

registerPart({
  id: 'jeans',
  slot: 'bottom',
  label: 'Jeans',
  channels: { main: { label: 'Denim', color: '#3f5f8f' }, belt: { label: 'Belt', color: '#4a3524', kind: 'leather' }, buckle: { label: 'Buckle', color: '#c9b37a', kind: 'metal' } },
  build(c) {
    const top = seat(c, 'main', LAYER.bottom);
    const leg = c.t.legL;
    legs(c, 'main', () => leg.m('ankle', -0.03), (k) => LAYER.bottom + 0.004 * k);
    c.sides((side) => band(c, 'main', c.tube('leg', side), leg.m('ankle', -0.055), leg.m('ankle', -0.028), LAYER.bottom + 0.003, 0.003));
    band(c, 'belt', 'torso', top - 0.03, top - 0.004, LAYER.bottom + 0.001, 0.004);
  },
  covers: (c) => [seatCover(c, c.t.torso.m('belt', 0.035)), ...legCover(c, c.t.legL.m('ankle', -0.03))],
});
