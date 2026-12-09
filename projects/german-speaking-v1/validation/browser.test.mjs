import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const port = Number(process.env.VALIDATION_PORT ?? 3102);
const origin = `http://localhost:${port}`;

let browser;
let server;
let serverOutput = '';

before(async () => {
  server = spawn(process.execPath, ['server.mjs'], {
    cwd: fileURLToPath(new URL('../app/', import.meta.url)),
    env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stdout.on('data', chunk => { serverOutput += chunk; });
  server.stderr.on('data', chunk => { serverOutput += chunk; });

  for (let attempt = 0; attempt < 50; attempt += 1) {
    assert.equal(server.exitCode, null, serverOutput);
    const response = await fetch(origin).catch(() => null);
    if (response?.ok) break;
    if (attempt === 49) assert.fail(`Local mock did not start. ${serverOutput}`);
    await delay(100);
  }

  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH ?? '/usr/bin/chromium',
    args: ['--no-sandbox', '--use-fake-device-for-media-stream'],
  });
});

after(async () => {
  await browser?.close();
  if (server?.exitCode === null && server.signalCode === null) {
    server.kill();
    await once(server, 'exit');
  }
});

async function withPage(check, { mobile = false, microphone = false, init } = {}) {
  const context = await browser.newContext(mobile ? devices['iPhone 13'] : {});
  const externalRequests = [];
  const pageErrors = [];
  const page = await context.newPage();
  page.setDefaultTimeout(7_500);

  try {
    await context.route('**/*', route => {
      const requestURL = new URL(route.request().url());
      if (requestURL.origin === origin) return route.continue();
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

test('C06 and C09: local mock grounds corrections and rejects invalid requests', async () => {
  const response = await fetch(origin);
  assert.match(response.headers.get('content-security-policy') ?? '', /connect-src 'self'/);
  assert.match(response.headers.get('permissions-policy') ?? '', /microphone=\(self\)/);
  assert.equal(response.headers.get('cache-control'), 'no-store');

  const fixtures = await (await fetch(`${origin}/api/scenarios`)).json();
  const entry = fixtures.find(fixture => fixture.id === 'colleague').levels.A2;
  const source = entry.feedback.corrections[0].source;
  const identity = { scenario: 'colleague', level: 'A2' };
  const fullUnrelated = [source, 'Das Wetter ist schön.', 'Mein Bus kommt später.'];
  const mixed = await localJSON('/api/mock/feedback', { ...identity, turns: fullUnrelated });
  assert.equal(mixed.status, 200);
  assert.notEqual(mixed.output.positive.text, entry.feedback.praise.text,
    'Finishing with an unrelated reply does not claim that lesson goals were met');
  assert.deepEqual(mixed.output.corrections.map(item => item.source), [source]);

  const invalid = await localJSON('/api/mock/turn', { ...identity, turn: 999, kind: 'sample' });
  assert.equal(invalid.status, 400);
  const empty = await localJSON('/api/mock/turn', { ...identity, turn: 0, kind: 'confirmed', text: ' ' });
  assert.equal(empty.output.status, 'unclear');
  const unknown = await localJSON('/api/mock/turn', { ...identity, scenario: 'missing', turn: 0, kind: 'sample' });
  assert.equal(unknown.status, 400);
  const oversized = await localJSON('/api/mock/turn', { ...identity, turn: 0, text: 'a'.repeat(13_000) });
  assert.equal(oversized.status, 413);
});

const cases = [
  { id: 'colleague', level: 'A2', title: 'Mit einer Kollegin sprechen', answer: /Aufgabe noch einmal erklären/, goal: /vergleiche die Bestellung.*bis zehn Uhr/i, corrections: 1 },
  { id: 'colleague', level: 'B1', title: 'Mit einer Kollegin sprechen', answer: /Aufgabe soll ich zuerst erledigen/, goal: /Wenn ich einen Fehler finde.*Sonst bereite ich die Liste/i, corrections: 2 },
  { id: 'teacher', level: 'A2', title: 'Mit einer Lehrerin sprechen', answer: /Wie geht es meinem Kind/, goal: /jeden Abend fünf Minuten/i, corrections: 1 },
  { id: 'teacher', level: 'B1', title: 'Mit einer Lehrerin sprechen', answer: /ein Beispiel aus dem Unterricht/, goal: /Freitag passt.*zu Hause/i, corrections: 1 },
  { id: 'appointment', level: 'A2', title: 'Telefonisch einen Termin vereinbaren', answer: /Termin für die Reparatur meines Fahrrads/, goal: /am Dienstag um fünfzehn Uhr/i, corrections: 1 },
  { id: 'appointment', level: 'B1', title: 'Telefonisch einen Termin vereinbaren', answer: /anderen Nachmittag noch einen Termin/, goal: /am Donnerstag um sechzehn Uhr/i, corrections: 1 },
];

const slice = process.env.VALIDATION_SLICE === 'colleague'
  ? cases.filter(item => item.id === 'colleague')
  : cases;

async function fitViewport(page) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true,
    'The view fits without document-wide horizontal scrolling');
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
  assert.ok(await start.isDisabled(), 'Preparation is unsolved');
  const radios = preparation.getByRole('radio');
  const correct = preparation.getByRole('radio', { name: item.answer });
  const correctValue = await correct.getAttribute('value');
  const distractor = radios.nth(correctValue === '0' ? 1 : 0);
  await distractor.check();
  await grade.click();
  await page.getByText('Versuch es noch einmal. Welche Antwort passt zur Situation?').waitFor();
  assert.ok(await start.isDisabled(), 'An incorrect answer does not unlock the dialogue');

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

for (const item of slice) {
  test(`C01–C04, C06 and C10: ${item.id} ${item.level} reaches its closing goal and feedback`, async () => {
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
      await dialogue.getByRole('button', { name: 'Original anzeigen' }).click();
      assert.equal(await transcript.textContent(), original);

      const usedReplies = [];
      for (let turn = 1; turn <= 3; turn += 1) {
        const sample = page.getByRole('button', { name: 'Beispielantwort verwenden' });
        await sample.click();
        await page.getByText(turn < 3 ? `Runde ${turn + 1} von 3` : 'Gespräch abgeschlossen', { exact: true }).waitFor();
        const echo = dialogue.locator('.echo');
        const text = await echo.evaluate(node => [...node.childNodes]
          .filter(child => child.nodeType === Node.TEXT_NODE).map(child => child.textContent).join('').trim());
        usedReplies.push(text);
        if (turn < 3) assert.equal(await transcript.isVisible(), false, 'Each new reply starts with text hidden');
      }
      assert.match(usedReplies[2], item.goal, 'The final simulated learner reply achieves the stated objective');
      assert.equal(await page.getByRole('heading', { name: 'Deine Rückmeldung' }).count(), 0, 'Feedback waits for explicit action');

      const feedbackAction = page.getByRole('button', { name: 'Rückmeldung ansehen' });
      if (item.id === 'colleague' && item.level === 'A2') {
        assert.ok(await feedbackAction.evaluate(button => button === document.activeElement),
          'Focus follows the final reply to the newly available feedback action');
        await feedbackAction.press('Enter');
      } else await feedbackAction.click();
      await page.getByRole('heading', { name: 'Deine Rückmeldung' }).waitFor();
      assert.equal(await page.getByText('Das ist gut gelungen', { exact: true }).count(), 1);
      const corrections = page.getByRole('article').filter({ hasText: 'Das kannst du verbessern' });
      assert.equal(await corrections.count(), item.corrections);
      for (const correction of await corrections.all()) {
        const quote = await correction.locator('q').first().textContent();
        assert.ok(usedReplies.includes(quote), 'Correction quotes a submitted mock reply');
      }
      assert.equal(await page.locator('details[open]').count(), 0, 'Feedback translations begin hidden');
      await page.locator('.note.success summary').click();
      assert.match(await page.locator('details[open] [lang=fa][dir=rtl]').textContent(), /\p{Script=Arabic}/u);
      assert.doesNotMatch(await page.getByRole('main').innerText(), /Aussprache.*(Punkte|Note)/i);
      assert.deepEqual(await page.evaluate(() => ({
        keys: Object.keys(localStorage),
        entries: JSON.parse(localStorage.getItem('sprechraum.completed')),
        session: Object.keys(sessionStorage),
        cookies: document.cookie,
      })), { keys: ['sprechraum.completed'], entries: [{ id: item.id, level: item.level }], session: [], cookies: '' });
      await fitViewport(page);

      await page.getByRole('button', { name: 'Noch einmal üben' }).click();
      await page.getByRole('heading', { name: 'Kurze Vorbereitung' }).waitFor();
      assert.equal(await page.getByRole('radio', { checked: true }).count(), 0);
      assert.equal(await page.getByRole('heading', { name: 'Deine Rückmeldung' }).count(), 0);
      assert.equal(await page.locator('details[open]').count(), 0);
    }, { mobile: item.level === 'B1' });
  });
}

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

test('C05 and C07: microphone error and synthetic capture have usable recovery and no media upload', async () => {
  await withPage(async page => {
    await startDialogue(page, cases[0]);
    const requests = [];
    page.on('request', request => {
      if (request.method() === 'POST') requests.push(request.postDataJSON());
    });
    const mic = page.getByRole('button', { name: 'Aufnahme starten' });
    const stop = page.getByRole('button', { name: 'Aufnahme stoppen' });
    assert.equal(await page.evaluate(() => window.qaStreams.length), 0, 'No capture before explicit action');

    await mic.click();
    await stop.click();
    const status = page.locator('#turn-status').filter({ hasText: /Die Aufnahme war nicht deutlich/ });
    await status.waitFor();
    await page.getByText('Runde 1 von 3', { exact: true }).waitFor();

    await mic.click();
    await stop.waitFor();
    // The implementation rejects clips shorter than 450 ms. Allow the synthetic mic time to emit audio.
    await delay(1_000);
    await stop.click();
    const simulated = page.getByRole('textbox', { name: 'Simulierte Antwort bearbeiten oder übernehmen' });
    await simulated.waitFor();
    assert.match(await simulated.inputValue(), /Kannst du mir erklären/);
    await page.waitForFunction(() => window.qaStreams.length === 2 &&
      window.qaStreams.every(stream => stream.getTracks().every(track => track.readyState === 'ended')));

    const edited = 'Kannst du mir die Arbeit bitte erklären?';
    await simulated.fill(edited);
    await page.getByRole('button', { name: 'Antwort übernehmen' }).click();
    await page.getByText(edited, { exact: false }).waitFor();
    await page.getByText('Runde 2 von 3', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Gespräch beenden' }).click();
    await page.getByRole('heading', { name: 'Deine Rückmeldung' }).waitFor();
    assert.equal(await page.getByRole('article').filter({ hasText: 'Das kannst du verbessern' }).count(), 0);

    const turn = { scenario: 'colleague', level: 'A2', turn: 0 };
    assert.deepEqual(requests, [
      { ...turn, kind: 'unclear' },
      { ...turn, kind: 'recorded' },
      { ...turn, kind: 'confirmed', text: edited },
      { scenario: 'colleague', level: 'A2', turns: [edited] },
    ], 'Capture sends no bytes, only a mock event and the explicitly confirmed text');
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), [], 'Partial dialogue stays out of persistent history');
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
    await page.getByRole('button', { name: 'Aufnahme starten' }).click();
    const message = page.getByRole('status').filter({ hasText: /Der Mikrofonzugriff wurde nicht erlaubt/ });
    await message.waitFor();
    assert.match(await page.locator('#turn-status').textContent(), /Der Mikrofonzugriff wurde nicht erlaubt/);
    await page.getByRole('button', { name: 'Beispielantwort verwenden' }).click();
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

test('C07 and C09: a local German device voice precedes offline-file fallback', async () => {
  await withPage(async page => {
    await startDialogue(page, cases[0]);
    const audio = page.getByRole('button', { name: 'Antwort anhören', exact: true });
    await audio.click();
    assert.deepEqual(await page.evaluate(() => window.qaUtterances.map(item => ({
      text: item.text, voice: item.voice.name, lang: item.lang,
    }))), [{
      text: 'Hallo! Kannst du morgen die Bestellung prüfen?',
      voice: 'German device voice',
      lang: 'de-DE',
    }]);
    assert.deepEqual(await page.evaluate(() => window.qaSources), [], 'Device voice was tried before a media file');
    const result = page.waitForResponse(response => response.url().endsWith('/audio/colleague-a2-1-main.mp3'));
    await page.evaluate(() => window.qaUtterances[0].onerror());
    assert.ok((await result).ok(), 'A local voice error switched to an offline fixture');
  }, {
    init: () => {
      window.qaUtterances = [];
      window.qaSources = [];
      const voices = [
        { name: 'German network voice', lang: 'de-DE', localService: false },
        { name: 'English device voice', lang: 'en-US', localService: true },
        { name: 'German device voice', lang: 'de-DE', localService: true },
      ];
      Object.defineProperty(speechSynthesis, 'getVoices', { value: () => voices });
      Object.defineProperty(speechSynthesis, 'speak', { value: utterance => window.qaUtterances.push(utterance) });
      window.SpeechSynthesisUtterance = class {
        constructor(text) { this.text = text; }
      };
      const Audio = window.Audio;
      window.Audio = function (source) {
        window.qaSources.push(source);
        return new Audio(source);
      };
    },
  });
});
