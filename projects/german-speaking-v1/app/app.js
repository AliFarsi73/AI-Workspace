const screen = document.querySelector('#screen');
const practiceNav = document.querySelector('#nav-practice');
const historyNav = document.querySelector('#nav-history');
const breadcrumb = document.querySelector('#breadcrumb');
const announcer = document.querySelector('#announcer');
const historyKey = 'sprechraum.completed';
const icons = { colleague: '▥', teacher: '◇', appointment: '☎︎' };
const unavailableVoices = new Set();

const state = {
  page: 'home',
  level: 'A2',
  scenarios: [],
  scenario: null,
  answer: null,
  prepChecked: false,
  turn: 0,
  replies: [],
  feedback: null,
  simplified: false,
  transcript: false,
  pendingText: null,
  busy: false,
  status: '',
  audioStatus: '',
};
let playback = null;
let utterance = null;
let recording = null;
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
        <p>Übe typische Gespräche auf Deutsch. Hör zu, antworte und erhalte danach eine Rückmeldung.</p>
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
  `;
}

function history() {
  const saved = loadHistory();
  return `
    <header class="page-head"><h1 class="page-title">Dein Verlauf</h1><p class="subtitle">Abgeschlossene Übungen auf diesem Gerät.</p></header>
    <section class="panel">${saved.length
      ? `<ul class="history-list">${saved.map(item => `<li><strong>${escape(state.scenarios.find(scenario => scenario.id === item.id)?.title)}</strong> ${escape(item.level)}</li>`).join('')}</ul>`
      : '<p>Hier erscheinen deine abgeschlossenen Übungen.</p>'}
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

function prep() {
  const data = levelData().prep;
  const correct = state.answer === data.correctIndex;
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
            ${translation(option.translation)}
          </div>`).join('')}
      </fieldset>
      <div class="action-row">
        <button class="secondary" data-action="check" id="check-button" ${state.answer === null ? 'disabled' : ''}>Antwort prüfen</button>
        <button class="primary" data-action="start" id="start-button" ${state.prepChecked && correct ? '' : 'disabled'}>Gespräch starten</button>
      </div>
      <div id="prep-status" role="status" ${state.prepChecked ? '' : 'hidden'} class="note ${correct ? 'success' : ''}">
        ${correct ? escape(data.feedback.text) : 'Versuch es noch einmal. Welche Antwort passt zur Situation?'}
        ${correct ? translation(data.feedback.translation) : ''}
      </div>
    </section>`;
}

function dialogue() {
  const data = levelData();
  const complete = state.turn === data.turns.length;
  const turn = data.turns[state.turn];
  const cue = state.simplified ? turn?.help : turn;
  const reply = state.replies.at(-1);
  return `${header()}
    <section class="panel dialogue-panel" aria-label="Gespräch">
      <div class="dialogue-meta">
        <span class="sound-avatar" aria-hidden="true"><i></i><i></i><i></i></span>
        <div><h2>${escape(state.scenario.role)}</h2><p>${complete ? 'Gespräch abgeschlossen' : `Runde ${state.turn + 1} von ${data.turns.length}`}</p></div>
      </div>
      ${reply ? `<div class="echo"><strong>Deine letzte Antwort</strong>${escape(reply.text)}${translation(reply.translation)}</div>` : ''}
      ${cue ? `
        <div class="action-row">
          <button class="primary" data-action="play">${state.simplified ? 'Einfache Antwort anhören' : 'Antwort anhören'}</button>
          <button class="secondary" data-action="repeat">Wiederholen</button>
          <button class="secondary" data-action="simplify">${state.simplified ? 'Original anzeigen' : 'Einfacher bitte'}</button>
          <button class="quiet" data-action="toggle-transcript" aria-expanded="${state.transcript}" aria-controls="cue-text">${state.transcript ? 'Text ausblenden' : 'Text anzeigen'}</button>
        </div>
        <div id="cue-text" class="transcript" ${state.transcript ? '' : 'hidden'}>${escape(cue.text)}</div>
        ${translation(cue.translation)}
        <p id="audio-status" role="status" ${state.audioStatus ? '' : 'hidden'} class="note">${escape(state.audioStatus)}</p>` : ''}
    </section>
    ${complete ? `<section class="panel"><h2>Übung abgeschlossen</h2><div class="action-row">
      <button class="primary" data-action="finish" ${state.busy ? 'disabled' : ''}>Rückmeldung ansehen</button></div>${statusMessage()}</section>` : `
      <section class="panel dialogue-note" aria-labelledby="reply-title">
        <h2 id="reply-title">Jetzt bist du dran</h2>
        <p>Du kannst eine Aufnahme ausprobieren oder mit einer Beispielantwort weitermachen.</p>
        <p class="notice" id="mic-notice">In dieser Demo bleibt deine Aufnahme auf diesem Gerät. Die Spracherkennung ist simuliert. Du kannst den Beispieltext vor dem Senden bearbeiten.</p>
        <div class="action-row">
          <button class="primary" id="mic-button" data-action="mic" aria-describedby="mic-notice" ${state.busy ? 'disabled' : ''}>${recording ? 'Aufnahme stoppen' : 'Aufnahme starten'}</button>
          <button class="secondary" id="sample-button" data-action="sample" ${state.busy || recording ? 'disabled' : ''}>Beispielantwort verwenden</button>
          <button class="quiet" data-action="finish" ${!state.replies.length || state.busy || recording ? 'disabled' : ''}>Gespräch beenden</button>
        </div>
        ${state.pendingText !== null ? `
          <div class="confirmation">
            <label for="confirm-text"><strong>Simulierte Antwort bearbeiten oder übernehmen</strong></label>
            <textarea id="confirm-text" rows="2" maxlength="500" ${state.busy ? 'disabled' : ''}>${escape(state.pendingText)}</textarea>
            <div class="action-row"><button class="primary" data-action="confirm" ${state.busy ? 'disabled' : ''}>Antwort übernehmen</button></div>
          </div>` : ''}
        ${statusMessage()}
      </section>`}
  `;
}

function statusMessage() {
  return `<p id="turn-status" class="note" ${state.status ? '' : 'hidden'}>${escape(state.status)}</p>`;
}

function feedback() {
  const { positive, corrections, complete } = state.feedback;
  return `${header()}
    <section class="panel">
      <h2>Deine Rückmeldung</h2>
      <div class="note success"><strong>Das ist gut gelungen</strong><p>${escape(positive.text)}</p>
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
      ${!corrections.length ? `<p class="note">${complete ? 'Zu deinen Antworten gibt es in dieser Demo keine vorbereitete Korrektur.' : 'Du kannst die ganze Situation noch einmal üben.'}</p>` : ''}
      <div class="action-row"><button class="primary" data-action="retry">Noch einmal üben</button>
      <button class="secondary" data-action="home">Andere Situation wählen</button></div>
    </section>`;
}

function render() {
  const priorFocus = document.activeElement;
  const focusAction = screen.contains(priorFocus) ? priorFocus.dataset.action : null;
  const focusLevel = priorFocus?.dataset.level;
  const currentPage = state.page;
  announcer.textContent = state.status;
  practiceNav.toggleAttribute('aria-current', currentPage !== 'history');
  if (currentPage !== 'history') practiceNav.setAttribute('aria-current', 'page');
  historyNav.toggleAttribute('aria-current', currentPage === 'history');
  if (currentPage === 'history') historyNav.setAttribute('aria-current', 'page');
  breadcrumb.textContent = {home: 'Übungsübersicht', history: 'Verlauf', prep: 'Vorbereitung', talk: 'Gespräch', feedback: 'Rückmeldung'}[currentPage];
  screen.innerHTML = { home, history, prep, talk: dialogue, feedback }[currentPage]();
  if (focusAction) {
    const next = [...screen.querySelectorAll('button[data-action]')].find(button =>
      button.dataset.action === focusAction && (!focusLevel || button.dataset.level === focusLevel));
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
  if (playback) {
    playback.onended = playback.onerror = null;
    playback.pause();
    playback = null;
  }
  if (utterance) {
    utterance.onend = utterance.onerror = null;
    utterance = null;
    window.speechSynthesis?.cancel();
  }
}

function audioStatus(message) {
  state.audioStatus = message;
  const element = document.querySelector('#audio-status');
  if (element) {
    element.textContent = message;
    element.hidden = !message;
  }
}

function playFixture(uri) {
  const player = new Audio(uri);
  playback = player;
  player.onended = () => {
    if (playback === player) {
      playback = null;
      audioStatus('');
    }
  };
  audioStatus('Antwort wird abgespielt …');
  player.play().catch(error => {
    if (playback !== player) return;
    if (error.name === 'NotAllowedError') {
      audioStatus('Tippe auf „Antwort anhören“, um den Ton zu starten.');
    } else {
      audioStatus('Die Antwort konnte nicht abgespielt werden. Zeige den Text an oder versuche es erneut.');
    }
  });
}

function play() {
  const turn = levelData().turns[state.turn];
  if (!turn || recording || state.busy) return;
  stopVoice();
  const variant = state.simplified ? 'help' : 'main';
  const text = state.simplified ? turn.help.text : turn.text;
  const uri = `/audio/${state.scenario.id}-${state.level.toLowerCase()}-${state.turn + 1}-${variant}.mp3`;
  const synthesis = window.speechSynthesis;
  const voice = synthesis?.getVoices().find(item => /^de(?:-|$)/i.test(item.lang) && item.localService &&
    !unavailableVoices.has(item.voiceURI || item.name));
  if (!voice || !window.SpeechSynthesisUtterance) {
    playFixture(uri);
    return;
  }
  const speech = new SpeechSynthesisUtterance(text);
  utterance = speech;
  speech.lang = voice.lang;
  speech.voice = voice;
  speech.rate = state.level === 'A2' ? .88 : .95;
  speech.onend = () => {
    if (utterance !== speech) return;
    utterance = null;
    audioStatus('');
  };
  const useFixture = () => {
    if (utterance !== speech) return;
    utterance = null;
    unavailableVoices.add(voice.voiceURI || voice.name);
    playFixture(uri);
  };
  speech.onerror = useFixture;
  audioStatus('Antwort wird abgespielt …');
  try {
    synthesis.speak(speech);
  } catch {
    useFixture();
  }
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
  state.pendingText = null;
  returnTo('prep');
}

async function submit(kind, text) {
  if (state.busy || recording) return;
  const session = run;
  let advanced = false;
  state.busy = true;
  if (kind === 'confirmed') state.pendingText = text;
  state.status = 'Antwort wird geprüft …';
  render();
  try {
    const result = await request('/api/mock/turn', {
      scenario: state.scenario.id, level: state.level, turn: state.turn, kind, text,
    });
    if (session !== run) return;
    if (result.status === 'unclear') {
      state.status = kind === 'confirmed'
        ? 'Gib eine Antwort ein oder verwende die Beispielantwort.'
        : 'Die Aufnahme war nicht deutlich. Bitte wiederhole deine Antwort.';
    } else if (result.status === 'confirm') {
      state.pendingText = result.text;
      state.status = 'Das ist ein vorbereiteter Beispieltext. Du kannst ihn bearbeiten, bevor du ihn übernimmst.';
    } else {
      stopVoice();
      state.replies.push({ text: result.text, translation: result.translation });
      state.turn++;
      advanced = true;
      state.simplified = false;
      state.transcript = false;
      state.pendingText = null;
      state.audioStatus = '';
      state.status = '';
    }
  } catch (error) {
    if (session === run) state.status = error.message || 'Die Antwort konnte nicht gesendet werden. Versuche es erneut.';
  } finally {
    if (session === run) {
      state.busy = false;
      render();
      if (state.pendingText !== null) document.querySelector('#confirm-text')?.focus();
      else if (advanced) screen.querySelector('[data-action=play], [data-action=finish]')?.focus();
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
    state.status = 'Das Mikrofon ist in diesem Browser nicht verfügbar. Verwende eine Beispielantwort.';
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
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (session !== run) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    const recorder = new MediaRecorder(stream);
    const started = performance.now();
    const entry = { recorder, stream, signal: false, context: null, hasData: false };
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
      if (event.data.size) entry.hasData = true;
    };
    recorder.onstop = () => {
      if (recording !== entry) return;
      recording = null;
      const tooShort = performance.now() - started < 450;
      const silent = entry.context?.state === 'running' && !entry.signal;
      releaseRecording(entry);
      submit(tooShort || silent || !entry.hasData ? 'unclear' : 'recorded');
    };
    recorder.onerror = () => {
      if (recording !== entry) return;
      abortRecording();
      state.status = 'Die Aufnahme wurde unterbrochen. Versuche es erneut oder verwende die Beispielantwort.';
      render();
    };
    recorder.start();
    entry.cutoff = setTimeout(() => {
      if (recording === entry && recorder.state === 'recording') recorder.stop();
    }, 15_000);
    state.pendingText = null;
    state.status = 'Aufnahme läuft. Sprich jetzt.';
  } catch (error) {
    if (session !== run) return;
    if (recording) abortRecording();
    else stream?.getTracks().forEach(track => track.stop());
    state.status = error.name === 'NotAllowedError'
      ? 'Der Mikrofonzugriff wurde nicht erlaubt. Du kannst ihn in deinen Browser-Einstellungen erlauben oder eine Beispielantwort verwenden.'
      : 'Das Mikrofon konnte nicht gestartet werden. Verwende eine Beispielantwort oder versuche es erneut.';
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
      scenario: state.scenario.id, level: state.level, turns: state.replies.map(reply => reply.text),
    });
    if (session !== run) return;
    stopVoice();
    state.feedback = result;
    if (result.complete) markComplete();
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
screen.addEventListener('change', event => {
  if (event.target.name !== 'exercise') return;
  state.answer = Number(event.target.value);
  state.prepChecked = false;
  document.querySelector('#check-button').disabled = false;
  document.querySelector('#start-button').disabled = true;
  document.querySelector('#prep-status').hidden = true;
});
screen.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  switch (button.dataset.action) {
    case 'home': returnTo('home'); break;
    case 'level': state.level = button.dataset.level; render(); break;
    case 'pick': begin(state.scenarios.find(item => item.id === button.dataset.scenario)); break;
    case 'retry': begin(state.scenario); break;
    case 'check': state.prepChecked = true; render(); break;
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
    case 'sample': submit('sample'); break;
    case 'confirm': submit('confirmed', document.querySelector('#confirm-text').value); break;
    case 'mic': microphone(); break;
    case 'finish': finish(); break;
  }
});
window.addEventListener('pagehide', () => {
  run++;
  abortRecording();
  stopVoice();
  state.busy = false;
  state.status = '';
  state.audioStatus = '';
});
window.addEventListener('pageshow', event => {
  if (event.persisted) render();
});

request('/api/scenarios').then(scenarios => {
  state.scenarios = scenarios;
  render();
}).catch(() => {
  screen.innerHTML = '<section class="panel"><h1>Übungen nicht verfügbar</h1><p role="alert">Lade die Seite neu, um es noch einmal zu versuchen.</p></section>';
});
