import '../../src/node';
import { realTextures } from '../../src/real';
for (const k of ['cloth','denim','leather','skin','hair','metal','camo','knit'] as const) { const t=performance.now(); realTextures(k,0); console.log(k, Math.round(performance.now()-t)); }
