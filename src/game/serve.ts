import { BuildWorker, Flexoid } from '../Flexoid';
import { GameData, gameBuffers } from './bake';

interface Reply {
  flexoid: 'built';
  id: number;
  data?: GameData;
  error?: string;
}

function answer(m: any): Reply {
  try {
    return { flexoid: 'built', id: m.id, data: Flexoid.gameData(m.config, m.game, m.face, m.out) };
  } catch (e) {
    return { flexoid: 'built', id: m.id, error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Make game builds for the characters of another thread: the whole of a worker's
 * script. `flexoid/worker` is this and nothing else; write your own to register
 * parts of your own before serving, since a worker knows only the parts its
 * script registered.
 *
 *   import { serveBuilds } from 'flexoid';
 *   import './my-parts';
 *   serveBuilds(self);
 */
export function serveBuilds(scope: { addEventListener(type: 'message', listener: (e: { data: any }) => void): void; postMessage(message: any, transfer: any): void }): void {
  scope.addEventListener('message', (e) => {
    if (e.data?.flexoid !== 'build') return;
    const reply = answer(e.data);
    scope.postMessage(reply, reply.data ? gameBuffers(reply.data) : []);
  });
}

/**
 * A stand-in for a worker that builds on this thread, a moment later: for
 * Node, for tests, and where workers are not to be had. The build blocks as
 * it would without one; everything else behaves as with a real worker.
 */
export function localWorker(): BuildWorker {
  const listeners = new Set<(e: { data: any }) => void>();
  return {
    postMessage(message) {
      const m = structuredClone(message) as any;
      setTimeout(() => {
        if (m?.flexoid !== 'build') return;
        const reply = answer(m);
        const data = structuredClone(reply, { transfer: reply.data ? gameBuffers(reply.data) : [] });
        for (const l of [...listeners]) l({ data });
      }, 0);
    },
    addEventListener: (_, l) => void listeners.add(l),
    removeEventListener: (_, l) => void listeners.delete(l),
  };
}
