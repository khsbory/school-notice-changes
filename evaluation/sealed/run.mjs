import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const sha = (url) => createHash('sha256').update(readFileSync(url)).digest('hex');
function verifyInputs(version, pairsPerAuthor) {
  const dir = new URL(`./v${version}/`, import.meta.url);
  const authors = new Set(['grok', 'kimi', 'neon']);
  const manifest = readFileSync(new URL('SEALED.sha256', dir), 'utf8');
  for (const line of manifest.split(/\r?\n/)) {
    if (!line || /^sealed \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} KST$/u.test(line)) continue;
    const match = /^([0-9a-f]{64}) [ *](heldout([34])_(grok|kimi|neon)\.json)$/u.exec(line);
    assert.ok(match && Number(match[3]) === version && authors.delete(match[4]), 'Invalid sealed checksum manifest');
    const url = new URL(match[2], dir);
    assert.equal(sha(url), match[1], `Checksum mismatch: ${match[2]}`);
    assert.equal(JSON.parse(readFileSync(url, 'utf8')).pairs.length, pairsPerAuthor);
  }
  assert.equal(authors.size, 0, 'Incomplete sealed checksum manifest');
}
verifyInputs(3, 12);
verifyInputs(4, 4);
assert.equal(sha(new URL('./v3/engine-9d35564.js', import.meta.url)), '6e322c418f3975176a1a2ca6ea8d2ae937c5b7a6655b11a916fd41e9c2affc52', 'v3 engine bytes differ from 9d35564');
assert.equal(sha(new URL('./v4/engine-21b7b44.js', import.meta.url)), 'e79ec87a2ea06d05c4c85876b60f6e237825596d398cccca2768c25a1942c2d1', 'historical v4 engine bytes differ from 21b7b44');

function replay(version, mode = 'historical') {
  const file = fileURLToPath(new URL(`./v${version}/score.mjs`, import.meta.url));
  const result = JSON.parse(execFileSync(process.execPath, [file, mode], { encoding: 'utf8', maxBuffer: 4 * 1024 ** 2 }));
  assert.ok(!result.fails.some(({ kind }) => kind === 'THROW'), 'Engine failed on at least one selection');
  return result;
}
const v3 = replay(3);
const v4 = replay(4);
const v3Counts = ({ T }) => ({ selections: T.selections, criticalMisses: [T.sev1Miss, T.sev1Rel], recall: [T.relHit, T.rel], irrelevantRemoval: [T.irrRemoved, T.irr] });
const v4Counts = ({ T, failureKinds }) => ({ selections: T.sel, G1: [T.G1miss, T.sev1Rel], G2: [T.G2hit, T.rel], G3: [T.G3irrDefault, T.sel], G3wording: failureKinds['IRR_IN_DEFAULT:wording'], G4: [T.G4hit, T.G4den], anyTierRecall: [T.relAny, T.rel] });
const historicalV3 = v3Counts(v3);
const historicalV4 = v4Counts(v4);
assert.deepEqual(historicalV3, { selections: 432, criticalMisses: [0, 233], recall: [569, 569], irrelevantRemoval: [210, 703] });
assert.deepEqual(Object.fromEntries(Object.entries(v3.per).map(([name, p]) => [name, [p.irrRemoved, p.irr]])), { grok: [99, 287], kimi: [48, 154], neon: [63, 262] });
assert.deepEqual(historicalV4, { selections: 144, G1: [0, 25], G2: [156, 156], G3: [274, 144], G3wording: 93, G4: [55, 68], anyTierRecall: [156, 156] });
console.log(JSON.stringify({
  inputChecksumsVerified: 6,
  historicalReplayMatches: { v3: true, v4: true },
  historical: { v3: { engine: v3.commit, ...historicalV3 }, v4: { engine: v4.commit, ...historicalV4 } },
  postHocOnly: {
    engine: v4.commit,
    v3UsingLegacyProjection: v3Counts(replay(3, 'posthoc-legacy')),
    v3UsingCurrentDefaultTiers: v3Counts(replay(3, 'posthoc-default')),
  },
  postHocRepairNotSealed: {
    liveSourceSha256: sha(new URL('../../src/changed-sentences.js', import.meta.url)),
    v4UsingRepairedDefaultTiers: v4Counts(replay(4, 'posthoc-repair')),
  },
}, null, 2));

// Preserve the historical Korean JSON as the first record; English is separate.
if (!process.argv.includes('--ko-only')) await import('./en/run.mjs');
