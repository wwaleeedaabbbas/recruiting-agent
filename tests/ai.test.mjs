import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cvReading, faqPick } from '../public/ai-rules.js';
import { FAQ } from '../public/engine.js';

test('only quotes that really appear in the CV are shown', () => {
  const r = cvReading({ summary: 's', evidence: [{ id: 'sup', quote: 'Led a  team of 8' }, { id: 'safety', quote: 'NEBOSH diploma' }, { id: 'age', quote: 'led a team' }], questions: ['a', 'b', 'c', 'd'] }, 'I led a team of 8 at the depot.', ['sup', 'safety']);
  assert.deepEqual(r.evidence.map((e) => e.id), ['sup']);
  assert.equal(r.questions.length, 3);
});
test('answers are always the approved wording', () => {
  assert.equal(faqPick({ id: 'pay', answer: 'a million' }, FAQ).a, FAQ[0].a);
  assert.equal(faqPick({ id: 'nope' }, FAQ), null);
});
