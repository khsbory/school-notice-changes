import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as engine from '../src/changed-sentences.js';

test('checks required notice text and bounds against Phase 3 segments', () => {
  const { noticeInputError } = engine;
  assert.equal(typeof noticeInputError, 'function');
  assert.equal(noticeInputError(' \n\t '), 'invalid-text');
  assert.equal(noticeInputError('가'.repeat(24_001)), 'invalid-text');
  assert.equal(noticeInputError('가'.repeat(1_201)), 'segment-limit');
  assert.equal(noticeInputError('가'.repeat(1_200)), undefined);
  assert.equal(noticeInputError('안내입니다.'.repeat(400)), undefined);
  assert.equal(noticeInputError('안내입니다.'.repeat(401)), 'segment-limit');
  assert.equal(noticeInputError('학교 안내.\n2026.12.10 오후에 모입니다.'), undefined);
  assert.equal(engine.compareChangedSentences('', '학교에서 만납니다.', 2, 1).cards.length, 1);
});
