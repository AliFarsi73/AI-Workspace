import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAppServer } from './server.mjs';
import { mockFeedback, mockReply } from './mock-service.mjs';

const colleague = JSON.parse(await readFile(new URL('../content/colleague.json', import.meta.url), 'utf8'));
const lesson = colleague.levels.A2;

test('keeps irrelevant, negated, and empty written attempts in the current turn', () => {
  const turn = lesson.turns[0];
  const submit = text => mockReply(lesson, { turn: 0, kind: 'written', text });
  for (const text of ['Mars ist rot.', 'Banane Banane.', 'Ich will die Aufgabe nicht verstehen.']) {
    const result = submit(text);
    assert.equal(result.status, 'rejected');
    assert.equal(result.solution.text, turn.sample.text);
    assert.ok(result.solution.translation);
  }
  assert.equal(submit('   ').status, 'empty');
  assert.equal(submit(turn.sample.text).status, 'accepted');
  assert.equal(submit(turn.sample.text.toLocaleUpperCase('de-DE')).status, 'accepted');
  assert.throws(() => mockReply(lesson, { turn: 0, kind: 'recorded' }), { status: 400 });
});

test('rejects invalid turns and oversized text', () => {
  assert.throws(() => mockReply(lesson, { turn: -1, kind: 'sample' }), { status: 400 });
  assert.throws(() => mockReply(lesson, { turn: 0, kind: 'written', text: 'a'.repeat(501) }), { status: 400 });
});

test('credits only a complete checked written path and rejects fabricated reply history', () => {
  const written = lesson.turns.map(turn => ({ kind: 'written', text: turn.sample.text }));
  const full = mockFeedback(lesson, written);
  assert.equal(full.complete, true);
  assert.equal(full.credit, true);
  assert.deepEqual(full.positive, lesson.feedback.praise);

  const partial = mockFeedback(lesson, written.slice(0, 1));
  assert.equal(partial.complete, false);
  assert.equal(partial.credit, false);
  assert.equal(mockFeedback(lesson, lesson.turns.map(() => ({ kind: 'sample' }))).credit, false);
  const choices = lesson.turns.map(turn => ({ kind: 'choice', choice: turn.choices.findIndex(choice => choice.correct) }));
  assert.equal(mockFeedback(lesson, choices).credit, false);
  assert.throws(() => mockFeedback(lesson, [written[0], { kind: 'written', text: 'Mars ist rot.' }]), { status: 400 });
});

test('serves bundled audio, byte ranges, and bounded JSON', async t => {
  const server = createAppServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const fixture = `${origin}/audio/colleague-a2-1-main.mp3`;
  const full = await fetch(fixture, { method: 'HEAD' });
  assert.equal(full.status, 200);
  assert.equal(full.headers.get('content-type'), 'audio/mpeg');
  const bytes = Number(full.headers.get('content-length'));
  assert.ok(bytes > 1000);

  const part = await fetch(fixture, { headers: { Range: 'bytes=0-23' } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('content-range'), `bytes 0-23/${bytes}`);
  assert.equal((await part.arrayBuffer()).byteLength, 24);

  const invalid = await fetch(fixture, { headers: { Range: `bytes=${bytes}-` } });
  assert.equal(invalid.status, 416);
  await invalid.arrayBuffer();

  const request = await fetch(`${origin}/api/mock/turn`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'a'.repeat(13_000) }),
  });
  assert.equal(request.status, 413);
  await request.json();
});
