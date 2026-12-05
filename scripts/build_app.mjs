// Builds app.js from the files in src/, joined in name order (they share one block scope, so each
// file is a slice of one script, not a module). Edit src/, then run: node scripts/build_app.mjs
//   --check   only checks that app.js matches src/ (fails if someone edited app.js directly)
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'src');
const files = readdirSync(dir).filter(f => /^\d\d-[\w-]+\.js$/.test(f)).sort();
const built = files.map(f => readFileSync(join(dir, f), 'utf8').replace(/\n$/, '')).join('\n');
const out = join(root, 'app.js');
const cur = (() => { try { return readFileSync(out, 'utf8'); } catch { return ''; } })();
if (process.argv.includes('--check')) {
  if (cur !== built) { console.error('app.js does not match src/. Make changes in src/*.js and run: node scripts/build_app.mjs'); process.exit(1); }
  console.log(`app.js matches src/ (${files.length} files)`);
} else {
  writeFileSync(out, built);
  console.log(`app.js built from ${files.length} files in src/`);
}
