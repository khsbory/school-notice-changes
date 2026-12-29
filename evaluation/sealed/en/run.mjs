import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const at = file => new URL(file, import.meta.url);
const sha = file => createHash('sha256').update(readFileSync(at(file))).digest('hex');
const officialA = 'fcc060f851af4d5b0b18be39787d0a99eb995ee6';
const officialB = '5adff53a24d7e40cda3855b974ef76156dc7af92';
const officialC = 'c9ccbeacd63418152b04af53c1522bba64ddbdf4';
const modules = ['changed-sentences.js', 'comparison.js', 'english-notices.js'];
const inputs = {
  'set_A.json': 'cb7f1e0a27323178706bd8e6678ed14733e1b7f39270bd5185f70afc9aa525ab',
  'set_B.json': 'a7a614aab9dba06d10d16cdc72ec44d38e4c5ac0120fb608cc5b8fe1cf9f5e04',
  'score_sealed_original.mjs': 'd0e4b7eb88385d39be4b8facef86c2c29bf3d9fab7d3893134ab6e0f05bf0fc5',
  'score.mjs': '94749c73fdd363e65420a8858f3e9c6a66c4369585174fba8554eee6811e041c',
  'set_C.json': '6e846d8b4011c2a8729e1f55fc822f68325b795aef512a6eb0d570f1e7d61561',
  'score_heading.mjs': 'c652f9a3baf809b42a4cffe6fa6bee5b3fb5a0ae41a862035695438be4143e4d',
  'screen.py': 'b868394b5f156c7f35a1de36c73cd771872c9d89cb89515cb5b893dd8886de5f',
};
const members = new Set([...Object.keys(inputs), 'SEALED.sha256', 'brief.md', 'vo_pairs.json', 'vo_truth.json',
  'RESULT_A_fcc060f.md', 'RESULT_B_5adff53.md', 'result_A_fcc060f.json', 'result_B_5adff53.json',
  'SEALED_C.sha256', 'RESULT_C_c9ccbea.md', 'result_C_c9ccbea.json', 'screen_C.json', 'heading_C.json',
  ...['A','B','C'].flatMap(s => modules.map(m => `engines/${s}/src/${m}`))]);
assert.equal(sha('PACKAGED.sha256'), '3d73eb595d67d785c680cb27588eaf512f8cdbc2cc731b0b944c094cee790498', 'English replay package manifest differs');
for (const line of readFileSync(at('PACKAGED.sha256'), 'utf8').trimEnd().split(/\r?\n/u)) {
  const match = /^([0-9a-f]{64})  ([\w./-]+)$/u.exec(line);
  assert.ok(match && members.delete(match[2]), 'Invalid or duplicate English replay manifest path');
  assert.equal(sha(match[2]), match[1], `Checksum mismatch: ${match[2]}`);
}
assert.equal(members.size, 0, 'Incomplete English replay manifest');
for (const [file, digest] of Object.entries(inputs)) assert.equal(sha(file), digest, `Historical English pin mismatch: ${file}`);
// The English app can have a later presentation-only revision. Its historical
// engine remains the exact manifest-pinned snapshot; a separate parity test
// verifies the current engine's card output against that frozen B snapshot.
for (const m of modules) {
  // Git for Windows may check out source as CRLF. Keep the archived engine hashes exact.
  const live = readFileSync(at(`../../../src/${m}`), 'utf8').replace(/\r\n/gu, '\n');
  assert.equal(live, readFileSync(at(`engines/C/src/${m}`), 'utf8'), `App engine changed after English freeze: ${m}`);
}
const original = readFileSync(at('score_sealed_original.mjs'), 'utf8');
assert.equal(readFileSync(at('score.mjs'), 'utf8'), original.replace("app+'/src/changed-sentences.js'", "app+'/src/comparison.js'"));
const dir = mkdtempSync(join(tmpdir(), 'notice-en-replay-'));
const results = {};
try {
  for (const name of ['score.mjs', 'set_A.json', 'set_B.json', 'set_C.json', 'score_heading.mjs', 'screen_C.json']) copyFileSync(at(name), join(dir, name));
  mkdirSync(join(dir, 'score'));
  for (const [set, commit, expected] of [
    ['A', officialA, { pairs: 28, selections: 336, G1: [8,307], G2: [497,505], G3: [463,336], G4: [234,260], passed: false }],
    ['B', officialB, { pairs: 28, selections: 336, G1: [0,275], G2: [530,530], G3: [508,336], G4: [230,247], passed: true }],
    ['C', officialC, { pairs: 28, selections: 336, G1: [0,290], G2: [547,547], G3: [451,336], G4: [225,241], passed: true }],
  ]) {
    const id = commit.slice(0, 7), name = `result_${set}_${id}.json`;
    execFileSync(process.execPath, [join(dir,'score.mjs'), set, fileURLToPath(at(`engines/${set}`)), id], {encoding:'utf8'});
    const result = JSON.parse(readFileSync(join(dir,'score',name), 'utf8'));
    assert.deepEqual(result, JSON.parse(readFileSync(at(name), 'utf8')), `Historical English scoring disagrees: set ${set}`);
    const { T, rates } = result;
    const report = { pairs:T.pairs, selections:T.sel, G1:[T.G1miss,T.sev1Rel], G2:[T.G2hit,T.rel], G3:[T.G3irrDefault,T.sel], G4:[T.G4hit,T.G4den], passed:rates.G1===0&&rates.G2===1&&rates.G4>=0.9 };
    assert.deepEqual(report, expected, `Headline count or verdict disagrees: set ${set}`);
    results[set] = { engine:commit, ...report };
  }
  execFileSync(process.execPath, [join(dir,'score_heading.mjs'),'C','screen_C.json'], {cwd:dir,encoding:'utf8'});
  const h = JSON.parse(readFileSync(join(dir,'score','heading_C.json'),'utf8'));
  assert.deepEqual(h, JSON.parse(readFileSync(at('heading_C.json'),'utf8')));
  const heading = {H1:[h.H1cards-h.H1bad.length,h.H1cards],H2:[h.H2bad.length,h.selections],ownVisibleInFirst:[h.ownHit,h.ownSel],firstRelevant:[h.firstRelevant,h.firstCards]};
  assert.deepEqual(heading,{H1:[140,140],H2:[0,336],ownVisibleInFirst:[102,136],firstRelevant:[119,140]});
  Object.assign(results.C, {heading, headingSource:'archived browser capture'});
} finally {
  rmSync(dir, { recursive:true, force:true });
}
console.log(JSON.stringify({englishHistorical:results, voiceOverScored:false}, null, 2));
