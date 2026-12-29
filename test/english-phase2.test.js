import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareReadingOrder } from '../src/english-notices.js';

function bothWays(original, revised, grade, room, check) {
  for (const [left, right] of [[original, revised], [revised, original]]) {
    const result = compareReadingOrder(left, right, grade, room);
    for (const card of [...result.defaultCards, ...result.otherGradeCards]) {
      for (const [source, spans] of [[left, card.original], [right, card.revised]]) {
        for (const span of spans) {
          assert.equal(source.slice(span.start, span.end), span.text);
          for (const highlight of span.highlights) {
            assert.equal(source.slice(highlight.start, highlight.end), highlight.text);
          }
        }
      }
    }
    check(result);
  }
}

// Superseding owner instruction: retained clock boundaries must remain uncertain.
test('time abbreviation before arbitrary uppercase sentence starters remains visible with exact offsets', () => {
  const starters = ['Visitors', 'Doors', 'Orange', 'Pack', 'Librarians', 'Everyone',
    'Keep', 'Tickets', 'Water', 'Buses', 'Children', 'Safely', 'Artwork', 'Lunch',
    'Chairs', 'Quietly', 'Pick', 'Volunteers', 'Notices', 'Snacks', 'Headphones',
    'Outside', 'Tomorrow', 'Remember'];
  for (const word of starters) {
    for (const abbreviation of ['a.m.', 'p.m.']) {
      const original = '  Grade 5 students meet at 8 ' + abbreviation + '  ' + word + ' remain near the red gate.';
      const revised = original.replace('8 ', '9 ').replace('red', 'blue');
      bothWays(original, revised, 2, 1, result => {
        assert.equal(result.defaultCards.length, 1, word);
        assert.equal(result.otherGradeCards.length, 0, word);
        assert.equal(result.defaultCards[0].audienceUnspecified, true);
        assert.ok(result.defaultCards[0].original[0].text.includes(abbreviation + '  ' + word));
        assert.equal(result.defaultCards[0].original[0].start, 2);
      });
    }
  }
});

test('time continuations retain exact text and uncertain scope', () => {
  for (const continuation of ['Monday', 'Thursday', 'Mon. in the foyer', 'January 12', 'Jan. 12', 'May 3', 'July 8', 'PST', 'PT', 'UTC', 'AKDT', 'Room 9', 'Room 17', 'on Monday morning', 'PT on Monday', 'Monday, July 8', 'in Room 9', 'at the main gate']) {
    const original = 'Grade 5 students meet at 8 a.m. ' + continuation + '.';
    const revised = original.replace('8 ', '9 ');
    bothWays(original, revised, 2, 1, result => {
      assert.equal(result.defaultCards.length, 1, continuation);
      assert.equal(result.otherGradeCards.length, 0, continuation);
      assert.equal(result.defaultCards[0].audienceUnspecified, true);
      assert.equal(result.defaultCards[0].original.length, 1);
      assert.ok(result.defaultCards[0].original[0].text.endsWith(continuation + '.'));
    });
  }
});

test('simple lowercase clock location preserves scope while uncertain starters remain visible', () => {
  for (const location of ['gym', 'library', 'hall', 'foyer']) {
    const original = `Grade 5:\nMeet at 8 a.m. in the ${location}.`;
    const revised = original.replace('8 ', '9 ');
    bothWays(original, revised, 5, 1, result => {
      assert.equal(result.defaultCards.length, 1);
      assert.equal(result.defaultCards[0].tier, 1);
      assert.equal(result.defaultCards[0].audienceUnspecified, false);
    });
    bothWays(original, revised, 2, 1, result => {
      assert.equal(result.defaultCards.length, 0);
      assert.equal(result.otherGradeCards.length, 1);
    });
  }
  for (const suffix of [' "in the gym.', ' “in the gym.”', ' (in the gym.)',
    ' In the gym.', ' remember to bring a bag.', ' in the foyer doors open at noon.']) {
    const original = 'Grade 5:\nMeet at 8 a.m.' + suffix + '\nCarry red bags.';
    const revised = original.replace('8 ', '9 ').replace('red', 'blue');
    bothWays(original, revised, 2, 1, result => {
      assert.equal(result.otherGradeCards.length, 0, suffix);
      assert.equal(result.defaultCards.length, 2, suffix);
      assert.ok(result.defaultCards.every(card => card.audienceUnspecified), suffix);
    });
  }
});

test('timing-like sentence starters keep general edits visible', () => {
  for (const [before, after] of [
    ['Tuesday is a holiday.', 'Tuesday is a regular day.'],
    ['Room 12 opens at noon.', 'Room 12 opens at dusk.'],
    ['May we use red folders?', 'May we use blue folders?'],
    ['PT volunteers wear red.', 'PT volunteers wear blue.'],
    ['July 8 is a holiday.', 'July 8 is a regular day.'],
    ['in the foyer doors open at noon.', 'in the foyer doors open at dusk.'],
  ]) {
    bothWays('Grade 6 students meet at 8 a.m. ' + before,
      'Grade 6 students meet at 8 a.m. ' + after, 2, 1, result => {
        assert.ok(result.defaultCards.some(card => card.original.some(span =>
          span.text.endsWith(before) || span.text.endsWith(after))), before);
        assert.equal(result.otherGradeCards.length, 0, before);
      });
  }
});

test('unresolved clock boundaries keep general edits visible with exact offsets', () => {
  for (const suffix of [
    ' “Parking is free.”', ' "Parking is free."', " 'Parking is free.'",
    ' ‘Parking is free.’', ' (Parking is free.)', ' [Parking is free.]',
    '” Parking is free.', '\") Parking is free.', '“Parking is free.”',
    'Parking is free.', ' parking is free.', 'parking is free.',
  ]) {
    const original = 'Grade 6 students meet at 7 a.m.' + suffix;
    const revised = original.replace('free', 'limited');
    bothWays(original, revised, 2, 1, result => {
      assert.ok(result.defaultCards.some(card => card.original.some(span => /Parking is|parking is/.test(span.text))), suffix);
      assert.equal(result.otherGradeCards.length, 0, suffix);
    });
  }
});

test('general ranking gives explicit grade precedence over class number', () => {
  const lines = [
    'Grade 6 Class 1 students must wear red hats.',
    'Meet in Room 1 by the red gate.',
    'Room 1 students must bring red folders.',
    'Grade 2 Class 3 students must wear red hats.',
  ];
  // Use independent anchored changes so the one-sided explicit audience stays visible.
  const anchor = '\nThe bell rings.\n';
  bothWays(['', ...lines.slice(1)].join(anchor), lines.map(line => line.replace('red', 'blue')).join(anchor), 2, 1, result => {
    assert.deepEqual(result.defaultCards.map(card => (card.original[0] ?? card.revised[0]).text.replace('blue', 'red')), [lines[2], lines[3], lines[1], lines[0]]);
    assert.equal(result.otherGradeCards.length, 0);
  });
});

test('ambiguous abbreviation boundaries clear inherited grade and remain visible', () => {
  for (const suffix of ['Jan. Visitors', 'No. Tickets', 'St. Doors', 'Dr. Children',
    'Jan. “Visitors', 'No. "Tickets', "St.'Doors", 'Dr. ‘children']) {
    const original = 'Grade 5:\r\nMeet near ' + suffix + ' use the red entrance.\r\nBring a small bag.';
    const revised = original.replace('red', 'blue').replace('small', 'large');
    bothWays(original, revised, 2, 1, result => {
      assert.equal(result.otherGradeCards.length, 0, suffix);
      assert.equal(result.defaultCards.length, 2);
      assert.ok(result.defaultCards.every(card => card.audienceUnspecified));
    });
  }
  bothWays('Grade 5 students will meet Dr. Visitors from Grade 2 carry red bags.',
    'Grade 5 students will meet Dr. Visitors from Grade 2 carry blue bags.', 1, 1, result => {
      assert.equal(result.otherGradeCards.length, 0);
      assert.equal(result.defaultCards.length, 1);
      assert.equal(result.defaultCards[0].audienceUnspecified, true);
    });
});

test('general cards rank audience mentions anywhere, stably, with room locations neutral', () => {
  const lines = [
    'The Grade 5 concert needs red signs.',
    'Meet in Room 2 by the red gate.',
    'Forms for Class 3 need red stamps.',
    'The Grade 2 hallway needs red signs.',
    'The office needs red pencils.',
    'Collect red folders for Class 1.',
    'All grades will receive red badges.',
    'Grade 2 students must wear red hats.',
    'Grade 5 students must wear red hats.',
  ];
  for (const [input, order] of [
    [[0, 1, 2, 3, 4, 5, 6, 7, 8], [7, 3, 5, 1, 4, 6, 0, 2]],
    [[2, 5, 6, 0, 8, 4, 7, 3, 1], [7, 5, 3, 6, 4, 1, 2, 0]],
  ]) {
    const original = input.map(index => lines[index]).join('\n');
    const revised = original.replaceAll('red', 'tan');
    bothWays(original, revised, 2, 1, result => {
      assert.deepEqual(result.defaultCards.map(card => lines.indexOf(card.original[0].text.replace('tan', 'red'))), order);
      assert.equal(result.otherGradeCards.length, 1);
      assert.equal(result.otherGradeCards[0].original[0].text.replace('tan', 'red'), lines[8]);
    });
  }
});

test('fold only definite disjoint audiences in both editions', () => {
  const cases = [
    ['Grades 4–6: Bring a red bag.', 'Grades 4–6: Bring a blue bag.', true],
    ['Grades 4, 5 and 6 will wear red.', 'Grades 4, 5 and 6 will wear blue.', true],
    ['Grades 2 and 5 will wear red.', 'Grades 2 and 5 will wear blue.', false],
    ['Grade 5 students will invite Grade 6 students.', 'Grade 5 students will invite Grade 4 students.', false],
    ['Grade 5 hallway opens at noon.', 'Grade 5 hallway opens at dusk.', false],
    ['Grade 5 concert begins at noon.', 'Grade 5 concert begins at dusk.', false],
    ['Grade 5 Room 2 is closed until noon.', 'Grade 5 Room 2 is closed until dusk.', false],
    ['Grade 5 students will visit K-2.', 'Grade 5 students will visit K-3.', false],
    ['Grade 5 students must bring a pen.', 'Bring a pencil.', false],
    ['Grade 5 students must bring a pen.', 'Grade 2 students must bring a pencil.', false],
    ['Grade 5 students must bring a pen.', '', false],
    ['Grade 5 students must bring a pen.', 'Grade 5 students must bring a pencil. Everyone will get a badge.', false],
    ['Grade 5 students must bring a pen.', 'Grade 5 students must bring a pencil. Grade 6 students must bring a badge.', true],
    ['Grade 5:\nMeet in Room 6 at noon.', 'Grade 5:\nMeet in Room 6 at dusk.', true],
    ['Grade 5:\nEveryone must bring a red bag.\nWear red.', 'Grade 5:\nEveryone must bring a blue bag.\nWear blue.', false],
    ['Grade 5:\nGrade 6 concert begins at noon.\nWear red.', 'Grade 5:\nGrade 6 concert begins at dusk.\nWear blue.', false],
    ['Grade 5:\n\nWear red.', 'Grade 5:\n\nWear blue.', false],
    ['Grade 5:\nSchoolwide:\nWear red.', 'Grade 5:\nSchoolwide:\nWear blue.', false],
    ['Grade 5:\nRoom 2 is closed until noon.\nWear red.', 'Grade 5:\nRoom 2 is closed until dusk.\nWear blue.', false],
    ['Grade 5:\nAll grades except Grade 2 may wear red.\nWear red.', 'Grade 5:\nAll grades except Grade 2 may wear blue.\nWear blue.', false],
    ['Grade 5:\nK-2 concert begins at noon.\nWear red.', 'Grade 5:\nK-2 concert begins at dusk.\nWear blue.', false],
    ['Grade 5:\nClass 1:\nWear red.', 'Grade 5:\nClass 1:\nWear blue.', true],
    ['Grade 5:\nAll grades: Wear red.\nCollect red tokens.', 'Grade 5:\nAll grades: Wear blue.\nCollect blue tokens.', false],
  ];
  for (const [original, revised, fold] of cases) {
    bothWays(original, revised, 2, 1, result => {
      assert.equal(result.otherGradeCards.length > 0, fold, original);
      assert.equal(result.defaultCards.length > 0, !fold, original);
      assert.ok([...result.defaultCards, ...result.otherGradeCards].length);
    });
  }
});

test('fresh headings establish scope again after an unresolved boundary', () => {
  const original = 'Grade 5:\nMeet Dr. Visitors need red badges.\nCarry red bags.\nGrade 6:\nWear red hats.';
  const revised = original.replaceAll('red', 'blue');
  bothWays(original, revised, 2, 1, result => {
    assert.equal(result.defaultCards.length, 2);
    assert.equal(result.otherGradeCards.length, 1);
    assert.ok(result.defaultCards.every(card => card.audienceUnspecified));
    assert.match(result.otherGradeCards[0].original[0].text, /^Wear /);
  });
});

test('unequal replacements and one-sided changes preserve every changed span', () => {
  for (const [original, revised, folded] of [
    ['Grade 5 students will wear red.', 'Grade 5 students will wear blue. Grade 6 students will bring a scarf.', true],
    ['Grade 5 students will wear red.', 'Grade 5 students will wear blue. Collect tickets at noon.', false],
    ['Grade 5 students will wear red. Grade 6 students will carry bags.', '', false],
  ]) {
    bothWays(original, revised, 2, 1, result => {
      const cards = folded ? result.otherGradeCards : result.defaultCards;
      assert.equal(cards.length, 1);
      const card = cards[0];
      const text = span => span.map(item => item.text).join(' ');
      assert.ok((text(card.original) === original && text(card.revised) === revised) ||
        (text(card.original) === revised && text(card.revised) === original));
    });
  }
});

test('seeded structural boundary matrix preserves changed spans in the default view', () => {
  const seed = 0x51c0ffee;
  let state = seed;
  const pick = values => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return values[Math.floor(state / 0x100000000 * values.length)];
  };
  const failures = [];
  const count = 1536;
  for (let i = 0; i < count; i++) {
    const grade = pick([3, 4, 5, 6]);
    const newline = pick(['\n', '\r\n']);
    const heading = pick([true, false]);
    const prefix = heading ? `Grade ${grade}:${newline}Meet at ` : `Grade ${grade} students meet at `;
    const boundary = pick(['8 a.m.', '8 p.m.', 'Dr.', 'Jan.', 'No.', 'St.', 'noon.', 'noon?', 'noon!', 'noon。', 'noon？', 'noon！', 'noon．']);
    const starter = pick(['Tuesday', 'May', 'Room 12', 'UTC', '42', 'Ωmega', `Z${state.toString(36)}`]);
    const [opening, closing] = pick([[' ', ''], ['  “', '”'], [' (', ')'], [' [', ']'], ['” ', ''], ['”) ', ''], ['\t', '']]);
    const change = `${starter} displays crimson${i} notices`;
    const edited = change.replace('crimson', 'azure');
    const suffix = pick(['.', '?', '!', '。']);
    const row = `${prefix}${boundary}${opening}${change}${suffix}${closing}`;
    const anchor = `The bell rings.${newline}${newline}`;
    const original = pick([true, false]) ? anchor + row : row + newline + newline + anchor;
    const revised = original.replace(change, edited);
    try {
      bothWays(original, revised, 2, 1, result => {
        for (const token of [`crimson${i}`, `azure${i}`]) {
          const spans = cards => cards.flatMap(card => [...card.original, ...card.revised]);
          assert.ok(spans(result.defaultCards).some(span => span.text.includes(token)), token);
          assert.ok(!spans(result.otherGradeCards).some(span => span.text.includes(token)), token);
        }
      });
    } catch (error) {
      failures.push({ i, original, reason: error.message });
    }
  }
  console.log(`boundary matrix seed=${seed} cases=${count} passed=${count - failures.length} failed=${failures.length}`);
  assert.equal(failures.length, 0, JSON.stringify(failures.slice(0, 5)));
});

test('uncertain explicit chosen-grade mentions rank early without recovering scope', () => {
  const original = [
    'Grade 5 students meet at 8 a.m. Tuesday.',
    'The office has red notices.',
    'Grade 2 students meet at 8 a.m. Tuesday.',
    'Grade 6 students must wear red hats.',
  ].join('\r\n');
  const revised = original.replaceAll('8 a.m.', '9 a.m.').replaceAll('red', 'blue');
  bothWays(original, revised, 2, 1, result => {
    assert.deepEqual(result.defaultCards.map(card => card.original[0].text.split(' ').slice(0, 2).join(' ')),
      ['Grade 2', 'The office', 'Grade 5']);
    assert.ok(result.defaultCards.every(card => card.audienceUnspecified && card.tier === 2));
    assert.equal(result.otherGradeCards.length, 1);
    assert.match(result.otherGradeCards[0].original[0].text, /^Grade 6 /);
  });
});
