import { CLIP_INFO } from '../../src';
const all = Object.entries(CLIP_INFO) as [string, any][];
console.log(all.length, 'marks', all.filter(([, c]) => c.marks?.length).length, 'gestures', all.filter(([, c]) => c.gesture).length);
for (const n of ['Cast', 'CastHigh', 'CastGround', 'Charge', 'Ward', 'Mend', 'MendStand']) for (const e of ['Ready', 'Hold', 'Release', 'End', 'Low', 'Full']) { const c = (CLIP_INFO as any)[n + e]; if (c) console.log(n + e, c.duration, JSON.stringify(c.blow ?? null), JSON.stringify(c.marks ?? [])); }
