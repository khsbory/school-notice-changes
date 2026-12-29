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
  ['web/pdf-import.js', 'pdf-import.js'],
  ['web/styles.css', 'styles.css'],
  ['src/comparison.js', 'engine.js'],
  ['src/changed-sentences.js', 'changed-sentences.js'],
  ['src/english-notices.js', 'english-notices.js'],
  ['web/i18n.js', 'i18n.js'],
];
const pdfPackage = 'node_modules/pdfjs-dist/';
const pdfAssets = [
  ['LICENSE', 'LICENSE'],
  ['build/pdf.min.mjs', 'pdf.min.mjs'],
  ['build/pdf.worker.min.mjs', 'pdf.worker.min.mjs'],
  ['cmaps/LICENSE', 'cmaps/LICENSE'],
  ...[
    'Adobe-Korea1-0',
    'Adobe-Korea1-1',
    'Adobe-Korea1-2',
    'Adobe-Korea1-UCS2',
    'KSC-EUC-H',
    'KSC-EUC-V',
    'KSC-H',
    'KSC-Johab-H',
    'KSC-Johab-V',
    'KSC-V',
    'KSCms-UHC-H',
    'KSCms-UHC-HW-H',
    'KSCms-UHC-HW-V',
    'KSCms-UHC-V',
    'KSCpc-EUC-H',
    'KSCpc-EUC-V',
    'UniKS-UCS2-H',
    'UniKS-UCS2-V',
    'UniKS-UTF16-H',
    'UniKS-UTF16-V',
    'UniKS-UTF32-H',
    'UniKS-UTF32-V',
    'UniKS-UTF8-H',
    'UniKS-UTF8-V',
  ].map((name) => [`cmaps/${name}.bcmap`, `cmaps/${name}.bcmap`]),
];
assets.push(...pdfAssets.map(([source, name]) => [pdfPackage + source, 'pdfjs/' + name]));
function loadExamples(name) {
  const examples = JSON.parse(readFileSync(join(app, 'web/' + name + '.json'), 'utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(examples) || !examples.length || examples.some((pair) =>
    !Array.isArray(pair) || pair.length !== 2 || pair.some((text) => typeof text !== 'string' || !text.trim())
  )) {
    throw new TypeError('Expected pairs of plain notice texts');
  }
  return examples;
}
const exampleFiles = ['examples', 'english-examples'];
const exampleSets = exampleFiles.map(loadExamples);

rmSync(output, { recursive: true, force: true });
mkdirSync(output);
for (const [source, name] of assets) {
  const destination = join(output, name);
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(join(app, source), destination);
}
for (const [index, name] of exampleFiles.entries()) {
  writeFileSync(join(output, name + '.js'), 'export default ' + JSON.stringify(exampleSets[index], null, 2) + ';\n');
}
console.log('Static output: ' + [...assets.map(([, name]) => name), ...exampleFiles.map((name) => name + '.js')].join(', '));
