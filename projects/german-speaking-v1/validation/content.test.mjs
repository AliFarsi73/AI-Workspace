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

function assertFeedback(value, label) {
  assertBilingual(value?.text, value?.translation, label);
}

test('R01, R04 and R05: every lesson has distinct feedback, grounded models and local recognition examples', async t => {
  for (const id of scenarios) {
    await t.test(id, async () => {
      const fixture = JSON.parse(await readFile(new URL(`../content/${id}.json`, import.meta.url), 'utf8'));
      assert.equal(fixture.id, id);
      assert.deepEqual(Object.keys(fixture.levels).sort(), ['A2', 'B1']);
      assert.notEqual(fixture.levels.A2.goal.text, fixture.levels.B1.goal.text);

      for (const [level, entry] of Object.entries(fixture.levels)) {
        const name = `${id} ${level}`;
        assertFeedback(entry.goal, name);
        assertBilingual(entry.prep.question, entry.prep.translation, name);
        assert.ok(entry.prep.options.length >= 2, `${name}: multiple answer choices`);
        assert.ok(Number.isInteger(entry.prep.correctIndex), `${name}: stored answer is an index`);
        assert.ok(entry.prep.options[entry.prep.correctIndex], `${name}: stored answer exists`);
        for (const option of entry.prep.options) {
          assertFeedback(option, name);
          assertFeedback(option.feedback, `${name}: choice has an individual explanation`);
        }
        assert.equal(new Set(entry.prep.options.map(option => option.feedback.text)).size, entry.prep.options.length,
          `${name}: each preparation option receives a different explanation`);

        assert.ok(entry.turns.length > 1, `${name}: multiple dialogue turns`);
        const recognized = [];
        for (const [index, turn] of entry.turns.entries()) {
          const label = `${name} turn ${index + 1}`;
          for (const item of [turn, turn.sample, turn.help, turn.expectation, turn.recovery]) {
            assertFeedback(item, label);
          }
          if (turn.acknowledgment || index === entry.turns.length - 1) {
            assertFeedback(turn.acknowledgment, `${label}: final closing cue`);
          }
          assert.notEqual(turn.help.text, turn.text, `${label}: simplification changes the prompt`);
          assert.ok(turn.choices.length >= 3, `${label}: correct and plausible alternatives exist`);
          const correct = turn.choices.filter(choice => choice.correct === true);
          assert.equal(correct.length, 1, `${label}: model is unambiguous`);
          assert.equal(correct[0].text, turn.sample.text, `${label}: guided model agrees with checked choice`);
          for (const option of turn.choices) {
            assertFeedback(option, label);
            assertFeedback(option.feedback, `${label}: dialogue choice has individual feedback`);
          }
          assert.ok(turn.accepted.length >= 2, `${label}: more than one prepared pattern can succeed`);
          for (const variant of turn.accepted) assertFeedback(variant, label);
          const accepted = [turn.sample, ...turn.accepted].map(item => item.text);
          for (const wrong of turn.choices.filter(choice => !choice.correct)) {
            assert.ok(!accepted.includes(wrong.text), `${label}: distractor cannot also be accepted`);
          }
          recognized.push(...accepted);
        }

        assertFeedback(entry.feedback.praise, name);
        assert.ok(entry.feedback.corrections.length <= 2, `${name}: at most two corrections`);
        for (const correction of entry.feedback.corrections) {
          assert.ok(recognized.includes(correction.source), `${name}: correction quotes a genuine recognized answer`);
          assert.notEqual(correction.source, correction.replacement, `${name}: correction offers improved phrasing`);
          assertBilingual(correction.source, correction.sourceTranslation, name);
          assertBilingual(correction.replacement, correction.replacementTranslation, name);
          assertBilingual(correction.explanation, correction.translation, name);
        }
      }
    });
  }
});
