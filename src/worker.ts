/**
 * The script of a build worker:
 *
 *   const worker = new Worker(new URL('flexoid/worker', import.meta.url), { type: 'module' });
 *   const hero = new Flexoid(config, { game: { lod: 0 }, worker });
 */
import { serveBuilds } from './game/serve';

serveBuilds(self as any);
