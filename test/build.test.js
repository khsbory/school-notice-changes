import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const app = fileURLToPath(new URL('../', import.meta.url));
const pdfAssets = [
  'LICENSE', 'build/pdf.min.mjs', 'build/pdf.worker.min.mjs', 'cmaps/LICENSE',
  'cmaps/Adobe-Korea1-0.bcmap',
  'cmaps/Adobe-Korea1-1.bcmap',
  'cmaps/Adobe-Korea1-2.bcmap',
  'cmaps/Adobe-Korea1-UCS2.bcmap',
  'cmaps/KSC-EUC-H.bcmap',
  'cmaps/KSC-EUC-V.bcmap',
  'cmaps/KSC-H.bcmap',
  'cmaps/KSC-Johab-H.bcmap',
  'cmaps/KSC-Johab-V.bcmap',
  'cmaps/KSC-V.bcmap',
  'cmaps/KSCms-UHC-H.bcmap',
  'cmaps/KSCms-UHC-HW-H.bcmap',
  'cmaps/KSCms-UHC-HW-V.bcmap',
  'cmaps/KSCms-UHC-V.bcmap',
  'cmaps/KSCpc-EUC-H.bcmap',
  'cmaps/KSCpc-EUC-V.bcmap',
  'cmaps/UniKS-UCS2-H.bcmap',
  'cmaps/UniKS-UCS2-V.bcmap',
  'cmaps/UniKS-UTF16-H.bcmap',
  'cmaps/UniKS-UTF16-V.bcmap',
  'cmaps/UniKS-UTF32-H.bcmap',
  'cmaps/UniKS-UTF32-V.bcmap',
  'cmaps/UniKS-UTF8-H.bcmap',
  'cmaps/UniKS-UTF8-V.bcmap',
];
const artifacts = [
  'app.js', 'engine.js', 'changed-sentences.js', 'english-notices.js', 'english-examples.js', 'i18n.js', 'examples.js', 'index.html', 'pdf-import.js', 'styles.css',
  ...pdfAssets.map((asset) => 'pdfjs/' + asset.replace(/^build\//, '')),
].sort();

test('builds only the declared artifacts from a standalone app snapshot', async () => {
  const appDirectory = realpathSync(app);
  const snapshot = mkdtempSync(join(appDirectory, '.notice-app-build-'));
  try {
    const checkout = join(snapshot, 'app');
    const sources = [
      'amplify.yml', 'package.json', 'scripts/build.js', 'src/changed-sentences.js', 'src/comparison.js', 'src/english-notices.js',
      'web/i18n.js', 'web/english-examples.json',
      'web/app.js', 'web/index.html', 'web/styles.css', 'web/examples.json', 'web/pdf-import.js',
      'package-lock.json', 'node_modules/pdfjs-dist/package.json',
      ...pdfAssets.map((asset) => 'node_modules/pdfjs-dist/' + asset),
    ];
    for (const source of sources) {
      const destination = join(checkout, source);
      mkdirSync(dirname(destination), { recursive: true });
      copyFileSync(join(app, source), destination);
    }
    const canonical = JSON.parse(readFileSync(join(app, 'web/examples.json'), 'utf8'));
    assert.ok(canonical.length > 0);
    for (const pair of canonical) {
      assert.equal(pair.length, 2);
      assert.ok(pair.every((text) => typeof text === 'string' && text.trim()));
    }
    const output = join(checkout, 'dist');
    mkdirSync(output);
    writeFileSync(join(output, 'stale.txt'), 'old build');
    const retained = join(checkout, 'outside-dist.txt');
    writeFileSync(retained, 'keep');

    execSync('npm run build', { cwd: checkout, stdio: 'pipe' });
    assert.deepEqual(
      readdirSync(output, { recursive: true }).map((entry) => entry.replaceAll('\\', '/')).sort(),
      [...artifacts, 'pdfjs', 'pdfjs/cmaps'].sort(),
    );
    assert.equal(readFileSync(retained, 'utf8'), 'keep');
    assert.deepEqual(readFileSync(join(output, 'changed-sentences.js')), readFileSync(join(app, 'src/changed-sentences.js')));
    const engine = await import(pathToFileURL(join(output, 'engine.js')).href);
    assert.equal(typeof engine.compareChangedSentences, 'function');
    assert.equal(engine.compareNotices, undefined);
    for (const text of canonical.flat()) assert.doesNotMatch(text, /\b(?:N\d{2}|DEV3-\d{2})\b/u);
    const [original, revised] = canonical[0];
    const { cards } = engine.compareChangedSentences(original, revised, 2, 1);
    assert.ok(cards.some((card) => card.conditional && card.original.length && card.revised.length &&
      card.revised.some((span) => span.highlights.length)));
    const examples = pathToFileURL(join(output, 'examples.js'));
    assert.deepEqual((await import(examples.href)).default, canonical);

    const amplify = readFileSync(join(checkout, 'amplify.yml'), 'utf8');
    assert.match(amplify, /- npm run build\b/);
    assert.match(amplify, /baseDirectory: dist\b/);
    assert.deepEqual([...amplify.matchAll(/^      - (.+)$/gm)].map((match) => match[1]).sort(), artifacts);
  } finally {
    const target = realpathSync(snapshot);
    if (dirname(target) === appDirectory) rmSync(target, { recursive: true, force: true });
  }
});
