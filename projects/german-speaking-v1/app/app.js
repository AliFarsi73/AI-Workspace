const screen = document.querySelector('#screen');
const practiceNav = document.querySelector('#nav-practice');
const historyNav = document.querySelector('#nav-history');
const voicesNav = document.querySelector('#nav-voices');
const breadcrumb = document.querySelector('#breadcrumb');
const announcer = document.querySelector('#announcer');
const historyKey = 'sprechraum.written-practice.v2';
const icons = { colleague: '▥', teacher: '◇', appointment: '☎︎' };

const state = {
  page: 'home',
  level: 'A2',
  scenarios: [],
  voices: { samples: [], selected: null },
  scenario: null,
  answer: null,
  prepChecked: false,
  turn: 0,
  replies: [],
  feedback: null,
  simplified: false,
  transcript: false,
  mode: 'choices',
  selectedChoice: null,
  answerText: '',
  rejection: null,
  busy: false,
  status: '',
  audioStatus: '',
};
let playback = null;
let recording = null;
let recordedClip = null;
let run = 0;

const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

function translation(value, label = 'Persische Übersetzung anzeigen') {
  if (!value) return '';
  return `<details class="translation"><summary>${escape(label)}</summary><p lang="fa" dir="rtl">${escape(value)}</p></details>`;
}

function levelData() {
  return state.scenario.levels[state.level];
}

function setPage(page) {
  state.page = page;
  state.status = '';
  state.audioStatus = '';
  render();
  screen.focus();
}

function loadHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(historyKey) ?? '[]');
    return Array.isArray(saved) ? saved.filter(item => item && ['A2','B1'].includes(item.level) &&
      state.scenarios.some(scenario => scenario.id === item.id)) : [];
  } catch {
    return [];
  }
}

function markComplete() {
  const saved = loadHistory().filter(item => item.id !== state.scenario.id || item.level !== state.level);
  saved.unshift({ id: state.scenario.id, level: state.level });
  try {
    localStorage.setItem(historyKey, JSON.stringify(saved));
  } catch {
    // The lesson works with browser storage disabled.
  }
}

function home() {
  const cards = state.scenarios.map(item => `
    <article class="scenario" data-id="${escape(item.id)}">
      <span class="tile-icon" aria-hidden="true">${icons[item.id] ?? '◈'}</span>
      <h3>${escape(item.title)}</h3>
      <p>${escape(item.description)}</p>
      <button type="button" data-action="pick" data-scenario="${escape(item.id)}" aria-label="Übung starten: ${escape(item.title)}">Übung starten <span aria-hidden="true">→</span></button>
    </article>`).join('');
  return `
    <section class="hero" aria-labelledby="home-title">
      <div class="hero-copy">
        <p class="eyebrow">Deutsch A2–B1</p>
        <h1 id="home-title">Sprich Deutsch<br><em>im Alltag.</em></h1>
        <p>Hör dir typische Alltagsgespräche an und übe passende Antworten auf Deutsch.</p>
      </div>
      <div class="hero-art" aria-hidden="true">
        <span class="hero-orbit"></span><span class="art-back"></span>
        <span class="art-front"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
        <span class="spark">✦</span><span class="spark">✦</span>
      </div>
    </section>
    <div class="section-head">
      <div><h2>Wähle eine Situation</h2><p>Starte auf deinem Sprachniveau.</p></div>
      <div class="level-picker" role="group" aria-label="Sprachniveau">
        ${['A2','B1'].map(level => `<button data-action="level" data-level="${level}" aria-pressed="${state.level === level}">${level}</button>`).join('')}
      </div>
    </div>
    <section class="scenario-grid" id="scenario-grid" aria-label="Situationen">${cards}</section>
    <p class="home-note">Diese Vorschau nutzt vorbereitete Dialoge. Eigene Textantworten werden mit hinterlegten Formulierungen verglichen.</p>
  `;
}

function history() {
  const saved = loadHistory();
  return `
    <header class="page-head"><h1 class="page-title">Dein Verlauf</h1><p class="subtitle">Hier erscheinen Übungen, die du vollständig mit passenden eigenen Textantworten beendet hast.</p></header>
    <section class="panel">${saved.length
      ? `<ul class="history-list">${saved.map(item => `<li><strong>${escape(state.scenarios.find(scenario => scenario.id === item.id)?.title)}</strong> ${escape(item.level)}</li>`).join('')}</ul>`
      : '<p>Du hast noch keine Übung mit eigenen Textantworten abgeschlossen.</p>'}
    <div class="action-row"><button data-action="home" class="primary">Zu den Übungen</button></div></section>
  `;
}

function header() {
  const stage = { prep: 1, talk: 2, feedback: 3 }[state.page];
  return `
    <button class="back" data-action="home"><span aria-hidden="true">←</span> Alle Situationen</button>
    <header class="page-head">
      <p class="eyebrow">Niveau ${escape(state.level)}</p>
      <h1 class="page-title">${escape(state.scenario.title)}</h1>
      <p class="subtitle">${escape(levelData().goal?.text ?? levelData().goal)}</p>
      ${translation(levelData().goal?.translation)}
    </header>
    <ol class="steps" aria-label="Übungsschritte">
      ${['Vorbereitung','Gespräch','Rückmeldung'].map((step, index) => `<li ${stage === index + 1 ? 'aria-current="step"' : ''}>${index + 1}. ${step}</li>`).join('')}
    </ol>
  `;
}

function voices() {
  const { samples, selected, transcript } = state.voices;
  return `
    <button class="back" data-action="home"><span aria-hidden="true">←</span> Alle Situationen</button>
    <header class="page-head"><h1 class="page-title">Stimmen vergleichen</h1>
      <p class="subtitle">Hör denselben deutschen Satz mit drei Stimmen. Die Stimme für die Übungen ist gekennzeichnet.</p>
    </header>
    ${transcript ? `<blockquote class="comparison-text"><p>${escape(transcript)}</p></blockquote>` : ''}
    <section class="scenario-grid" aria-label="Stimmproben">${samples.map(voice => `
      <article class="scenario voice-card">
        <span class="sound-avatar" aria-hidden="true"><i></i><i></i><i></i></span>
        <h2>${escape(voice.name)}</h2>
        ${voice.id === selected ? '<p class="voice-selection">Stimme in den Übungen</p>' : ''}
        <p>${escape(voice.description)}</p>
        <audio controls preload="none" src="/voice/${encodeURIComponent(voice.id)}.mp3" aria-label="${escape(voice.name)} anhören"></audio>
      </article>`).join('')}</section>
    ${samples.length ? '' : '<p class="note">Die Stimmproben sind gerade nicht verfügbar.</p>'}
    <p id="audio-status" role="status" ${state.audioStatus ? '' : 'hidden'} class="note">${escape(state.audioStatus)}</p>`;
}

function prepHelp(correct) {
  if (state.answer === null) return 'Wähle zuerst eine Antwort. Dann kannst du sie prüfen und das Gespräch starten.';
  if (!state.prepChecked) return 'Prüfe deine ausgewählte Antwort, bevor du das Gespräch startest.';
  if (!correct) return 'Wähle die passende Antwort und prüfe sie, damit du das Gespräch starten kannst.';
  return '';
}

function prep() {
  const data = levelData().prep;
  const correct = state.answer === data.correctIndex;
  const model = data.options[data.correctIndex];
  const feedback = data.options[state.answer]?.feedback ?? data.feedback;
  return `${header()}
    <section class="panel" aria-labelledby="prep-title">
      <h2 id="prep-title">Kurze Vorbereitung</h2>
      <fieldset class="options">
        <legend>${escape(data.question)}</legend>
        ${translation(data.translation)}
        ${data.options.map((option, index) => `
          <div class="option-wrap">
            <label class="choice"><input type="radio" name="exercise" value="${index}" ${state.answer === index ? 'checked' : ''}>
              <span>${escape(option.text)}</span>
            </label>
            ${translation(option.translation, 'Übersetzung dieser Antwort anzeigen')}
          </div>`).join('')}
      </fieldset>
      <div class="action-row">
        <button class="secondary" data-action="check" id="check-button" aria-describedby="prep-help" ${state.answer === null ? 'disabled' : ''}>Antwort prüfen</button>
        <button class="primary" data-action="start" id="start-button" aria-describedby="prep-help" ${state.prepChecked && correct ? '' : 'disabled'}>Gespräch starten</button>
      </div>
      <p id="prep-help" class="action-help">${escape(prepHelp(correct))}</p>
      ${state.prepChecked ? `
        <section id="prep-status" aria-label="Rückmeldung zur Vorbereitung" tabindex="-1" class="note ${correct ? 'success' : 'try-again'}">
          <h3>${correct ? 'Das passt zur Situation' : 'Diese Antwort passt hier nicht'}</h3>
          <p>${escape(feedback?.text)}</p>
          ${translation(feedback?.translation, 'Übersetzung der Erklärung anzeigen')}
          ${correct ? '' : `<p><strong>Passende Antwort</strong><br>${escape(model.text)}</p>
            ${translation(model.translation, 'Übersetzung der passenden Antwort anzeigen')}`}
        </section>` : ''}
    </section>`;
}

function responseControls(turn) {
  const blocked = state.busy || Boolean(recording);
  const own = state.mode === 'written';
  const choices = state.mode === 'choices';
  const progressHelp = state.busy ? 'Deine Antwort wird geprüft.' : recording ? 'Stoppe zuerst die Aufnahme.'
    : !state.replies.length ? 'Du kannst das Gespräch nach der ersten passenden Antwort beenden.' : '';
  return `
      <section class="panel dialogue-note" aria-labelledby="reply-title">
        <h2 id="reply-title">Jetzt bist du dran</h2>
        <p>Wähle eine Antwort oder probiere eine eigene Formulierung.</p>
        <div class="level-picker response-picker" role="group" aria-label="Antwortmodus">
          ${[['choices','Antwort auswählen'], ['written','Selbst schreiben'], ['demo','Beispiel ansehen']].map(([mode, label]) => `<button data-action="mode" data-mode="${mode}" aria-pressed="${state.mode === mode}" ${blocked ? 'disabled' : ''}>${label}</button>`).join('')}
        </div>
        ${choices ? `
          <fieldset class="options" ${blocked ? 'disabled' : ''}>
            <legend>Welche Antwort passt am besten?</legend>
            ${turn.choices.map((choice, index) => `
              <div class="option-wrap">
                <label class="choice"><input type="radio" name="dialogue-choice" value="${index}" ${state.selectedChoice === index ? 'checked' : ''}>
                  <span>${escape(choice.text)}</span>
                </label>
                ${translation(choice.translation, 'Übersetzung dieser Antwort anzeigen')}
              </div>`).join('')}
          </fieldset>
          <button type="button" class="primary" data-action="choice" id="choice-button" aria-describedby="choice-help" ${blocked || state.selectedChoice === null ? 'disabled' : ''}>Gesprächsantwort prüfen</button>
          <p id="choice-help" class="action-help">${blocked ? escape(progressHelp) : state.selectedChoice === null ? 'Wähle zuerst eine der Antworten.' : ''}</p>
        ` : own ? `
          <p class="notice" id="mic-notice">Die Aufnahme bleibt im Browser. Höre sie zur Kontrolle an und schreib deine Antwort selbst. Diese Vorschau erkennt gesprochene Wörter noch nicht.</p>
          <p id="text-help" class="action-help">Schreib einen ganzen Satz. Die Demo erkennt vorbereitete Formulierungen und kann freie Antworten noch nicht zuverlässig bewerten.</p>
          <div class="confirmation">
            <label for="confirm-text"><strong>Deine Textantwort</strong></label>
            <textarea id="confirm-text" rows="2" maxlength="500" aria-describedby="text-help" ${blocked ? 'disabled' : ''}>${escape(state.answerText)}</textarea>
            <div class="action-row"><button type="button" class="primary" id="text-button" data-action="written" aria-describedby="text-button-help" ${blocked || !state.answerText.trim() ? 'disabled' : ''}>Textantwort prüfen</button>
              <button type="button" class="secondary" id="mic-button" data-action="mic" aria-describedby="mic-notice" ${state.busy ? 'disabled' : ''}>${recording ? 'Aufnahme stoppen' : 'Aufnahme testen'}</button>
            </div>
            <p class="action-help" id="text-button-help">${blocked ? escape(progressHelp) : !state.answerText.trim() ? 'Gib zuerst eine Antwort ein.' : ''}</p>
            ${recordedClip ? `<audio class="recorded-clip" controls preload="metadata" src="${escape(recordedClip)}" aria-label="Deine Aufnahme anhören"></audio>` : ''}
          </div>
        ` : `
          <div class="note">
            <strong>So kannst du antworten</strong>
            <p>${escape(turn.choices.find(choice => choice.correct)?.text)}</p>
            ${translation(turn.choices.find(choice => choice.correct)?.translation, 'Übersetzung der Beispielantwort anzeigen')}
            <p>Das Beispiel führt den Dialog weiter. Es zählt nicht als eigene Antwort.</p>
            <div class="action-row"><button class="secondary" id="sample-button" data-action="sample" ${blocked ? 'disabled' : ''}>Mit Beispiel fortfahren</button></div>
          </div>`}
        ${state.rejection ? `
          <section id="attempt-feedback" aria-label="Rückmeldung zur Antwort" tabindex="-1" class="note try-again">
            <h3>${choices ? 'Diese Antwort passt hier nicht' : 'Diese Formulierung erkennt die Demo noch nicht'}</h3>
            <p>${escape(state.rejection.feedback?.text)}</p>
            ${translation(state.rejection.feedback?.translation, 'Übersetzung der Erklärung anzeigen')}
            ${state.rejection.hint ? `<p>${escape(state.rejection.hint.text)}</p>${translation(state.rejection.hint.translation, 'Übersetzung des Tipps anzeigen')}` : ''}
            <p><strong>Passende Antwort</strong><br>${escape(state.rejection.solution?.text)}</p>
            ${translation(state.rejection.solution?.translation, 'Übersetzung der passenden Antwort anzeigen')}
          </section>` : ''}
        <div class="action-row"><button class="quiet" data-action="finish" aria-describedby="finish-help" ${!state.replies.length || blocked ? 'disabled' : ''}>Gespräch beenden</button></div>
        <p id="finish-help" class="action-help">${escape(progressHelp)}</p>
        ${statusMessage()}
      </section>
  `;
}

function dialogue() {
  const data = levelData();
  const complete = state.turn === data.turns.length;
  const turn = data.turns[state.turn];
  const cue = state.simplified ? turn?.help : turn;
  const reply = state.replies.at(-1);
  const canPlay = !state.busy && !recording;
  const replyLabel = { written: 'Deine letzte Textantwort', choice: 'Deine gewählte Antwort', sample: 'Verwendetes Beispiel' }[reply?.kind];
  return `${header()}
    <section class="panel dialogue-panel" aria-label="Gespräch">
      <div class="dialogue-meta">
        <span class="sound-avatar" aria-hidden="true"><i></i><i></i><i></i></span>
        <div><h2>${escape(state.scenario.role)}</h2><p>${complete ? 'Dialog beendet' : `Runde ${state.turn + 1} von ${data.turns.length}`}</p></div>
      </div>
      ${reply ? `<div class="echo"><strong>${replyLabel}</strong>${escape(reply.text)}${translation(reply.translation, 'Übersetzung der letzten Antwort anzeigen')}</div>` : ''}
      ${reply?.feedback ? `<div class="note success"><p>${escape(reply.feedback.text)}</p>${translation(reply.feedback.translation, 'Übersetzung der Erklärung anzeigen')}</div>` : ''}
      ${reply?.reaction ? `<div class="transcript partner-reaction"><strong>${escape(state.scenario.role)}</strong><p>${escape(reply.reaction.text)}</p>${translation(reply.reaction.translation, 'Übersetzung der Reaktion anzeigen')}</div>` : ''}
      ${cue ? `
        <div class="action-row">
          <button class="primary" data-action="play" ${canPlay ? '' : 'disabled'}>${state.simplified ? 'Einfache Antwort anhören' : 'Antwort anhören'}</button>
          <button class="secondary" data-action="repeat" ${canPlay ? '' : 'disabled'}>Wiederholen</button>
          <button class="secondary" data-action="simplify" ${canPlay ? '' : 'disabled'}>${state.simplified ? 'Original anhören' : 'Einfacher bitte'}</button>
          <button class="quiet" data-action="toggle-transcript" aria-expanded="${state.transcript}" aria-controls="cue-text">${state.transcript ? 'Text ausblenden' : 'Text anzeigen'}</button>
        </div>
        ${canPlay ? '' : '<p class="action-help">Die Wiedergabe ist nach deiner Aufnahme oder Antwort wieder verfügbar.</p>'}
        <div id="cue-text" class="transcript" ${state.transcript ? '' : 'hidden'}>${escape(cue.text)}</div>
        ${translation(cue.translation)}
        <p id="audio-status" role="status" ${state.audioStatus ? '' : 'hidden'} class="note">${escape(state.audioStatus)}</p>` : ''}
    </section>
    ${complete ? `<section class="panel"><h2>Rückmeldung zum Dialog</h2><p>Sieh dir an, welche Antworten du geübt hast.</p><div class="action-row">
      <button class="primary" data-action="finish" ${state.busy ? 'disabled' : ''}>Rückmeldung ansehen</button></div>${statusMessage()}</section>` : responseControls(turn)}
  `;
}

function statusMessage() {
  return `<p id="turn-status" class="note" ${state.status ? '' : 'hidden'}>${escape(state.status)}</p>`;
}

function feedback() {
  const { positive, corrections, complete, credit, writtenCount } = state.feedback;
  return `${header()}
    <section class="panel">
      <h2>Deine Rückmeldung</h2>
      <p class="action-help">${credit ? 'Mit eigenen Textantworten abgeschlossen. Deine Übung wurde im Verlauf gespeichert.' : complete ? 'Geführter Dialog abgeschlossen. Auswahl und Beispiele zählen nicht als eigene Antworten im Verlauf.' : 'Du hast den Dialog vorzeitig beendet.'}</p>
      <div class="note ${credit ? 'success' : ''}"><strong>${credit ? 'Das ist gut gelungen' : 'Das hast du geübt'}</strong><p>${escape(positive.text)}</p>
      ${translation(positive.translation)}</div>
      ${corrections.map(item => `
        <article class="correction">
          <h3>Das kannst du verbessern</h3>
          <p>Deine Antwort: <q>${escape(item.source)}</q></p>
          ${translation(item.sourceTranslation, 'Persische Übersetzung deiner Antwort anzeigen')}
          <p class="better">So klingt es natürlicher: <q>${escape(item.replacement)}</q></p>
          ${translation(item.replacementTranslation, 'Persische Übersetzung des Beispiels anzeigen')}
          <p>${escape(item.explanation)}</p>
          ${translation(item.translation)}
        </article>`).join('')}
      ${!corrections.length && writtenCount ? '<p class="note">Zu deinen Textantworten gibt es hier keine vorbereitete Korrektur.</p>' : ''}
      <div class="action-row"><button class="primary" data-action="retry">Noch einmal üben</button>
      <button class="secondary" data-action="home">Andere Situation wählen</button></div>
    </section>`;
}

function render() {
  const priorFocus = document.activeElement;
  const focusAction = screen.contains(priorFocus) ? priorFocus.dataset.action : null;
  const focusLevel = priorFocus?.dataset.level;
  const focusMode = priorFocus?.dataset.mode;
  const currentPage = state.page;
  announcer.textContent = state.status;
  for (const [nav, active] of [[practiceNav, !['history', 'voices'].includes(currentPage)], [historyNav, currentPage === 'history'], [voicesNav, currentPage === 'voices']]) {
    if (active) nav.setAttribute('aria-current', 'page');
    else nav.removeAttribute('aria-current');
  }
  breadcrumb.textContent = {home: 'Übungsübersicht', history: 'Verlauf', voices: 'Stimmen', prep: 'Vorbereitung', talk: 'Gespräch', feedback: 'Rückmeldung'}[currentPage];
  screen.innerHTML = { home, history, voices, prep, talk: dialogue, feedback }[currentPage]();
  if (focusAction) {
    const next = [...screen.querySelectorAll('button[data-action]')].find(button =>
      button.dataset.action === focusAction && (!focusLevel || button.dataset.level === focusLevel) &&
      (!focusMode || button.dataset.mode === focusMode));
    next?.focus();
  }
}

async function request(path, data) {
  const response = await fetch(path, data === undefined ? undefined : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Bitte versuche es noch einmal.');
  return result;
}

function stopVoice() {
  if (!playback) return;
  playback.onended = playback.onerror = null;
  playback.pause();
  playback = null;
}

function audioStatus(message) {
  state.audioStatus = message;
  const element = document.querySelector('#audio-status');
  if (element) {
    element.textContent = message;
    element.hidden = !message;
  }
}

function playFixture(uri, message, retry) {
  stopVoice();
  const player = new Audio(uri);
  playback = player;
  player.onended = () => {
    if (playback !== player) return;
    playback = null;
    audioStatus('');
  };
  audioStatus(message);
  player.play().catch(() => {
    if (playback === player) audioStatus(retry);
  });
}

function play() {
  if (!levelData().turns[state.turn] || recording || state.busy) return;
  const variant = state.simplified ? 'help' : 'main';
  const uri = `/audio/${state.scenario.id}-${state.level.toLowerCase()}-${state.turn + 1}-${variant}.mp3`;
  playFixture(uri, 'Antwort wird abgespielt …', 'Die Antwort konnte nicht abgespielt werden. Zeige den Text an oder versuche es erneut.');
}

function discardClip() {
  if (!recordedClip) return;
  URL.revokeObjectURL(recordedClip);
  recordedClip = null;
}

function releaseRecording(entry) {
  clearInterval(entry.probe);
  clearTimeout(entry.cutoff);
  entry.stream.getTracks().forEach(track => track.stop());
  entry.context?.close().catch(() => {});
}

function abortRecording() {
  if (!recording) return;
  const entry = recording;
  recording = null;
  entry.recorder.onstop = null;
  if (entry.recorder.state !== 'inactive') entry.recorder.stop();
  releaseRecording(entry);
}

function returnTo(page) {
  run++;
  stopVoice();
  abortRecording();
  discardClip();
  state.busy = false;
  setPage(page);
}

function begin(scenario) {
  if (!scenario) return;
  state.scenario = scenario;
  state.answer = null;
  state.prepChecked = false;
  state.turn = 0;
  state.replies = [];
  state.feedback = null;
  state.simplified = false;
  state.transcript = false;
  state.mode = 'choices';
  state.selectedChoice = null;
  state.answerText = '';
  state.rejection = null;
  returnTo('prep');
}

async function submit(kind) {
  if (state.busy || recording) return;
  const session = run;
  let advanced = false;
  state.busy = true;
  state.status = 'Antwort wird geprüft …';
  state.rejection = null;
  render();
  try {
    const result = await request('/api/mock/turn', {
      scenario: state.scenario.id, level: state.level, turn: state.turn,
      kind, text: kind === 'written' ? state.answerText : undefined,
      choice: kind === 'choice' ? state.selectedChoice : undefined,
    });
    if (session !== run) return;
    state.status = '';
    if (result.status === 'empty') {
      state.status = 'Gib zuerst eine Antwort ein.';
    } else if (result.status === 'rejected') {
      state.rejection = result;
    } else if (result.status === 'accepted') {
      stopVoice();
      discardClip();
      state.replies.push(result);
      state.turn++;
      advanced = true;
      state.simplified = false;
      state.transcript = false;
      state.selectedChoice = null;
      state.answerText = '';
      state.audioStatus = '';
    }
  } catch (error) {
    if (session === run) state.status = error.message || 'Die Antwort konnte nicht geprüft werden. Versuche es erneut.';
  } finally {
    if (session === run) {
      state.busy = false;
      render();
      if (state.rejection) document.querySelector('#attempt-feedback')?.focus();
      else if (advanced) screen.querySelector('[data-action=play], [data-action=finish]')?.focus();
      else screen.querySelector(`[data-action=${kind}]`)?.focus();
    }
  }
}

async function microphone() {
  if (recording) {
    if (recording.recorder.state === 'recording') recording.recorder.stop();
    return;
  }
  if (state.busy) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    state.status = 'Das Mikrofon ist in diesem Browser nicht verfügbar. Du kannst deine Antwort schreiben.';
    render();
    return;
  }
  const session = run;
  state.busy = true;
  state.status = 'Warte auf Zugriff auf das Mikrofon …';
  render();
  let stream;
  try {
    stopVoice();
    discardClip();
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (session !== run) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    const recorder = new MediaRecorder(stream);
    const started = performance.now();
    const entry = { recorder, stream, signal: false, context: null, chunks: [] };
    recording = entry;
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (AudioContext) {
      try {
        entry.context = new AudioContext();
        const analyser = entry.context.createAnalyser();
        entry.context.createMediaStreamSource(stream).connect(analyser);
        const waveform = new Uint8Array(analyser.fftSize);
        entry.probe = setInterval(() => {
          analyser.getByteTimeDomainData(waveform);
          if (waveform.some(value => Math.abs(value - 128) > 3)) entry.signal = true;
        }, 80);
      } catch {
        entry.context?.close().catch(() => {});
        entry.context = null;
      }
    }
    recorder.ondataavailable = event => {
      if (event.data.size) entry.chunks.push(event.data);
    };
    recorder.onstop = () => {
      if (recording !== entry) return;
      recording = null;
      const tooShort = performance.now() - started < 450;
      const silent = entry.context?.state === 'running' && !entry.signal;
      releaseRecording(entry);
      if (tooShort || silent || !entry.chunks.length) {
        state.status = 'Die Aufnahme war zu kurz oder zu leise. Versuche es erneut oder schreib deine Antwort.';
      } else {
        const sample = new Blob(entry.chunks, { type: recorder.mimeType || entry.chunks[0].type });
        recordedClip = URL.createObjectURL(sample);
        state.status = 'Du kannst deine Aufnahme jetzt anhören. Schreib deine Antwort in das Textfeld.';
      }
      render();
      document.querySelector(recordedClip ? '#confirm-text' : '#mic-button')?.focus();
    };
    recorder.onerror = () => {
      if (recording !== entry) return;
      abortRecording();
      state.status = 'Die Aufnahme wurde unterbrochen. Versuche es erneut oder schreib deine Antwort.';
      render();
    };
    recorder.start();
    entry.cutoff = setTimeout(() => {
      if (recording === entry && recorder.state === 'recording') recorder.stop();
    }, 15_000);
    state.status = 'Aufnahme läuft. Sprich jetzt.';
  } catch (error) {
    if (session !== run) return;
    if (recording) abortRecording();
    else stream?.getTracks().forEach(track => track.stop());
    state.status = error.name === 'NotAllowedError'
      ? 'Der Mikrofonzugriff wurde nicht erlaubt. Du kannst ihn in den Browser-Einstellungen erlauben oder deine Antwort schreiben.'
      : 'Das Mikrofon konnte nicht gestartet werden. Schreib deine Antwort oder versuche es erneut.';
  } finally {
    if (session === run) {
      state.busy = false;
      render();
    }
  }
}

async function finish() {
  if (!state.replies.length || state.busy || recording) return;
  const session = run;
  state.busy = true;
  state.status = 'Rückmeldung wird erstellt …';
  render();
  try {
    const result = await request('/api/mock/feedback', {
      scenario: state.scenario.id, level: state.level,
      turns: state.replies.map(({ kind, text, choice }) => ({ kind, text, choice })),
    });
    if (session !== run) return;
    stopVoice();
    state.feedback = result;
    if (result.credit) markComplete();
    setPage('feedback');
  } catch (error) {
    if (session === run) state.status = error.message || 'Die Rückmeldung konnte nicht geladen werden.';
  } finally {
    if (session === run) {
      state.busy = false;
      render();
    }
  }
}

practiceNav.addEventListener('click', () => returnTo('home'));
historyNav.addEventListener('click', () => returnTo('history'));
voicesNav.addEventListener('click', () => returnTo('voices'));
screen.addEventListener('play', event => {
  if (!(event.target instanceof HTMLAudioElement)) return;
  stopVoice();
  for (const player of screen.querySelectorAll('audio')) {
    if (player !== event.target) player.pause();
  }
}, true);
screen.addEventListener('input', event => {
  if (event.target.id !== 'confirm-text') return;
  state.answerText = event.target.value;
  document.querySelector('#text-button').disabled = !state.answerText.trim();
  document.querySelector('#text-button-help').textContent = state.answerText.trim() ? '' : 'Gib zuerst eine Antwort ein.';
});
screen.addEventListener('change', event => {
  if (event.target.name === 'exercise') {
    state.answer = Number(event.target.value);
    state.prepChecked = false;
    document.querySelector('#check-button').disabled = false;
    document.querySelector('#start-button').disabled = true;
    document.querySelector('#prep-help').textContent = prepHelp(false);
    const feedback = document.querySelector('#prep-status');
    if (feedback) feedback.hidden = true;
  }
  if (event.target.name === 'dialogue-choice') {
    state.selectedChoice = Number(event.target.value);
    document.querySelector('#choice-button').disabled = false;
    document.querySelector('#choice-help').textContent = '';
  }
});
screen.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  switch (button.dataset.action) {
    case 'home': returnTo('home'); break;
    case 'level': state.level = button.dataset.level; render(); break;
    case 'pick': begin(state.scenarios.find(item => item.id === button.dataset.scenario)); break;
    case 'retry': begin(state.scenario); break;
    case 'check':
      state.prepChecked = true;
      render();
      document.querySelector('#prep-status')?.focus();
      break;
    case 'start': setPage('talk'); break;
    case 'play':
    case 'repeat': play(); break;
    case 'simplify':
      stopVoice();
      state.simplified = !state.simplified;
      state.audioStatus = '';
      render();
      play();
      break;
    case 'toggle-transcript': {
      state.transcript = !state.transcript;
      const box = document.querySelector('#cue-text');
      box.hidden = !state.transcript;
      button.setAttribute('aria-expanded', String(state.transcript));
      button.textContent = state.transcript ? 'Text ausblenden' : 'Text anzeigen';
      break;
    }
    case 'mode':
      state.mode = button.dataset.mode;
      state.rejection = null;
      state.status = '';
      render();
      break;
    case 'sample':
    case 'choice':
    case 'written': submit(button.dataset.action); break;
    case 'mic': microphone(); break;
    case 'finish': finish(); break;
  }
});
window.addEventListener('pagehide', () => {
  run++;
  abortRecording();
  discardClip();
  stopVoice();
  state.busy = false;
  state.status = '';
  state.audioStatus = '';
});
window.addEventListener('pageshow', event => {
  if (event.persisted) render();
});

Promise.all([request('/api/scenarios'), request('/api/voices').catch(() => state.voices)]).then(([scenarios, voices]) => {
  state.scenarios = scenarios;
  state.voices = voices;
  render();
}).catch(() => {
  screen.innerHTML = '<section class="panel"><h1>Übungen nicht verfügbar</h1><p role="alert">Lade die Seite neu, um es noch einmal zu versuchen.</p></section>';
});
