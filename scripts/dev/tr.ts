import '../../src/node';
import { Flexoid, Locomotion } from '../../src';
const f = new Flexoid({}, { game: { lod: 3 } }), go: any = new Locomotion(f, { top: 'sprint' }); go.heading = 135;
for (let i = 0; i < 74; i++) (go.update(1/60, 2, false), f.update(1/60)); go.heading = 0;
for (let i = 0; i < 26; i++) { go.update(1/60, 2, false); f.update(1/60); if (i > 11) console.log(i, 'v', go.speed.toFixed(2), 'way', go.way.toFixed(0), 'u', go.u.toFixed(3), 'L', go.length(true).toFixed(2), 'st', f.bearing.steer.toFixed(0), 'even', go.even.toFixed(2), [...go.share].map(([n, w]: any) => n + ' ' + w.toFixed(2)).join(' '), f.playing); }
