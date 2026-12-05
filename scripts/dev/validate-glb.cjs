// Dev tool: run the Khronos glTF validator over an exported file.
//   npm i --no-save gltf-validator      (once; it is not a dependency of the project)
//   node scripts/dev/validate-glb.cjs exports/Biker.glb
// Prints the error / warning counts, one line per kind of issue, and a summary of the file.
// An "UNUSED_OBJECT ... TEXCOORD_0" info on untextured (glow) meshes is expected.
const fs = require('fs');
let v;
try {
  v = require('gltf-validator');
} catch {
  console.error('gltf-validator is not installed: npm i --no-save gltf-validator');
  process.exit(2);
}
const f = process.argv[2];
if (!f) { console.error('usage: node scripts/dev/validate-glb.cjs file.glb'); process.exit(2); }
v.validateBytes(new Uint8Array(fs.readFileSync(f)), { maxIssues: 30 }).then((r) => {
  console.log(JSON.stringify({ errors: r.issues.numErrors, warnings: r.issues.numWarnings, infos: r.issues.numInfos, hints: r.issues.numHints }));
  const seen = {};
  for (const m of r.issues.messages) if (!seen[m.code]) { seen[m.code] = 1; console.log(m.severity, m.code, m.message, m.pointer); }
  console.log(JSON.stringify(r.info).slice(0, 600));
  process.exit(r.issues.numErrors ? 1 : 0);
});
