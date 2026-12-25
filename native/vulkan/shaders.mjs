// Makes the shaders of the Vulkan renderer into headers, which are kept in the repository so that a game needs no compiler
// of shaders: `node native/vulkan/shaders.mjs [glslc]`, after any change in glsl/ or in flex/*.glsl. glslc comes with the Vulkan
// SDK. (Those of the finish, flex/flex_finish_shaders.h, are Flexitect's as they are.)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), exe = process.platform === 'win32' ? 'glslc.exe' : 'glslc';
const sdks = 'C:/VulkanSDK', newest = existsSync(sdks) ? readdirSync(sdks).filter((v) => existsSync(join(sdks, v, 'Bin', exe))).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop() : undefined;
const glslc = process.argv[2] ?? (process.env.VULKAN_SDK ? join(process.env.VULKAN_SDK, process.platform === 'win32' ? 'Bin' : 'bin', exe) : newest ? join(sdks, newest, 'Bin', exe) : 'glslc');
const dir = mkdtempSync(join(tmpdir(), 'flexspv'));
function header(to, [before, after], folder, list) {
  let out = `// Made by native/vulkan/shaders.mjs from the GLSL beside it. A change is made there, not here.\n#pragma once\n#include <cstddef>\n#include <cstdint>\n#ifndef SPV\n/** A shader's words and how many bytes they are. */\n#define SPV(name) name, sizeof(name)\n#endif\n${before}\n`;
  for (const [name, file, ...more] of list) {
    const spv = join(dir, `${name}.spv`);
    execFileSync(glslc, ['--target-env=vulkan1.1', '-O', '-w', ...more, join(HERE, folder, file), '-o', spv], { stdio: 'inherit' });
    const b = readFileSync(spv), words = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), rows = [];
    for (let i = 0; i < words.length; i += 16) rows.push([...words.subarray(i, i + 16)].map((w) => (w < 10 ? `${w}` : `0x${w.toString(16)}`)).join(','));
    out += `inline constexpr uint32_t ${name}[] = {\n${rows.join(',\n')}};\n`;
    console.log(`${name}: ${b.length} bytes`);
  }
  writeFileSync(join(HERE, to), `${out}${after}\n`);
}
header('flexoid_shaders.h', ['namespace flexoid {', '}  // namespace flexoid'], 'glsl', [['figure_vert', 'figure.vert'], ['shade_vert', 'shade.vert'], ['figure_frag', 'figure.frag'], ['figure_ink_frag', 'figure.frag', '-DINK'], ['glass_frag', 'figure.frag', '-DGLASS'], ['glass_ink_frag', 'figure.frag', '-DGLASS', '-DINK']]);
header('test/shaders.h', ['', ''], 'test', [['sky_vert', 'sky.vert'], ['ground_vert', 'ground.vert'], ['sky_frag', 'sky.frag'], ['sky_ink_frag', 'sky.frag', '-DINK'], ['ground_frag', 'ground.frag'], ['ground_ink_frag', 'ground.frag', '-DINK']]);
rmSync(dir, { recursive: true });
