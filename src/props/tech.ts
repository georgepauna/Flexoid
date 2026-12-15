import { Matrix4, Vector3 } from 'three';
import { DEG } from '../core/math';
import { ball, box, cyl, xf } from '../core/prims';
import { reg } from './base';
import { SYRINGE } from './study';
import { filed } from '../parts/worlds';

// Machines for the hand, of now and of later.

reg({
  id: 'phone',
  label: 'Phone',
  about: 'A slab of a phone, 14.5 cm long: it lies along the fingers of the hand, flat to the palm, its screen away from it. At the ear in `Phone`; out of a pocket with `PocketTake`.',
  kind: 'device',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Case', color: '#2b2e33', kind: 'plastic' }, screen: { label: 'Screen', color: '#5d7f96', kind: 'glass' }, trim: { label: 'Buttons & lens', color: '#8d9399', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, worn }) {
    // (as a sheet lies: thin along the grip's X, its length along the fingers)
    const lie = new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)).setPosition(0.004, 0, 0.022);
    box(m('main'), lie, [0.07, 0.145, 0.009], sk);
    box(m('screen'), lie.clone().multiply(xf([0, 0.002, 0.0042])), [0.062, 0.128, 0.0012], sk);
    // a crack across a screen that was dropped
    if (worn >= 2) box(m('trim'), lie.clone().multiply(xf([0.004, 0.02, 0.0046], [0, 0, 0.9])), [0.05, 0.0012, 0.0012], sk);
    box(m('trim'), lie.clone().multiply(xf([0.0355, 0.03, 0])), [0.002, 0.022, 0.004], sk);
    cyl(m('trim'), lie.clone().multiply(xf([-0.02, 0.055, -0.0048], [Math.PI / 2, 0, 0])), 0.0065, 0.0065, 0.002, sk, 8);
  },
});

reg({
  id: 'keycard',
  label: 'Key card',
  about: 'A pass card with a stripe and a chip, between thumb and forefinger by one end as the `coin` is, its faces to the two fingers. `Swipe`, `Give`, `Take`.',
  kind: 'token',
  ...filed('modern scifi'),
  channels: { main: { label: 'Card', color: '#e9edf0', kind: 'plastic' }, paint: { label: 'Stripe', color: '#2f6fb0', kind: 'plastic' }, trim: { label: 'Chip', color: '#c9a03c', kind: 'metal' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    const at = xf([0, 0.018, 0.012], [worn >= 3 ? 0.06 : 0, 0, 0]);
    box(m('main'), at, [0.0014, 0.054, 0.086], sk);
    for (const s of [-1, 1]) box(m('paint'), at.clone().multiply(xf([s * 0.0006, 0.016, 0])), [0.0008, 0.012, 0.086], sk);
    box(m('trim'), at.clone().multiply(xf([0.0008, -0.008, 0.022])), [0.0008, 0.011, 0.013], sk);
  },
});

reg({
  id: 'datachip',
  label: 'Data chip',
  about: 'A small slab of memory with a row of contacts and a light, between thumb and forefinger as the `coin` is: what a courier is paid to carry. `Give`, `Take`.',
  kind: 'token',
  ...filed('scifi wasteland'),
  channels: { main: { label: 'Chip', color: '#2b2e33', kind: 'plastic' }, trim: { label: 'Contacts', color: '#c9a03c', kind: 'metal' }, glow: { label: 'Light', color: '#45d6ff', kind: 'glow' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    const at = xf([0, 0.008, 0.006]);
    box(m('main'), at, [0.0042, 0.03, 0.044], sk);
    box(m('main'), at.clone().multiply(xf([0, 0, -0.016])), [0.006, 0.032, 0.012], sk);
    for (let i = 0; i < 4; i++) box(m('trim'), at.clone().multiply(xf([0, -0.009 + i * 0.006, 0.0205])), [0.0046, 0.0036, 0.004], sk);
    if (worn < 3) box(m('glow'), at.clone().multiply(xf([0, 0.009, -0.016])), [0.0064, 0.005, 0.005], sk);
  },
});

reg({
  id: 'radio',
  label: 'Radio handset',
  about: 'A two-way radio: a thick handset with a stub of an aerial, a speaker grille, a knob and a talk key on its side, lying along the fingers as the `phone` does. At the ear and the mouth in `Phone`; handed over with `Give`.',
  kind: 'device',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Case', color: '#2e3338', kind: 'plastic' }, trim: { label: 'Grille & knobs', color: '#8d9399', kind: 'metal' }, glow: { label: 'Light', color: '#ff5a3a', kind: 'glow' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)).setPosition(0.013, 0, 0.018);
    box(m('main'), lie, [0.058, 0.118, 0.028], sk);
    // the aerial and a knob on its top, the grille on its face, the key on its side, a light (out on a torn one)
    cyl(m('main'), lie.clone().multiply(xf([-0.018, 0.1, 0])), 0.0055, 0.0065, 0.085, sk, 6);
    cyl(m('trim'), lie.clone().multiply(xf([0.016, 0.068, 0])), 0.008, 0.008, 0.018, sk, 7);
    for (let i = 0; i < 4; i++) box(m('trim'), lie.clone().multiply(xf([0, 0.03 - i * 0.012, 0.0145])), [0.04, 0.005, 0.0015], sk);
    box(m('trim'), lie.clone().multiply(xf([0.03, 0.012, 0])), [0.003, 0.034, 0.012], sk);
    if (worn < 3) box(m('glow'), lie.clone().multiply(xf([0.018, 0.05, 0.0145])), [0.007, 0.007, 0.0015], sk);
    else box(m('glow'), lie.clone().multiply(xf([0.018, 0.05, 0.0135])), [0.004, 0.004, 0.0015], sk);
  },
});

reg({
  id: 'multitool',
  label: 'Multitool',
  about: 'A folding tool opened out as pliers: two flat steel handles in the fist with the edges of the folded blades along them, needle jaws 12 cm past the thumb, and one short blade left unfolded at the butt. `Repair`.',
  kind: 'tool',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Steel', color: '#9aa2a8', kind: 'metal' }, trim: { label: 'Blades', color: '#5d656b', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const w = 0.011 * hand;
    for (const s of [-1, 1]) {
      box(m('main'), xf([0, -0.012, s * 0.0105], [s * -0.07, 0, 0]), [w * 1.5, 0.105, 0.009], sk);
      box(m('trim'), xf([0, -0.012, s * 0.0155], [s * -0.07, 0, 0]), [w * 0.9, 0.092, 0.0025], sk);
      box(m('main'), xf([0, 0.083, s * 0.0036], [s * 0.05, 0, 0]), [0.0085, 0.075, 0.0062], sk);
    }
    cyl(m('main'), xf([0, 0.046, 0], [0, 0, 90 * DEG]), 0.0095, 0.0095, w * 1.5, sk, 8);
    if (worn < 3) box(m('trim'), xf([0, -0.092, -0.02], [-0.5, 0, 0]), [0.0022, 0.062, 0.011], sk);
  },
});

/** The camera: where its viewfinder's eyepiece and the middle of its lens are from the grip. */
export const CAMERA = { finder: [0.062, 0.052, -0.022] as [number, number, number], lens: [0.062, 0, 0.05] as [number, number, number] };

reg({
  id: 'camera',
  label: 'Camera',
  about: 'A hand camera of the roll-film kind: a metal body 13 cm wide, its right end with a leather grip in the right fist, the body to the grip\'s +X, the lens out to +Z, the viewfinder on top in the middle with its eyepiece to the back, a button over the forefinger and a winding knob at the far end (the lens cracked and the knob gone when old). `Photograph`.',
  kind: 'device',
  ...filed('modern wasteland'),
  channels: { main: { label: 'Body & lens', color: '#2b2d31', kind: 'metal' }, wrap: { label: 'Leather', color: '#3a2a1e', kind: 'leather' }, trim: { label: 'Top plate & rings', color: '#b9bdc2', kind: 'metal' }, glass: { label: 'Glass', color: '#9fd0da', kind: 'glass' } },
  grip: 'handle',
  wide: true,
  build({ m, sk, worn }) {
    const [lx, , lz] = CAMERA.lens, [fx, fy] = CAMERA.finder;
    box(m('main'), xf([0.05, -0.002, 0]), [0.132, 0.07, 0.04], sk);
    box(m('wrap'), xf([0.002, -0.004, 0]), [0.04, 0.062, 0.045], sk);
    box(m('wrap'), xf([0.1, -0.004, 0]), [0.03, 0.062, 0.043], sk);
    box(m('trim'), xf([0.05, 0.038, 0]), [0.134, 0.012, 0.042], sk);
    box(m('trim'), xf([fx, fy - 0.004, -0.002]), [0.034, 0.016, 0.04], sk);
    box(m('glass'), xf([fx, fy - 0.004, 0.0185]), [0.02, 0.009, 0.002], sk);
    // the lens: a barrel in two steps with a ring, and the glass in it
    const fwd = xf([lx, -0.004, 0.02], [90 * DEG, 0, 0]), D = lz - 0.02;
    cyl(m('main'), xf([lx, -0.004, 0.02 + D / 2], [90 * DEG, 0, 0]), 0.029, 0.031, D, sk, 14);
    cyl(m('trim'), xf([lx, -0.004, 0.02 + D * 0.55], [90 * DEG, 0, 0]), 0.0318, 0.0318, 0.006, sk, 14);
    cyl(m('glass'), xf([lx, -0.004, 0.02 + D + 0.0008], [90 * DEG, 0, 0]), 0.022, 0.024, 0.0016, sk, 12);
    if (worn >= 3) for (const r of [0.4, 2.3, 4.1]) box(m('main'), fwd.clone().multiply(xf([0.009 * Math.cos(r), D + 0.002, 0.009 * Math.sin(r)], [0, -r, 0])), [0.02, 0.0012, 0.0012], sk);
    cyl(m('trim'), xf([0.004, 0.048, 0.006]), 0.006, 0.006, 0.008, sk, 8);
    if (worn < 3) cyl(m('trim'), xf([0.103, 0.05, 0]), 0.011, 0.011, 0.012, sk, 10);
  },
});

reg({
  id: 'injector',
  label: 'Injector',
  about: 'A needleless injector: a ribbed barrel in the fist with a trigger under the forefinger, a glass vial of the dose at its back and a flat nozzle 12 cm out past the thumb, where the syringe has its point (the vial empty from `ragged`). `Inject` puts it to the other arm.',
  kind: 'device',
  ...filed('modern scifi'),
  channels: { main: { label: 'Barrel', color: '#d9dde0', kind: 'plastic' }, trim: { label: 'Nozzle & trigger', color: '#3f6fb0', kind: 'plastic' }, glass: { label: 'Vial', color: '#cfe0e0', kind: 'glass', opacity: 0.4 }, glow: { label: 'Dose', color: '#58e0a8', kind: 'glow' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    cyl(m('main'), xf([0, 0.005, 0]), 0.0145, 0.0145, 0.1, sk, 10);
    for (const y of [-0.025, -0.005, 0.015, 0.035]) cyl(m('main'), xf([0, y, 0]), 0.0158, 0.0158, 0.006, sk, 10);
    cyl(m('main'), xf([0, 0.075, 0]), 0.0145, 0.008, 0.04, sk, 10);
    cyl(m('trim'), xf([0, SYRINGE.tip - 0.012, 0]), 0.008, 0.008, 0.02, sk, 8);
    cyl(m('trim'), xf([0, SYRINGE.tip - 0.002, 0]), 0.011, 0.011, 0.004, sk, 10);
    box(m('trim'), xf([0, 0.03, 0.018], [-12 * DEG, 0, 0]), [0.008, 0.03, 0.01], sk);
    // the vial stands out of the back, under the heel of the hand
    cyl(m('glass'), xf([0, -0.068, 0]), 0.0115, 0.0115, 0.046, sk, 10);
    if (worn < 2) cyl(m('glow'), xf([0, -0.07, 0]), 0.0085, 0.0085, 0.034, sk, 8);
    cyl(m('trim'), xf([0, -0.093, 0]), 0.0125, 0.0125, 0.005, sk, 10);
  },
});

reg({
  id: 'holoprojector',
  label: 'Hologram projector',
  about: 'A hologram projector that lies on the open palm: a low disc with a ring of emitters and a lens in its middle, and over it the picture it throws, a small world with a ring round it in a cone of light. The picture is meshes of its own (`holoprojector_glow`, `holoprojector_beam`): hide them for a projector that is off (a dead emitter and a flickered-out ring when old). `ReadCompass`, `Give`, `Take`.',
  kind: 'device',
  ...filed('scifi'),
  channels: { main: { label: 'Disc', color: '#3a3f47', kind: 'metal' }, trim: { label: 'Emitters', color: '#9aa3ad', kind: 'metal' }, glow: { label: 'Picture', color: '#6fe0f0', kind: 'glow' }, beam: { label: 'Light', color: '#6fd8e8', kind: 'glass', opacity: 0.18 } },
  grip: 'item',
  build({ m, sk, worn }) {
    // (a drum whose face is to +Z, out of the palm, as the compass is)
    const D = xf([0.012, 0, -0.006], [90 * DEG, 0, 0]), R = 0.036, put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0], s: number | [number, number, number] = 1) => D.clone().multiply(xf(p, r, s));
    cyl(m('main'), put([0, 0.006, 0]), R, R + 0.003, 0.012, sk, 14);
    cyl(m('trim'), put([0, 0.0125, 0]), R - 0.004, R - 0.002, 0.003, sk, 14);
    for (let i = 0; i < (worn >= 2 ? 5 : 6); i++) box(m('trim'), put([0, 0.013, 0], [0, (i * Math.PI) / 3, 0]).multiply(xf([R - 0.009, 0.002, 0])), [0.008, 0.004, 0.006], sk);
    cyl(m('glow'), put([0, 0.0145, 0]), 0.011, 0.013, 0.003, sk, 10);
    // the picture: a world and its ring, standing in a cone of light
    cyl(m('beam'), put([0, 0.075, 0]), 0.062, 0.012, 0.12, sk, 12);
    ball(m('glow'), put([0, 0.1, 0], [0, 0, 0], 0.026), sk, { rows: 7, cols: 10 });
    if (worn < 3) cyl(m('glow'), put([0, 0.1, 0], [22 * DEG, 0, 12 * DEG]), 0.043, 0.043, 0.002, sk, 16);
  },
});

/** The microphone: how far past the thumb the middle of its head is. */
export const MICROPHONE = 0.088;

reg({
  id: 'microphone',
  label: 'Microphone',
  about: 'A hand microphone: a tapering body in the fist with a switch under the thumb, and a round wire-mesh head 9 cm out past the thumb (+Y) with a coloured ring under it (the ring gone and the head dented when old). `Announce`.',
  kind: 'device',
  ...filed('modern scifi'),
  channels: { main: { label: 'Body', color: '#2b2d31', kind: 'metal' }, grille: { label: 'Head', color: '#b9bdc2', kind: 'metal' }, trim: { label: 'Ring & switch', color: '#c0392b', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    cyl(m('main'), xf([0, -0.02, 0]), 0.0155, 0.0125, 0.15, sk, 10);
    cyl(m('main'), xf([0, 0.059, 0]), 0.021, 0.0155, 0.01, sk, 10);
    ball(m('grille'), xf([0, MICROPHONE, 0], [0, 0, 0], [0.027, worn >= 3 ? 0.023 : 0.028, 0.027]), sk, { rows: 6, cols: 10 });
    if (worn < 3) cyl(m('trim'), xf([0, 0.067, 0]), 0.0235, 0.0235, 0.006, sk, 12);
    box(m('trim'), xf([0, 0.02, 0.0145]), [0.007, 0.016, 0.004], sk);
  },
});

reg({
  id: 'laptop',
  label: 'Laptop',
  about: 'A laptop held open on the left hand and forearm as the clipboard is: its base on the palm with the keys to +Z, the hinge at the far edge (+Y) and the lit screen standing up from it, 30 cm wide. `TakeNotes`, the other hand at its keys (give that hand no pen).',
  kind: 'device',
  ...filed('modern scifi wasteland'),
  wide: true,
  channels: { main: { label: 'Case', color: '#9aa0a8', kind: 'metal' }, keys: { label: 'Keys & bezel', color: '#1b1d22', kind: 'plastic' }, glow: { label: 'Screen', color: '#bfe3ff', kind: 'glow' }, lines: { label: 'What is on it', color: '#2d5f8f', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    const W = 0.3, D = 0.2, T = 0.013, cx = 0.07, z = -0.018 * hand;
    box(m('main'), xf([cx, 0, z + T / 2]), [W, D, T], sk);
    // four rows of keys and a pad under them (a torn one has lost keys)
    for (let r = 0; r < 4; r++) for (let k = 0; k < 11; k++) {
      if (worn >= 3 && (r * 5 + k * 3) % 7 === 0) continue;
      box(m('keys'), xf([cx + (k - 5) * 0.024, 0.07 - r * 0.021, z + T + 0.001]), [0.02, 0.017, 0.003], sk);
    }
    box(m('keys'), xf([cx, -0.052, z + T + 0.0004]), [0.085, 0.05, 0.0012], sk);
    // the lid, open past upright; its inner face is the screen
    const lid = xf([cx, D / 2, z + T], [70 * DEG, 0, 0]);
    const on = (x: number, y: number, w: number, h: number, ch: string, lift: number) => box(m(ch), lid.clone().multiply(xf([x, y, 0.003 + lift])), [w, h, 0.001], sk);
    box(m('main'), lid.clone().multiply(xf([0, D / 2, -0.001])), [W, D, 0.007], sk);
    cyl(m('keys'), xf([cx, D / 2, z + T], [0, 0, 90 * DEG]), 0.006, 0.006, W * 0.7, sk, 8);
    on(0, D / 2, W - 0.006, D - 0.006, 'keys', 0);
    on(0, D / 2 + 0.003, W - 0.024, D - 0.03, 'glow', 0.0006);
    // a window with a title bar, lines of text, a picture beside them
    on(0, D - 0.03, W - 0.05, 0.012, 'lines', 0.0012);
    for (const [i, len] of [0.13, 0.1, 0.12, 0.07, 0.11].entries()) on(-0.115 + len / 2, D - 0.055 - i * 0.017, len, 0.006, 'lines', 0.0012);
    on(0.085, D / 2 - 0.012, 0.075, 0.075, 'lines', 0.0012);
    if (worn >= 2) for (const [x, y, w, a] of [[0.03, 0.06, 0.12, 0.5], [0.05, 0.05, 0.08, -0.9], [0.0, 0.075, 0.07, 2.2]]) box(m('keys'), lid.clone().multiply(xf([x, y, 0.0048], [0, 0, a])), [w, 0.0016, 0.0006], sk);
  },
});
