import { copyFileSync, lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(app, 'dist');
if (dirname(output) !== resolve(app) || lstatSync(output, { throwIfNoEntry: false })?.isSymbolicLink()) {
  throw new Error('Expected dist to be a directory directly inside this app');
}
const assets = [
  ['web/index.html', 'index.html'],
  ['web/app.js', 'app.js'],
  ['web/styles.css', 'styles.css'],
  ['src/changed-sentences.js', 'engine.js'],
];
const examples = JSON.parse(readFileSync(join(app, 'web/examples.json'), 'utf8'));
if (!Array.isArray(examples) || !examples.length || examples.some((pair) =>
  !Array.isArray(pair) || pair.length !== 2 || pair.some((text) => typeof text !== 'string' || !text.trim())
)) {
  throw new TypeError('Expected pairs of plain notice texts');
}

rmSync(output, { recursive: true, force: true });
mkdirSync(output);
for (const [source, name] of assets) copyFileSync(join(app, source), join(output, name));
writeFileSync(join(output, 'examples.js'), 'export default ' + JSON.stringify(examples, null, 2) + ';\n');
console.log('Static output: ' + [...assets.map(([, name]) => name), 'examples.js'].join(', '));
