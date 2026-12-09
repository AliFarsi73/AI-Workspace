import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAppServer } from './server.mjs';
import { mockFeedback, mockReply } from './mock-service.mjs';

const colleague = JSON.parse(await readFile(new URL('../content/colleague.json', import.meta.url), 'utf8'));
const lesson = colleague.levels.A2;

test('simulated recording requires confirmation without advancing the exercise', () => {
  assert.deepEqual(mockReply(lesson, { turn: 0, kind: 'unclear' }), { status: 'unclear' });
  assert.equal(mockReply(lesson, { turn: 0, kind: 'recorded' }).status, 'confirm');
  assert.equal(mockReply(lesson, { turn: 0, kind: 'sample' }).status, 'accepted');
  assert.deepEqual(mockReply(lesson, { turn: 0, kind: 'confirmed', text: ' Hallo! ' }),
    { status: 'accepted', text: 'Hallo!', translation: null });
});

test('rejects invalid turns and oversized text', () => {
  assert.throws(() => mockReply(lesson, { turn: -1, kind: 'sample' }), { status: 400 });
  assert.throws(() => mockReply(lesson, { turn: 0, kind: 'confirmed', text: 'a'.repeat(501) }), { status: 400 });
});

test('feedback follows accepted lines and claims the scripted achievement only after matching every turn', () => {
  const fixtures = lesson.turns.map(turn => turn.sample.text);
  const full = mockFeedback(lesson, fixtures);
  assert.equal(full.complete, true);
  assert.deepEqual(full.positive, lesson.feedback.praise);
  assert.equal(full.corrections[0].source, fixtures[0]);

  const partial = mockFeedback(lesson, [fixtures[0]]);
  assert.equal(partial.complete, false);
  assert.notDeepEqual(partial.positive, lesson.feedback.praise);
  assert.equal(partial.corrections[0].source, fixtures[0]);
  assert.deepEqual(mockFeedback(lesson, ['Hallo', 'Ja', 'Tschüss']).corrections, []);
  assert.notDeepEqual(mockFeedback(lesson, [fixtures[0], 'Ja', 'Tschüss']).positive, lesson.feedback.praise);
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
