// The order in which JavaScript comes to the files that bring parts, things and animals: one that needs another is done after it.
//   npx tsx native/order.ts         says whether native/src/leaves.txt has it
//   npx tsx native/order.ts --write writes it there, after a file was added
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const LIST = 'native/src/leaves.txt';
/** The files under these folders that register something as they are loaded. */
const BRINGS = /^(parts|props|animals\/(species|wardrobe))\/(?!all$|index$)|^animals\/wear$/;
export const listed = (): string[] => readFileSync(LIST, 'utf8').split(/\r?\n/).map((l) => l.replace(/#.*/, '').trim()).filter(Boolean);
export async function order(): Promise<string[]> {
  const { outputFiles: [f] } = await build({ entryPoints: ['scripts/dev/prints.ts'], bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error', treeShaking: false });
  const all = [...new Set([...f.text.matchAll(/^\/\/ src\/([\w/]+)\.ts$/gm)].map((m) => m[1]))];
  return all.filter((l) => BRINGS.test(l) && readFileSync(`native/src/${l}.cpp`, 'utf8').includes(`void bring_${l.replaceAll('/', '_')}()`));
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const is = await order(), was = listed(), same = is.join() === was.join();
  if (process.argv.includes('--write') && !same) writeFileSync(LIST, `${readFileSync(LIST, 'utf8').split(/\r?\n/).filter((l) => l[0] === '#').join('\n')}\n${is.join('\n')}\n`);
  console.log(same ? 'the same' : process.argv.includes('--write') ? `written: ${is.length} files` : `not the same: ${is.find((l, i) => l !== was[i]) ?? was[is.length]} is out of its place`);
  if (!same && !process.argv.includes('--write')) process.exitCode = 1;
}
