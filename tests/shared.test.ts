// The renderer's shared files (native/vulkan/flex/), which every library that draws into the same game has letter for letter: their
// stamp is true, so nothing was changed here alone, and no header of shaders is older than its GLSL.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const VULKAN = join(__dirname, '../native/vulkan'), dir = mkdtempSync(join(tmpdir(), 'flexshared'));
afterAll(() => rmSync(dir, { recursive: true }));
const { forgotten } = (await import(pathToFileURL(join(VULKAN, 'shaders.mjs')).href)) as { forgotten: (folder: string) => string[] };
/** What is said of the copy with one file changed. */
function after(file: string, by: (text: string) => string): string[] {
  const path = join(dir, file), was = readFileSync(path, 'utf8');
  writeFileSync(path, by(was));
  const said = forgotten(dir);
  writeFileSync(path, was);
  return said;
}

describe('the shared files of the renderer', () => {
  it('carry their stamp, and the shaders are as new as their GLSL', () => expect(forgotten(VULKAN)).toEqual([]));
  it('say so when they do not', () => {
    cpSync(VULKAN, dir, { recursive: true });
    // (a copy with other line ends is the same copy)
    expect(after('flex/flex_stage.h', (t) => (t.includes('\r\n') ? t.replaceAll('\r\n', '\n') : t.replaceAll('\n', '\r\n')))).toEqual([]);
    expect(after('flex/flex_host.h', (t) => t.replace('int cascades = 2;', 'int cascades = 3;'))).toHaveLength(6);
    expect(after('flex/flex_frame.glsl', (t) => `${t}// \n`).filter((s) => s.endsWith('older than its GLSL'))).toEqual(['flex_finish_shaders.h is older than its GLSL', 'flexoid_shaders.h is older than its GLSL', 'facet_shaders.h is older than its GLSL', 'test/shaders.h is older than its GLSL', 'test/scorch.h is older than its GLSL']);
    expect(after('glsl/figures.glsl', (t) => `${t}// \n`)).toEqual(['flexoid_shaders.h is older than its GLSL', 'facet_shaders.h is older than its GLSL', 'test/scorch.h is older than its GLSL']);
    expect(after('test/scorch.glsl', (t) => `${t}// \n`)).toEqual(['test/scorch.h is older than its GLSL']);
    expect(forgotten(dir)).toEqual([]);
  });
});
