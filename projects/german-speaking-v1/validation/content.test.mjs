import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const scenarios = process.env.VALIDATION_SLICE === 'colleague'
  ? ['colleague']
  : ['colleague', 'teacher', 'appointment'];

function assertBilingual(text, translation, label) {
  assert.equal(typeof text, 'string', `${label}: German text exists`);
  assert.ok(text.trim().length > 0, `${label}: German text is nonempty`);
  assert.equal(typeof translation, 'string', `${label}: Persian translation exists`);
  assert.match(translation, /\p{Script=Arabic}/u, `${label}: translation contains Persian script`);
}

test('C02–C06: bilingual fixtures are complete and corrections use actual sample replies', async t => {
  for (const id of scenarios) {
    await t.test(id, async () => {
      const fixture = JSON.parse(await readFile(new URL(`../content/${id}.json`, import.meta.url), 'utf8'));
      assert.equal(fixture.id, id);
      assert.deepEqual(Object.keys(fixture.levels).sort(), ['A2', 'B1']);
      assert.notEqual(fixture.levels.A2.goal.text, fixture.levels.B1.goal.text);

      for (const [level, entry] of Object.entries(fixture.levels)) {
        const name = `${id} ${level}`;
        assertBilingual(entry.goal.text, entry.goal.translation, name);
        assertBilingual(entry.prep.question, entry.prep.translation, name);
        assert.ok(entry.prep.options.length >= 2, `${name}: multiple answer choices`);
        assert.ok(Number.isInteger(entry.prep.correctIndex), `${name}: stored answer is an index`);
        assert.ok(entry.prep.options[entry.prep.correctIndex], `${name}: stored answer exists`);
        for (const option of entry.prep.options) assertBilingual(option.text, option.translation, name);
        assertBilingual(entry.prep.feedback.text, entry.prep.feedback.translation, name);

        assert.ok(entry.turns.length > 1, `${name}: multiple dialogue turns`);
        for (const turn of entry.turns) {
          assertBilingual(turn.text, turn.translation, name);
          assertBilingual(turn.sample.text, turn.sample.translation, name);
          assertBilingual(turn.help.text, turn.help.translation, name);
          assert.notEqual(turn.help.text, turn.text, `${name}: simplification changes the prompt`);
        }

        assertBilingual(entry.feedback.praise.text, entry.feedback.praise.translation, name);
        assert.ok(entry.feedback.corrections.length <= 2, `${name}: at most two corrections`);
        for (const correction of entry.feedback.corrections) {
          assert.ok(entry.turns.some(turn => turn.sample.text === correction.source),
            `${name}: correction quotes a genuine sample reply`);
          assert.notEqual(correction.source, correction.replacement, `${name}: correction offers improved phrasing`);
          assertBilingual(correction.source, correction.sourceTranslation, name);
          assertBilingual(correction.replacement, correction.replacementTranslation, name);
          assertBilingual(correction.explanation, correction.translation, name);
        }
      }
    });
  }
});
