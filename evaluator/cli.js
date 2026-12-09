import { readExternalDataset, readPhase3Development, readPhase3Regressions } from './input.js';
import { evaluatePhase3, evaluateReadingOrder, newlineSensitivity } from './phase3-score.js';

function compareLayouts(dataset) {
  const plain = evaluatePhase3(dataset);
  return { ...plain, newlineSensitivity: newlineSensitivity(dataset, plain) };
}

function scoreReadingOrder(dataset) {
  return { ...evaluateReadingOrder(dataset), newline: evaluateReadingOrder(dataset, { separator: '\n' }) };
}

function main(args) {
  const [mode, path] = args;
  if (mode === '--dev' && args.length === 1) {
    const development = readPhase3Development();
    return {
      dataset: 'phase3-development',
      ...compareLayouts(development),
      regressions: { dataset: 'N01–N12', ...compareLayouts(readPhase3Regressions()) },
      readingOrder: { dataset: 'phase3-development-reference', ...scoreReadingOrder(development) },
    };
  }
  if (mode === '--json' && args.length === 2) {
    return { dataset: 'external-synthetic-json', ...compareLayouts(readExternalDataset(path)) };
  }
  if (mode === '--reading-order-json' && args.length === 2) {
    return { dataset: 'external-json', ...scoreReadingOrder(readExternalDataset(path)) };
  }
  throw new Error('Usage: npm run eval:dev or npm run eval:json / eval:reading-order:json -- <explicit-json-path>');
}

// Keep full selection details while making pair rows easy to inspect.
function formatReport({ pairs, newlineSensitivity, regressions, readingOrder, newline, ...summary }) {
  const entries = Object.entries(summary).map(([key, value]) => JSON.stringify(key) + ': ' + JSON.stringify(value));
  entries.push('"pairs": [\n' + pairs.map((pair) => JSON.stringify(pair)).join(',\n') + '\n]');
  if (newlineSensitivity) entries.push('"newlineSensitivity": ' + formatReport(newlineSensitivity));
  if (regressions) entries.push('"regressions": ' + formatReport(regressions));
  if (readingOrder) entries.push('"readingOrder": ' + formatReport(readingOrder));
  if (newline) entries.push('"newline": ' + formatReport(newline));
  return '{\n' + entries.join(',\n') + '\n}';
}

try {
  console.log(formatReport(main(process.argv.slice(2))));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
