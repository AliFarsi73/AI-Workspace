import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createAppServer } from '../app/server.mjs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = Number(process.env.VALIDATION_PORT ?? 0);
let origin;
let browser;
let server;

before(async () => {
  server = createAppServer();
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  origin = `http://localhost:${server.address().port}`;

  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
    args: ['--no-sandbox', '--use-fake-device-for-media-stream'],
  });
});

after(async () => {
  await browser?.close();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
});

async function withPage(check, { mobile = false, microphone = false, init, fakeLive } = {}) {
  const context = await browser.newContext(mobile ? devices['iPhone 13'] : {});
  const externalRequests = [];
  const pageErrors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(7_500);

  try {
    await context.route('**/*', route => {
      const requestURL = new URL(route.request().url());
      if (requestURL.origin === origin) {
        if (fakeLive && requestURL.pathname.startsWith('/api/live/')) return fakeLive(route, requestURL.pathname);
        return route.continue();
      }
      externalRequests.push(`${requestURL.origin}${requestURL.pathname}`);
      return route.abort('blockedbyclient');
    });
    if (microphone) await context.grantPermissions(['microphone'], { origin });
    if (init) await page.addInitScript(init);
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.goto(origin);

    await check(page);
    assert.deepEqual(externalRequests, [], 'Browser requests stayed within the local origin');
    assert.deepEqual(pageErrors, [], 'The browser reported no uncaught application errors');
  } finally {
    await context.close();
  }
}

test('C01 and C09: fresh local browser opens German practice without external requests', async () => {
  await withPage(async page => {
    assert.match(await page.locator('html').getAttribute('lang') ?? '', /^de(?:-|$)/i);
    assert.ok(await page.getByRole('main').isVisible(), 'Main landmark is visible');
    assert.equal(await page.locator('input[type=password]').count(), 0, 'No password form');
  });
});

async function localJSON(path, data) {
  const response = await fetch(new URL(path, origin), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
  return { status: response.status, output: await response.json() };
}

test('R03, R04 and R07: the mock checks task fit before feedback or achievement credit', async () => {
  const response = await fetch(origin);
  assert.match(response.headers.get('content-security-policy') ?? '', /connect-src 'self'/);
  assert.match(response.headers.get('permissions-policy') ?? '', /microphone=\(self\)/);
  assert.equal(response.headers.get('cache-control'), 'no-store');

  const fixtures = await (await fetch(`${origin}/api/scenarios`)).json();
  assert.ok(fixtures.length > 0);
  for (const fixture of fixtures) {
    for (const [level, entry] of Object.entries(fixture.levels)) {
      const identity = { scenario: fixture.id, level };
      const replies = [];
      for (const [turn, step] of entry.turns.entries()) {
        const solution = step.choices.find(choice => choice.correct);
        assert.ok(solution);
        const base = { ...identity, turn, kind: 'written' };
        for (const text of ['Mars ist rot.', 'Banane Banane Banane.', '    ', `${solution.text} Nicht.`]) {
          const result = await localJSON('/api/mock/turn', { ...base, text });
          assert.equal(result.status, 200);
          assert.notEqual(result.output.status, 'accepted', `${fixture.id} ${level} turn ${turn + 1}: ${text}`);
          if (text.trim()) {
            assert.equal(result.output.status, 'rejected');
            assert.ok(result.output.feedback.text);
            assert.match(result.output.solution.translation, /\p{Script=Arabic}/u);
            assert.ok(result.output.hint.text);
          }
        }
        const wrongIndex = step.choices.findIndex(choice => !choice.correct);
        const wrong = await localJSON('/api/mock/turn', { ...identity, turn, kind: 'choice', choice: wrongIndex });
        assert.equal(wrong.output.status, 'rejected');
        assert.equal(wrong.output.feedback.text, step.choices[wrongIndex].feedback.text);
        const result = await localJSON('/api/mock/turn', { ...base, text: solution.text });
        assert.equal(result.output.status, 'accepted');
        replies.push({ text: result.output.text, kind: result.output.kind });
      }

      const genuine = await localJSON('/api/mock/feedback', { ...identity, turns: replies });
      assert.equal(genuine.status, 200);
      assert.equal(genuine.output.complete, true);
      assert.equal(genuine.output.credit, true);

      const incomplete = await localJSON('/api/mock/feedback', { ...identity, turns: replies.slice(0, 1) });
      assert.equal(incomplete.output.credit, false);
      const guidedReplies = entry.turns.map(() => ({ kind: 'sample' }));
      const guided = await localJSON('/api/mock/feedback', { ...identity, turns: guidedReplies });
      assert.equal(guided.output.complete, true);
      assert.equal(guided.output.credit, false);
      assert.deepEqual(guided.output.corrections, []);
      const unrelated = replies.toSpliced(1, 1, { text: 'Der Himmel ist blau.', kind: 'written' });
      const falseSuccess = await localJSON('/api/mock/feedback', { ...identity, turns: unrelated });
      assert.equal(falseSuccess.status, 400, 'The service itself refuses to credit unrelated answers');
    }
  }

  const identity = { scenario: 'colleague', level: 'A2' };
  const invalid = await localJSON('/api/mock/turn', { ...identity, turn: 999, kind: 'sample' });
  assert.equal(invalid.status, 400);
  const unknown = await localJSON('/api/mock/turn', { ...identity, scenario: 'missing', turn: 0, kind: 'sample' });
  assert.equal(unknown.status, 400);
  const oversized = await localJSON('/api/mock/turn', { ...identity, turn: 0, kind: 'written', text: 'a'.repeat(13_000) });
  assert.equal(oversized.status, 413);
});

const cases = [
  { id: 'colleague', level: 'A2', title: 'Mit einer Kollegin sprechen', answer: /Aufgabe noch einmal erklären/, goal: /vergleiche die Bestellung.*bis zehn Uhr/i, corrections: 1 },
  { id: 'colleague', level: 'B1', title: 'Mit einer Kollegin sprechen', answer: /Aufgabe soll ich zuerst erledigen/, goal: /Wenn ich einen Fehler finde.*Sonst bereite ich die Liste/i, corrections: 2 },
  { id: 'teacher', level: 'A2', title: 'Mit einer Lehrerin sprechen', answer: /Wie geht es meinem Kind/, goal: /jeden Abend fünf Minuten/i, corrections: 1 },
  { id: 'teacher', level: 'B1', title: 'Mit einer Lehrerin sprechen', answer: /ein Beispiel aus dem Unterricht/, goal: /Freitag passt.*zu Hause/i, corrections: 1 },
  { id: 'appointment', level: 'A2', title: 'Telefonisch einen Termin vereinbaren', answer: /Fahrrad ist kaputt.*Termin bekommen/, goal: /am Dienstag um fünfzehn Uhr/i, corrections: 1 },
  { id: 'appointment', level: 'B1', title: 'Telefonisch einen Termin vereinbaren', answer: /anderen Nachmittag noch einen Termin/, goal: /am Donnerstag um sechzehn Uhr/i, corrections: 1 },
];

const slice = process.env.VALIDATION_SLICE === 'colleague'
  ? cases.filter(item => item.id === 'colleague')
  : cases;

async function fitViewport(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true,
    'The view fits without document-wide horizontal scrolling');
}

async function disabledReason(page, button, pattern) {
  assert.ok(await button.isDisabled());
  const ids = await button.getAttribute('aria-describedby');
  assert.ok(ids, 'Disabled action refers to its visible explanation');
  const reason = page.locator(`#${ids.split(' ')[0]}`);
  assert.ok(await reason.isVisible());
  assert.match(await reason.textContent(), pattern);
}

async function startDialogue(page, item, { keyboard = false } = {}) {
  const selector = page.getByRole('button', { name: item.level, exact: true });
  await selector.click();
  assert.equal(await selector.getAttribute('aria-pressed'), 'true');

  const launch = page.getByRole('button', { name: `Übung starten: ${item.title}` });
  if (keyboard) await launch.press('Enter');
  else await launch.click();
  await page.getByRole('heading', { name: 'Kurze Vorbereitung' }).waitFor();

  const preparation = page.getByRole('region', { name: 'Kurze Vorbereitung' });
  assert.equal(await preparation.locator('details[open]').count(), 0, 'Preparation translations begin hidden');
  await preparation.locator('fieldset summary').first().click();
  assert.match(await preparation.locator('details[open] [lang=fa][dir=rtl]').textContent(), /\p{Script=Arabic}/u);

  const start = page.getByRole('button', { name: 'Gespräch starten' });
  const grade = page.getByRole('button', { name: 'Antwort prüfen' });
  await disabledReason(page, start, /Wähle zuerst eine Antwort/);
  await disabledReason(page, grade, /Wähle zuerst eine Antwort/);
  const radios = preparation.getByRole('radio');
  const correct = preparation.getByRole('radio', { name: item.answer });
  const correctValue = await correct.getAttribute('value');
  const distractor = radios.nth(correctValue === '0' ? 1 : 0);
  await distractor.check();
  await disabledReason(page, start, /Prüfe deine ausgewählte Antwort/);
  await grade.click();
  const response = page.getByRole('region', { name: 'Rückmeldung zur Vorbereitung' });
  await response.getByRole('heading', { name: 'Diese Antwort passt hier nicht' }).waitFor();
  assert.match(await response.innerText(), item.answer, 'Incorrect preparation supplies the right model');
  const explanation = await response.locator(':scope > p').first().textContent();
  assert.ok(explanation.trim().length > 20);
  assert.doesNotMatch(explanation, /Versuch es noch einmal. Welche Antwort passt zur Situation/);
  if (item.id === 'colleague' && item.level === 'A2') assert.match(explanation, /Pause/);
  assert.equal(await response.locator('details[open]').count(), 0);
  await response.getByText('Übersetzung der passenden Antwort anzeigen', { exact: true }).click();
  assert.match(await response.locator('details[open] [lang=fa][dir=rtl]').textContent(), /\p{Script=Arabic}/u);
  await disabledReason(page, start, /passende Antwort/i);

  if (keyboard) {
    await correct.press('Space');
    await grade.press('Enter');
    await start.press('Enter');
  } else {
    await correct.check();
    await grade.click();
    await start.click();
  }

  await page.getByText('Runde 1 von 3', { exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { name: 'Deine Rückmeldung' }).count(), 0);
}

async function checkWrittenMode(page) {
  const mode = page.getByRole('button', { name: 'Selbst schreiben' });
  if (await mode.getAttribute('aria-pressed') !== 'true') await mode.click();
  const textbox = page.getByRole('textbox', { name: 'Deine Textantwort' });
  await textbox.waitFor();
  assert.match(await page.locator('#text-help').textContent(), /vorbereitete Formulierungen/);
  if (!(await textbox.inputValue()).trim()) {
    await disabledReason(page, page.getByRole('button', { name: 'Textantwort prüfen' }), /Gib zuerst eine Antwort ein/);
  }
  return textbox;
}

async function completeTurn(page, turn, text) {
  const textbox = await checkWrittenMode(page);
  await textbox.fill(text);
  await page.getByRole('button', { name: 'Textantwort prüfen' }).click();
  await page.getByText(turn < 3 ? `Runde ${turn + 1} von 3` : 'Dialog beendet', { exact: true }).waitFor();
  const echo = page.locator('.echo');
  assert.match(await echo.innerText(), /Deine letzte Textantwort/);
  if (turn === 3) await page.locator('.partner-reaction').waitFor();
}

async function noCompletion(page) {
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), [],
    'Incomplete or guided practice does not create stored achievement');
}

for (const item of slice) {
  test(`R01–R05 and R07: ${item.id} ${item.level} checks learner wording before credit`, async () => {
    const fixtures = await (await fetch(`${origin}/api/scenarios`)).json();
    const scenario = fixtures.find(fixture => fixture.id === item.id).levels[item.level];
    await withPage(async page => {
      await startDialogue(page, item, { keyboard: item.id === 'colleague' && item.level === 'A2' });
      await fitViewport(page);
      const dialogue = page.getByRole('region', { name: 'Gespräch', exact: true });
      const transcript = dialogue.locator('#cue-text');
      const support = dialogue.locator('details summary').first();
      assert.equal(await transcript.isVisible(), false, 'German transcript starts hidden');
      assert.equal(await dialogue.locator('details[open]').count(), 0, 'Conversation Persian starts hidden');
      await support.click();
      assert.match(await dialogue.locator('details[open] [lang=fa][dir=rtl]').textContent(), /\p{Script=Arabic}/u);
      assert.equal(await transcript.isVisible(), false, 'Persian reveals without opening the German transcript');
      await support.click();
      await dialogue.getByRole('button', { name: 'Text anzeigen' }).click();
      assert.equal(await transcript.isVisible(), true);
      assert.equal(await dialogue.locator('details[open]').count(), 0, 'German reveals without opening Persian');
      const original = await transcript.textContent();

      await dialogue.getByRole('button', { name: 'Einfacher bitte' }).click();
      assert.notEqual(await transcript.textContent(), original, 'Simplification changes the prompt');
      await page.getByText('Runde 1 von 3', { exact: true }).waitFor();
      await dialogue.getByRole('button', { name: 'Original anhören' }).click();
      assert.equal(await transcript.textContent(), original);
      await disabledReason(page, page.getByRole('button', { name: 'Gespräch beenden' }), /nach der ersten passenden Antwort/);

      const firstText = await checkWrittenMode(page);
      await firstText.fill('Mars ist rot.');
      await page.getByRole('button', { name: 'Textantwort prüfen' }).click();
      const rejection = page.getByRole('region', { name: 'Rückmeldung zur Antwort' });
      await rejection.getByRole('heading', { name: 'Diese Formulierung erkennt die Demo noch nicht' }).waitFor();
      assert.match(await rejection.innerText(), /Passende Antwort/);
      assert.equal(await rejection.locator('details[open]').count(), 0);
      await rejection.getByText('Übersetzung der passenden Antwort anzeigen', { exact: true }).click();
      assert.match(await rejection.locator('details[open] [lang=fa][dir=rtl]').textContent(), /\p{Script=Arabic}/u);
      await page.getByText('Runde 1 von 3', { exact: true }).waitFor();
      await noCompletion(page);

      const usedReplies = [];
      for (const [index, turn] of scenario.turns.entries()) {
        const correction = scenario.feedback.corrections.find(item => turn.accepted.some(answer => answer.text === item.source));
        const text = correction?.source ?? turn.sample.text;
        await completeTurn(page, index + 1, text);
        usedReplies.push(text);
        if (index < 2) {
          assert.equal(await transcript.isVisible(), false, 'Each new reply starts with text hidden');
          assert.equal(await transcript.textContent(), scenario.turns[index + 1].text, 'The next partner prompt follows the selected task path');
        }
      }
      assert.match(usedReplies[2], item.goal, 'The final written answer achieves the stated objective');
      assert.equal(await page.getByRole('heading', { name: 'Deine Rückmeldung' }).count(), 0, 'Feedback waits for explicit action');

      const feedbackAction = page.getByRole('button', { name: 'Rückmeldung ansehen' });
      if (item.id === 'colleague' && item.level === 'A2') {
        assert.ok(await feedbackAction.evaluate(button => button === document.activeElement),
          'Focus follows the final reply to the newly available feedback action');
        await feedbackAction.press('Enter');
      } else await feedbackAction.click();
      await page.getByRole('heading', { name: 'Deine Rückmeldung' }).waitFor();
      await page.getByText(/Mit eigenen Textantworten abgeschlossen/).waitFor();
      assert.equal(await page.getByText('Das ist gut gelungen', { exact: true }).count(), 1);
      const corrections = page.getByRole('article').filter({ hasText: 'Das kannst du verbessern' });
      assert.equal(await corrections.count(), item.corrections);
      for (const correction of await corrections.all()) {
        const quote = await correction.locator('q').first().textContent();
        assert.ok(usedReplies.includes(quote), 'Correction quotes a submitted accepted reply');
      }
      assert.equal(await page.locator('details[open]').count(), 0, 'Feedback translations begin hidden');
      await page.locator('.note.success summary').click();
      assert.match(await page.locator('details[open] [lang=fa][dir=rtl]').textContent(), /\p{Script=Arabic}/u);
      assert.doesNotMatch(await page.getByRole('main').innerText(), /Aussprache.*(Punkte|Note)/i);
      assert.deepEqual(await page.evaluate(() => ({
        keys: Object.keys(localStorage),
        entries: JSON.parse(localStorage.getItem('sprechraum.written-practice.v2')),
        session: Object.keys(sessionStorage),
        cookies: document.cookie,
      })), { keys: ['sprechraum.written-practice.v2'], entries: [{ id: item.id, level: item.level }], session: [], cookies: '' });
      await fitViewport(page);

      await page.getByRole('button', { name: 'Noch einmal üben' }).click();
      await page.getByRole('heading', { name: 'Kurze Vorbereitung' }).waitFor();
      assert.equal(await page.getByRole('radio', { checked: true }).count(), 0);
      assert.equal(await page.getByRole('heading', { name: 'Deine Rückmeldung' }).count(), 0);
      assert.equal(await page.locator('details[open]').count(), 0);
    }, { mobile: item.level === 'B1' });
  });
}

test('R03 and R04: checked choice and guided demo have truthful progress', async () => {
  await withPage(async page => {
    await startDialogue(page, cases[0]);
    const grade = page.getByRole('button', { name: 'Gesprächsantwort prüfen' });
    await disabledReason(page, grade, /Wähle zuerst eine der Antworten/);
    await page.getByRole('radio', { name: 'Wann machst du Pause?' }).check();
    await grade.click();
    const rejected = page.getByRole('region', { name: 'Rückmeldung zur Antwort' });
    await rejected.getByRole('heading', { name: 'Diese Antwort passt hier nicht' }).waitFor();
    assert.match(await rejected.innerText(), /Die Pause gehört hier nicht zur Aufgabe/);
    await page.getByText('Runde 1 von 3', { exact: true }).waitFor();
    await page.getByRole('radio', { name: 'Kannst du mir erklären, was ich machen soll?' }).check();
    await grade.click();
    await page.getByText('Runde 2 von 3', { exact: true }).waitFor();
    assert.match(await page.locator('.echo').innerText(), /Deine gewählte Antwort/);
    await page.getByRole('button', { name: 'Beispiel ansehen' }).click();
    await page.getByText(/Es zählt nicht als eigene Antwort/).waitFor();
    await page.getByRole('button', { name: 'Mit Beispiel fortfahren' }).click();
    await page.getByText('Runde 3 von 3', { exact: true }).waitFor();
    assert.match(await page.locator('.echo').innerText(), /Verwendetes Beispiel/);
    if (await page.getByRole('button', { name: 'Beispiel ansehen' }).getAttribute('aria-pressed') !== 'true') {
      await page.getByRole('button', { name: 'Beispiel ansehen' }).click();
    }
    await page.getByRole('button', { name: 'Mit Beispiel fortfahren' }).click();
    await page.getByText('Dialog beendet', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Rückmeldung ansehen' }).click();
    await page.getByText(/Geführter Dialog abgeschlossen/).waitFor();
    assert.equal(await page.getByText('Das ist gut gelungen', { exact: true }).count(), 0);
    await noCompletion(page);
  });
});

test('R04: a completion marker from the rejected preview earns no revised credit', async () => {
  await withPage(async page => {
    await page.getByRole('button', { name: 'Verlauf', exact: true }).click();
    await page.getByRole('heading', { name: 'Dein Verlauf' }).waitFor();
    assert.equal(await page.locator('.history-list li').count(), 0, 'Legacy false credit is absent from visible history');
    assert.equal(await page.evaluate(() => localStorage.getItem('sprechraum.written-practice.v2')), null);
  }, {
    init: () => localStorage.setItem('sprechraum.completed', '[{"id":"colleague","level":"A2"}]'),
  });
});

test('C05, C07 and C08: offline German fixtures play and can be repeated or simplified', async () => {
  const validRange = await fetch(`${origin}/audio/colleague-a2-1-main.mp3`, { headers: { range: 'bytes=0-31' } });
  assert.equal(validRange.status, 206);
  assert.match(validRange.headers.get('content-type') ?? '', /^audio\/mpeg/);
  assert.equal((await validRange.arrayBuffer()).byteLength, 32);

  await withPage(async page => {
    await startDialogue(page, cases[0]);
    const expectedAudio = [];
    async function checkPlayback(name, variant) {
      const expectedPath = `/audio/colleague-a2-1-${variant}.mp3`;
      expectedAudio.push(expectedPath);
      await page.getByRole('button', { name, exact: true }).press('Enter');
      await page.waitForFunction(paths => window.qaPlayedMedia.length >= paths.length &&
        window.qaPlayedMedia[paths.length - 1].currentTime > 0.1, expectedAudio);
      const played = await page.evaluate(() => window.qaPlayedMedia.map(media => ({
        path: new URL(media.currentSrc).pathname,
        duration: media.duration,
      })));
      assert.deepEqual(played.map(media => media.path), expectedAudio);
      assert.ok(played.every(media => Number.isFinite(media.duration) && media.duration > 1),
        'Browser decoded media duration and advanced playback time');
      await page.getByText('Runde 1 von 3', { exact: true }).waitFor();
    }
    await checkPlayback('Antwort anhören', 'main');
    await checkPlayback('Wiederholen', 'main');
    await checkPlayback('Einfacher bitte', 'help');
  }, {
    init: () => {
      Object.defineProperty(speechSynthesis, 'getVoices', { value: () => [] });
      window.qaPlayedMedia = [];
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        window.qaPlayedMedia.push(this);
        return play.call(this);
      };
    },
  });
});

test('R03 and R07: capture is local, replay is usable and rejected wording stays in the round', async () => {
  await withPage(async page => {
    await startDialogue(page, cases[0]);
    const written = await checkWrittenMode(page);
    const requests = [];
    page.on('request', request => {
      if (request.method() === 'POST') requests.push(request.postDataJSON());
    });
    const mic = page.getByRole('button', { name: 'Aufnahme testen' });
    const stop = page.getByRole('button', { name: 'Aufnahme stoppen' });
    assert.equal(await page.evaluate(() => window.qaStreams.length), 0, 'No capture before explicit action');

    await mic.click();
    await stop.click();
    const status = page.locator('#turn-status').filter({ hasText: /Aufnahme war zu kurz oder zu leise/ });
    await status.waitFor();
    await page.getByText('Runde 1 von 3', { exact: true }).waitFor();

    await mic.click();
    await stop.waitFor();
    // Give the synthetic microphone time to exceed the minimum capture duration.
    await delay(1_000);
    await stop.click();
    const clip = page.locator('audio[aria-label="Deine Aufnahme anhören"]');
    await clip.waitFor();
    assert.match(await clip.getAttribute('src'), /^blob:/);
    await clip.evaluate(player => player.play());
    await page.waitForFunction(() => document.querySelector('.recorded-clip')?.currentTime > 0.1);
    assert.equal(await written.inputValue(), '', 'The app does not invent a transcript');
    assert.deepEqual(requests, [], 'Capture and clip replay generated no POST request');
    await page.waitForFunction(() => window.qaStreams.length === 2 &&
      window.qaStreams.every(stream => stream.getTracks().every(track => track.readyState === 'ended')));

    const unrelated = 'Im Winter friert es.';
    await written.fill(unrelated);
    await page.getByRole('button', { name: 'Textantwort prüfen' }).click();
    await page.getByRole('region', { name: 'Rückmeldung zur Antwort' }).waitFor();
    await page.getByText('Runde 1 von 3', { exact: true }).waitFor();
    await noCompletion(page);
    const accepted = 'Kannst du mir erklären, was ich machen soll?';
    await written.fill(accepted);
    await page.getByRole('button', { name: 'Textantwort prüfen' }).click();
    await page.getByText('Runde 2 von 3', { exact: true }).waitFor();
    assert.equal(await clip.count(), 0, 'The recorded clip was discarded after advancing');
    await page.getByRole('button', { name: 'Gespräch beenden' }).click();
    await page.getByRole('heading', { name: 'Deine Rückmeldung' }).waitFor();
    await page.getByText(/Du hast den Dialog vorzeitig beendet/).waitFor();
    await noCompletion(page);

    const turn = { scenario: 'colleague', level: 'A2', turn: 0 };
    assert.deepEqual(requests, [
      { ...turn, kind: 'written', text: unrelated },
      { ...turn, kind: 'written', text: accepted },
      { scenario: 'colleague', level: 'A2', turns: [{ kind: 'written', text: accepted }] },
    ], 'Only learner-initiated text checks and feedback sent requests');
  }, {
    microphone: true,
    init: () => {
      window.qaStreams = [];
      const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async constraints => {
        const stream = await get(constraints);
        window.qaStreams.push(stream);
        return stream;
      };
    },
  });

  await withPage(async page => {
    await startDialogue(page, cases[0]);
    const written = await checkWrittenMode(page);
    await page.getByRole('button', { name: 'Aufnahme testen' }).click();
    const message = page.getByRole('status').filter({ hasText: /Der Mikrofonzugriff wurde nicht erlaubt/ });
    await message.waitFor();
    assert.match(await page.locator('#turn-status').textContent(), /deine Antwort schreiben/);
    await written.fill('Kannst du mir erklären, was ich machen soll?');
    await page.getByRole('button', { name: 'Textantwort prüfen' }).click();
    await page.getByText('Runde 2 von 3', { exact: true }).waitFor();
  }, {
    mobile: true,
    init: () => {
      navigator.mediaDevices.getUserMedia = async () => {
        throw new DOMException('Denied by independent fixture', 'NotAllowedError');
      };
    },
  });
});

test('C07: every scenario provides both main and simplified audio for all three turns', async () => {
  for (const item of slice) {
    for (let turn = 1; turn <= 3; turn += 1) {
      for (const variant of ['main', 'help']) {
        const name = `${item.id}-${item.level.toLowerCase()}-${turn}-${variant}.mp3`;
        const response = await fetch(`${origin}/audio/${name}`, { method: 'HEAD' });
        assert.equal(response.status, 200, name);
        assert.match(response.headers.get('content-type') ?? '', /^audio\/mpeg/, name);
        assert.ok(Number(response.headers.get('content-length')) > 1_000, name);
      }
    }
  }
});

test('R06 and R07: three German samples share a comparison sentence and play locally', async () => {
  const response = await fetch(`${origin}/api/voices`);
  assert.ok(response.ok);
  const { samples, selected, transcript } = await response.json();
  assert.deepEqual(samples.map(sample => sample.id).sort(), ['kerstin', 'thorsten', 'thorsten-expressive']);
  assert.ok(samples.some(sample => sample.id === selected));
  assert.match(transcript, /Termin|Uhr/);
  const descriptions = new Set(samples.map(sample => sample.description));
  assert.equal(descriptions.size, 3);

  await withPage(async page => {
    await page.getByRole('button', { name: 'Stimmen vergleichen' }).click();
    await page.getByRole('heading', { name: 'Stimmen vergleichen' }).waitFor();
    assert.equal((await page.locator('blockquote').textContent()).trim(), transcript.trim());
    assert.equal(await page.getByText('Stimme in den Übungen', { exact: true }).count(), 1);
    const players = page.locator('audio[controls]');
    assert.equal(await players.count(), 3);

    for (const [index, sample] of samples.entries()) {
      const expectedPath = `/voice/${sample.id}.mp3`;
      const player = players.nth(index);
      assert.equal(await player.getAttribute('src'), expectedPath);
      assert.equal(await player.getAttribute('aria-label'), `${sample.name} anhören`);
      const mediaResponse = page.waitForResponse(item => item.url().endsWith(expectedPath));
      await player.evaluate(audio => audio.play());
      assert.ok((await mediaResponse).ok());
      await page.waitForFunction(index => document.querySelectorAll('audio')[index]?.currentTime > 0.1, index);
      assert.ok(await player.evaluate(audio => Number.isFinite(audio.duration) && audio.duration > 1),
        'Chromium decoded playable German comparison media');
      if (index > 0) assert.ok(await players.nth(index - 1).evaluate(audio => audio.paused),
        'Starting the next sample pauses the previous one');
    }
    await fitViewport(page);
  }, { mobile: true });
});

test('L01: the local preview exposes only a disabled pilot and retains guided practice', async () => {
  const response = await fetch(`${origin}/api/live/status`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { enabled: false, tts: 'local-device' });

  const direct = await localJSON('/api/live/session', {
    scenario: 'colleague', level: 'A2', code: 'local-test-invite-Jt02', consent: true,
  });
  assert.equal(direct.status, 503);
  assert.equal(direct.output.session, undefined);

  await withPage(async page => {
    await disabledReason(page, page.getByRole('button', { name: 'KI-Gespräch', exact: true }), /nicht freigeschaltet/);
    const requests = [];
    page.on('request', request => {
      if (request.method() === 'POST' && request.url().includes('/api/live/')) requests.push(request.url());
    });
    await startDialogue(page, cases[0]);
    assert.deepEqual(requests, []);
  });
});

async function openFakePilot(page, calls) {
  await page.getByRole('button', { name: 'KI-Gespräch', exact: true }).click();
  await page.getByRole('button', { name: /Übung starten: Mit einer Kollegin sprechen/ }).click();
  await page.getByRole('radio', { name: /Aufgabe noch einmal erklären/ }).check();
  await page.getByRole('button', { name: 'Antwort prüfen' }).click();
  await page.getByRole('button', { name: 'Gespräch starten', exact: true }).click();
  const join = page.getByRole('button', { name: 'KI-Gespräch starten', exact: true });
  await disabledReason(page, join, /Zugangscode.*Datenschutzhinweis/);
  const code = page.getByLabel('Zugangscode');
  assert.equal(await code.getAttribute('type'), 'password');
  assert.equal(await code.getAttribute('maxlength'), '128');
  await code.fill('local-test-invite-Jt02');
  assert.ok(await join.isDisabled(), 'The invite code is insufficient without separate consent');
  assert.deepEqual(calls, [], 'No learner request is sent before either prerequisite or explicit join');
  await page.locator('#pilot-consent').check();
  assert.ok(await join.isEnabled());
  assert.deepEqual(calls, [], 'Consent itself does not send an invitation or audio');
  await join.click();
  await page.getByText('Schritt 1 von 3', { exact: true }).waitFor();
}

test('L02, L04, L07 and L08: explicit pilot sends typed or WAV turns only to fake routes', async () => {
  const calls = [];
  const original = 'Hallo. Was möchtest du über die Bestellung wissen?';
  const correction = 'Frag bitte, was du prüfen sollst.';
  const learner = 'Was soll ich bei der Bestellung prüfen?';
  const foreign = 'Mars ist rot.';
  const persian = 'می‌توانی دوباره سؤال کنی؟';
  const proof = 'Du hast nach dem nächsten Schritt gefragt.';
  await withPage(async page => {
    await openFakePilot(page, calls);
    assert.deepEqual(calls, [{
      path: 'session', body: { scenario: 'colleague', level: 'A2', code: 'local-test-invite-Jt02', consent: true },
    }]);

    const dialogue = page.getByRole('region', { name: 'KI-Gespräch', exact: true });
    const text = dialogue.locator('#live-reply');
    assert.equal(await text.textContent(), original);
    assert.ok(await text.isVisible(), 'The learner can read the reply with voice consent left off');
    assert.equal(await dialogue.locator('details[open]').count(), 0, 'Persian is hidden and no translation was requested');
    const written = page.getByRole('textbox', { name: 'Deine Textantwort' });
    assert.equal(await written.getAttribute('maxlength'), '420');
    const send = page.getByRole('button', { name: 'Antwort senden', exact: true });
    await disabledReason(page, send, /Schreib eine Antwort/);
    await written.fill(foreign);
    await send.click();
    await page.getByText(/Der aktuelle Schritt bleibt offen/).first().waitFor();
    await page.getByText('Schritt 1 von 3', { exact: true }).waitFor();
    assert.equal(await text.textContent(), correction);
    await noCompletion(page);

    const reveal = dialogue.getByText('Persische Übersetzung anzeigen', { exact: true });
    await reveal.click();
    const shown = dialogue.locator('details[open] [lang=fa][dir=rtl]');
    await shown.waitFor();
    assert.equal(await shown.textContent(), persian);
    await reveal.click();
    await reveal.click();
    await dialogue.locator('details[open] [lang=fa][dir=rtl]').waitFor();
    assert.equal(calls.filter(item => item.path === 'translation').length, 1, 'The same reply translation was cached in memory');

    await written.fill(learner);
    await send.click();
    await page.getByText('Schritt 2 von 3', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Aufnahme starten' }).click();
    const stop = page.getByRole('button', { name: 'Aufnahme senden' });
    await stop.waitFor();
    await delay(1_000);
    assert.equal(calls.filter(item => item.path === 'turn').length, 2, 'No audio is posted while still recording');
    await stop.click();
    await page.getByText('Schritt 3 von 3', { exact: true }).waitFor();
    await page.getByText('Erkannte Antwort', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Gespräch beenden' }).click();
    await page.getByRole('heading', { name: 'Deine Rückmeldung' }).waitFor();
    await page.getByText(proof, { exact: true }).waitFor();
    await page.getByText('Rückmeldung zum Versuch', { exact: true }).waitFor();
    assert.deepEqual(calls.at(-1), { path: 'feedback', body: { session: 'local-audio-token' } });
    assert.deepEqual(await page.evaluate(() => ({
      local: Object.keys(localStorage), session: Object.keys(sessionStorage), cookies: document.cookie,
    })), { local: [], session: [], cookies: '' });
    await page.getByRole('button', { name: 'Andere Situation wählen' }).click();
    assert.equal(await page.locator('#pilot-code').count(), 0);
    assert.equal(await page.getByText(foreign, { exact: false }).count(), 0);
  }, {
    microphone: true,
    fakeLive: async (route, pathname) => {
      const path = pathname.split('/').at(-1);
      const request = route.request();
      if (path === 'status') return route.fulfill({ json: { enabled: true, tts: 'local-device' } });
      const type = request.headers()['content-type'];
      if (path === 'turn' && type.startsWith('multipart/form-data')) {
        const form = await new Response(request.postDataBuffer(), { headers: { 'content-type': type } }).formData();
        const audio = form.get('audio');
        const wav = Buffer.from(await audio.arrayBuffer());
        calls.push({ path, fields: [...form.keys()], token: form.get('session'), mime: audio.type, wav });
        return route.fulfill({ json: {
          session: 'local-audio-token', accepted: true, transcript: learner, reply: 'Was machst du danach?', step: 2, total: 3, complete: false,
        } });
      }
      const body = request.postDataJSON();
      calls.push({ path, body });
      if (path === 'session') return route.fulfill({ json: { session: 'local-open-token', reply: original, step: 0, total: 3, complete: false } });
      if (path === 'translation') return route.fulfill({ json: { translation: persian } });
      if (path === 'feedback') return route.fulfill({ json: { session: 'local-feedback-token', positive: proof, corrections: [] } });
      if (path === 'turn') return route.fulfill({ json: body.text === foreign
        ? { session: 'local-rejected-token', accepted: false, transcript: foreign, reply: correction, step: 0, total: 3, complete: false }
        : { session: 'local-typed-token', accepted: true, transcript: learner, reply: 'Prüfe die Bestellung mit der Liste.', step: 1, total: 3, complete: false } });
      return route.fulfill({ status: 503, json: { error: 'Unerwarteter lokaler Testpfad.' } });
    },
  });
  const captures = calls.filter(item => item.wav);
  assert.equal(captures.length, 1, 'One explicit capture maps to one fake audio request');
  const [capture] = captures;
  assert.deepEqual(capture.fields, ['session', 'audio']);
  assert.equal(capture.token, 'local-typed-token');
  assert.equal(capture.mime, 'audio/wav');
  assert.equal(capture.wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(capture.wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(capture.wav.readUInt16LE(20), 1);
  assert.equal(capture.wav.readUInt16LE(22), 1);
  assert.equal(capture.wav.readUInt32LE(24), 16_000);
  assert.equal(capture.wav.readUInt16LE(34), 16);
  assert.equal(capture.wav.readUInt32LE(40), capture.wav.length - 44);
  assert.ok(capture.wav.length > 44 && capture.wav.length <= 480_044);
});

test('L02 and L08: leaving the pilot cancels local recording without an upload', async () => {
  const calls = [];
  await withPage(async page => {
    await openFakePilot(page, calls);
    await page.getByRole('button', { name: 'Aufnahme starten' }).click();
    await page.getByRole('button', { name: 'Aufnahme senden' }).waitFor();
    await page.getByRole('button', { name: 'Üben', exact: true }).click();
    await page.getByRole('heading', { name: 'Wähle eine Situation' }).waitFor();
    await page.waitForFunction(() => window.qaLiveMic.length === 1 &&
      window.qaLiveMic.every(stream => stream.getTracks().every(track => track.readyState === 'ended')));
    assert.equal(await page.locator('#pilot-code').count(), 0);
    assert.deepEqual(calls.map(call => call.path), ['session']);
    await noCompletion(page);
  }, {
    microphone: true,
    init: () => {
      window.qaLiveMic = [];
      const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async constraints => {
        const stream = await original(constraints);
        window.qaLiveMic.push(stream);
        return stream;
      };
    },
    fakeLive: async (route, pathname) => {
      const path = pathname.split('/').at(-1);
      if (path === 'status') return route.fulfill({ json: { enabled: true, tts: 'local-device' } });
      calls.push({ path, body: path === 'session' ? route.request().postDataJSON() : undefined });
      return route.fulfill({ json: { session: 'local-abort-token', reply: 'Was möchtest du wissen?', step: 0, total: 3, complete: false } });
    },
  });
});
