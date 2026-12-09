const assert = require('node:assert/strict');
const { existsSync } = require('node:fs');
const { chromium } = require('playwright');

const url = process.env.SMOKE_URL ?? 'http://127.0.0.1:3000';
const executablePath = process.env.CHROMIUM_PATH ??
  (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);

async function run() {
  const cases = await fetch(new URL('/api/scenarios', url)).then(response => response.json());
  const browser = await chromium.launch({ executablePath });
  try {
    for (const scenario of cases) {
      for (const [level, lesson] of Object.entries(scenario.levels)) {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(() => {
          const NativeAudio = window.Audio;
          window.Audio = function (...args) {
            window.lastPlayback = new NativeAudio(...args);
            return window.lastPlayback;
          };
        });
        await page.goto(url);
        await page.getByRole('button', { name: level, exact: true }).click();
        await page.getByRole('button', { name: `Übung starten: ${scenario.title}` }).click();
        await page.getByRole('radio').nth(lesson.prep.correctIndex).check();
        await page.getByRole('button', { name: 'Antwort prüfen' }).click();
        await page.getByRole('button', { name: 'Gespräch starten' }).click();
        const audio = page.waitForResponse(response => response.url().endsWith(`${scenario.id}-${level.toLowerCase()}-1-main.mp3`));
        await page.getByRole('button', { name: 'Antwort anhören', exact: true }).click();
        assert.ok([200, 206].includes((await audio).status()));
        await page.waitForFunction(() => window.lastPlayback?.currentTime > 0);
        const prompt = page.locator('#cue-text');
        assert.equal(await prompt.isVisible(), false);
        await page.locator('.dialogue-panel summary').click();
        assert.equal(await prompt.isVisible(), false);
        assert.equal(await page.locator('.dialogue-panel [lang="fa"]').getAttribute('dir'), 'rtl');
        await page.getByRole('button', { name: 'Text anzeigen', exact: true }).click();
        assert.equal(await prompt.innerText(), lesson.turns[0].text);
        await page.getByRole('button', { name: 'Selbst schreiben' }).click();
        for (let turn = 0; turn < lesson.turns.length; turn++) {
          await page.getByRole('textbox').fill(lesson.turns[turn].sample.text);
          await page.getByRole('button', { name: 'Textantwort prüfen' }).click();
          const progress = turn === lesson.turns.length - 1
            ? 'Dialog beendet' : `Runde ${turn + 2} von ${lesson.turns.length}`;
          await page.locator('.dialogue-meta').getByText(progress, { exact: true }).waitFor();
        }
        await page.getByRole('button', { name: 'Rückmeldung ansehen' }).click();
        await page.getByRole('heading', { name: 'Deine Rückmeldung' }).waitFor();
        await page.getByText('Mit eigenen Textantworten abgeschlossen', { exact: false }).waitFor();
        await page.getByRole('button', { name: 'Verlauf' }).click();
        await page.getByText(scenario.title, { exact: true }).waitFor();
        assert.deepEqual(errors, []);
        await page.close();
        console.log(`PASS ${scenario.id} ${level}: exercise, MP3 playback, separate reveals, three turns, feedback, local history`);
      }
    }
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
