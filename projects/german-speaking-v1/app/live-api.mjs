import colleague from '../content/colleague.json' with { type: 'json' };
import teacher from '../content/teacher.json' with { type: 'json' };
import appointment from '../content/appointment.json' with { type: 'json' };
import { buildTurnMessages, buildFeedbackMessages, buildTranslationMessages } from './live-pedagogy.mjs';
import { equalInvite, openSession, sealSession, sourceKey, validSessionSecret } from './live-session.mjs';
import { limits } from './usage-ledger.mjs';

const lessons = new Map([colleague, teacher, appointment].map(item => [item.id, item]));
const encoder = new TextEncoder();
const jsonLimit = 37000;
const audioLimit = 480044;
const maxLearner = 420;
const maxReply = 420;
const outputTokens = 384;
const textModel = '@cf/qwen/qwen3-30b-a3b-fp8';
const speechModel = '@cf/openai/whisper-large-v3-turbo';

export const safeHeaders = Object.freeze({
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'self'; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
});

class Failure extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function json(data, status = 200) {
  return Response.json(data, { status, headers: safeHeaders });
}

function fail(status, message) {
  throw new Failure(status, message);
}

function exactHttpsOrigin(url) {
  try {
    const value = new URL(url);
    return value.protocol === 'https:' && url === value.origin;
  } catch {
    return false;
  }
}

function piperUrl(env) {
  if (typeof env.LIVE_TTS_SECRET !== 'string' || env.LIVE_TTS_SECRET.length < 32 ||
      !env.LIVE_TTS_ACCESS_CLIENT_ID || !env.LIVE_TTS_ACCESS_CLIENT_SECRET) return null;
  try {
    const url = new URL(env.LIVE_TTS_URL);
    if (url.protocol === 'https:' && !url.username && !url.password && !url.hash && !url.search) return url;
  } catch {
    // TTS uses a local device voice until a private Piper endpoint is configured.
  }
  return null;
}

function readiness(env, url) {
  const wantsPiper = Boolean(env.LIVE_TTS_URL || env.LIVE_TTS_SECRET ||
    env.LIVE_TTS_ACCESS_CLIENT_ID || env.LIVE_TTS_ACCESS_CLIENT_SECRET);
  return env.LIVE_ENABLED === '1' && exactHttpsOrigin(env.LIVE_ORIGIN) && url.origin === env.LIVE_ORIGIN &&
    typeof env.LIVE_INVITE_CODE === 'string' && env.LIVE_INVITE_CODE.length >= 16 && env.LIVE_INVITE_CODE.length <= 128 &&
    validSessionSecret(env.LIVE_SESSION_KEY) && typeof env.AI?.run === 'function' &&
    typeof env.USAGE?.idFromName === 'function' && typeof env.USAGE?.get === 'function' &&
    (!wantsPiper || Boolean(piperUrl(env)));
}

async function boundedBytes(stream, maximum, status = 413) {
  if (!stream) fail(400, 'Die Anfrage ist leer.');
  const reader = stream.getReader();
  const parts = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximum) {
        await reader.cancel();
        fail(status, 'Die Daten sind zu groß.');
      }
      parts.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  return bytes;
}

async function input(request, allowAudio) {
  const contentType = request.headers.get('Content-Type') ?? '';
  const multipart = allowAudio && /^multipart\/form-data\s*;/i.test(contentType);
  if (!multipart && !/^application\/json(?:\s*;|$)/i.test(contentType)) fail(415, 'Dieses Datenformat ist nicht erlaubt.');
  const cap = multipart ? audioLimit + jsonLimit + 4096 : jsonLimit;
  if (Number(request.headers.get('Content-Length')) > cap) fail(413, 'Die Daten sind zu groß.');
  const bytes = await boundedBytes(request.body, cap);
  try {
    if (!multipart) {
      const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
      return data;
    }
    const form = await new Response(bytes, { headers: { 'Content-Type': contentType } }).formData();
    if (form.getAll('session').length !== 1 || form.getAll('audio').length !== 1 || [...form.keys()].length !== 2) throw new Error();
    const audio = form.get('audio');
    if (!(audio instanceof Blob) || !['audio/wav', 'audio/wave', 'audio/x-wav'].includes(audio.type)) throw new Error();
    return { session: form.get('session'), audio };
  } catch {
    fail(400, 'Die Anfrage ist ungültig.');
  }
}

async function audioInput(blob) {
  if (blob.size > audioLimit) fail(413, 'Die Aufnahme darf höchstens 15 Sekunden lang sein.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const marker = offset => String.fromCharCode(...bytes.slice(offset, offset + 4));
  if (bytes.length <= 44 || bytes.length % 2 !== 0 ||
      marker(0) !== 'RIFF' || marker(8) !== 'WAVE' || marker(12) !== 'fmt ' || marker(36) !== 'data' ||
      view.getUint32(4, true) !== bytes.length - 8 || view.getUint32(16, true) !== 16 ||
      view.getUint16(20, true) !== 1 || view.getUint16(22, true) !== 1 ||
      view.getUint32(24, true) !== 16000 || view.getUint32(28, true) !== 32000 ||
      view.getUint16(32, true) !== 2 || view.getUint16(34, true) !== 16 ||
      view.getUint32(40, true) !== bytes.length - 44) {
    fail(400, 'Bitte nimm die Antwort erneut auf.');
  }
  return bytes;
}

function base64Audio(bytes) {
  let raw = '';
  for (let i = 0; i < bytes.length; i += 8192) raw += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(raw);
}

function safeText(value, max) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text && text.length <= max ? text : null;
}

const string = { type: 'string' };
const correctionSchema = {
  type: 'object',
  properties: { source: string, replacement: string, explanation: string },
  required: ['source', 'replacement', 'explanation'],
  additionalProperties: false,
};

const schemas = {
  turns: {
    type: 'object', properties: { accepted: { type: 'boolean' }, reply: string },
    required: ['accepted', 'reply'], additionalProperties: false,
  },
  feedback: {
    type: 'object', properties: { positive: string, corrections: { type: 'array', maxItems: 2, items: correctionSchema } },
    required: ['positive', 'corrections'], additionalProperties: false,
  },
  translation: {
    type: 'object', properties: { translation: string }, required: ['translation'], additionalProperties: false,
  },
};

function modelUnits(messages) {
  // Byte-level tokenization plus padding for provider chat and schema wrappers.
  const inputTokens = encoder.encode(JSON.stringify(messages)).length + 2048;
  return Math.ceil((inputTokens * 4625 + outputTokens * 30475) / 1_000_000);
}

async function model(env, operation, messages) {
  const result = await env.AI.run(textModel, {
    messages, stream: false, max_tokens: outputTokens, temperature: 0.25,
    response_format: { type: 'json_schema', json_schema: schemas[operation] },
  });
  const resultValue = result?.response ?? result?.choices?.[0]?.message?.content;
  try {
    const data = typeof resultValue === 'string' ? JSON.parse(resultValue.length <= 7000 ? resultValue : '') : resultValue;
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch {
    // Invalid model output must not award progress or leak upstream output.
  }
  fail(502, 'Die KI-Antwort war nicht verfügbar. Versuche es bitte erneut.');
}

async function ledger(env, data) {
  const stub = env.USAGE.get(env.USAGE.idFromName('sprechen-pilot-v1'));
  const response = await stub.fetch(new Request('https://quota.internal/', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  }));
  if (response.status === 429) fail(429, 'Das Limit ist erreicht oder dieser Gesprächsschritt ist nicht mehr aktuell.');
  if (response.status !== 204) fail(503, 'Die Live-Übung ist vorübergehend nicht verfügbar.');
}

async function metered(env, state, operation, units, advance, run) {
  const lease = crypto.randomUUID();
  const scope = { id: state.id, version: state.version, lease };
  await ledger(env, { ...scope, action: 'reserve', operation, units });
  let result;
  let timer;
  try {
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Failure(504, 'Die Live-Antwort dauert zu lange. Versuche es bitte erneut.')), 35_000);
    });
    result = await Promise.race([run(), deadline]);
  } catch (error) {
    // Reservations are never refunded. Uncertain upstream attempts still consume quota.
    await ledger(env, { ...scope, action: 'settle', advance: false });
    if (error instanceof Failure) throw error;
    fail(502, 'Die Live-Antwort war nicht verfügbar. Versuche es bitte erneut.');
  } finally {
    clearTimeout(timer);
  }
  await ledger(env, { ...scope, action: 'settle', advance });
  return result;
}

function visibleText(state, text) {
  return text === state.reply || state.history.some(item => text === item.learner || text === item.reply) ||
    text === state.feedback?.positive ||
    state.feedback?.corrections.some(item => [item.source, item.replacement, item.explanation].includes(text));
}

function progress(state, lesson) {
  return { reply: state.reply, step: state.step, total: lesson.turns.length, complete: state.step === lesson.turns.length };
}

async function newSession(request, env, data) {
  if (data.consent !== true) fail(400, 'Bitte bestätige zuerst den Datenschutzhinweis.');
  const scenario = lessons.get(data.scenario);
  if (!scenario || !['A2', 'B1'].includes(data.level)) fail(400, 'Wähle eine Situation und ein Niveau.');
  const ip = request.headers.get('CF-Connecting-IP');
  if (!ip || !/^[0-9a-f:.]{3,48}$/i.test(ip)) fail(403, 'Diese Anfrage ist nicht erlaubt.');
  await ledger(env, { action: 'attempt', source: await sourceKey(env.LIVE_SESSION_KEY, ip) });
  if (typeof data.code !== 'string' || data.code.length > 128 || !await equalInvite(env.LIVE_INVITE_CODE, data.code)) {
    fail(403, 'Der Einladungscode ist ungültig.');
  }
  const lesson = scenario.levels[data.level];
  const state = {
    id: crypto.randomUUID(), expiry: Date.now() + limits.sessionTtl, version: 0,
    scenario: scenario.id, level: data.level, step: 0, history: [], reply: lesson.turns[0].text,
  };
  const session = await sealSession(env.LIVE_SESSION_KEY, env.LIVE_ORIGIN, state);
  await ledger(env, { action: 'start', id: state.id });
  return json({ ...progress(state, lesson), session });
}

async function turn(env, state, scenario, lesson, data) {
  if (state.step >= lesson.turns.length || state.feedback) fail(409, 'Dieses Gespräch ist beendet.');
  const audio = data.audio ? await audioInput(data.audio) : null;
  const learner = audio ? null : safeText(data.text, maxLearner);
  if (!audio && (!learner || !/\p{L}/u.test(learner))) fail(400, 'Schreib eine kurze Antwort oder nimm sie auf.');
  const messagesFor = text => buildTurnMessages({ scenario, level: state.level, lesson, turn: state.step, history: state.history, text });
  const bound = audio ? messagesFor('\u0000'.repeat(maxLearner)) : messagesFor(learner);
  // Canonical PCM bounds provider duration; reserve both calls before sending either.
  const neurons = modelUnits(bound) + (audio ? Math.ceil(((audio.length - 44) / 32000 / 60) * 46.63) + 1 : 0);
  return metered(env, state, 'turns', neurons, true, async () => {
    let transcript = learner;
    if (audio) {
      const result = await env.AI.run(speechModel, { audio: base64Audio(audio), language: 'de', task: 'transcribe', vad_filter: true });
      transcript = safeText(result?.text, maxLearner);
      if (!transcript || !/\p{L}/u.test(transcript)) fail(422, 'Die Aufnahme war nicht deutlich. Sprich bitte noch einmal.');
    }
    const result = await model(env, 'turns', messagesFor(transcript));
    const reply = safeText(result.reply, maxReply);
    if (typeof result.accepted !== 'boolean' || !reply) fail(502, 'Die KI-Antwort war ungültig. Versuche es bitte erneut.');
    const next = {
      ...state, version: state.version + 1, step: state.step + Number(result.accepted), reply,
      history: [...state.history, { learner: transcript, reply, accepted: result.accepted }],
    };
    return json({
      ...progress(next, lesson), accepted: result.accepted, transcript,
      session: await sealSession(env.LIVE_SESSION_KEY, env.LIVE_ORIGIN, next),
    });
  });
}

async function feedback(env, state, scenario, lesson) {
  if (!state.history.length) fail(409, 'Gib zuerst eine Antwort.');
  if (state.feedback) fail(409, 'Die Rückmeldung ist bereits erstellt.');
  const messages = buildFeedbackMessages({ scenario, level: state.level, lesson, history: state.history });
  return metered(env, state, 'feedback', modelUnits(messages), true, async () => {
    const result = await model(env, 'feedback', messages);
    const positive = safeText(result.positive, maxReply);
    if (!positive || !Array.isArray(result.corrections) || result.corrections.length > 2) {
      fail(502, 'Die Rückmeldung war ungültig. Versuche es bitte erneut.');
    }
    const corrections = [];
    for (const item of result.corrections) {
      const source = safeText(item?.source, maxLearner);
      const replacement = safeText(item?.replacement, maxReply);
      const explanation = safeText(item?.explanation, maxReply);
      if (source && replacement && explanation && state.history.some(reply => reply.learner.includes(source))) {
        corrections.push({ source, replacement, explanation });
      }
    }
    const resultData = {
      positive: state.step === lesson.turns.length ? positive : state.step > 0
        ? 'Du hast passende Informationen gegeben und kannst den nächsten Schritt weiter üben.'
        : 'Du hast eine Antwort versucht. Schau dir den nächsten Tipp an und versuche es noch einmal.',
      corrections,
    };
    const next = { ...state, version: state.version + 1, feedback: resultData };
    return json({ ...resultData, session: await sealSession(env.LIVE_SESSION_KEY, env.LIVE_ORIGIN, next) });
  });
}

async function translation(env, state, text) {
  if (!visibleText(state, text)) fail(400, 'Dieser Text gehört nicht zum Gespräch.');
  const messages = buildTranslationMessages(text);
  return metered(env, state, 'translation', modelUnits(messages), false, async () => {
    const result = await model(env, 'translation', messages);
    const value = safeText(result.translation, 1200);
    if (!value || !/\p{Script=Arabic}/u.test(value)) fail(502, 'Die persische Übersetzung ist gerade nicht verfügbar.');
    return json({ translation: value });
  });
}

async function speech(env, state, text) {
  const url = piperUrl(env);
  if (!url) fail(409, 'Verwende eine lokale deutsche Stimme deines Geräts.');
  if (text !== state.reply) fail(400, 'Dieser Text ist nicht die aktuelle Antwort.');
  return metered(env, state, 'speech', 0, false, async () => {
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12_000),
      headers: {
        Authorization: 'Bearer ' + env.LIVE_TTS_SECRET,
        'Content-Type': 'application/json',
        'CF-Access-Client-Id': env.LIVE_TTS_ACCESS_CLIENT_ID,
        'CF-Access-Client-Secret': env.LIVE_TTS_ACCESS_CLIENT_SECRET,
      },
      body: JSON.stringify({ text }),
    });
    const type = response.headers.get('content-type')?.split(';')[0];
    if (!response.ok || !response.body || !['audio/mpeg', 'audio/wav'].includes(type)) {
      fail(502, 'Die Stimme ist gerade nicht verfügbar.');
    }
    const bytes = await boundedBytes(response.body, 1_500_000, 502);
    return new Response(bytes, { headers: { ...safeHeaders, 'Content-Type': type } });
  });
}

export async function createLiveApi(request, env) {
  try {
    const url = new URL(request.url);
    const endpoint = url.pathname;
    const enabled = readiness(env, url);
    if (request.method === 'GET' && endpoint === '/api/live/status') {
      return json({ enabled, tts: enabled && piperUrl(env) ? 'piper' : 'local-device' });
    }
    if (!enabled) fail(503, 'Die Live-Übung ist nicht freigeschaltet.');
    if (request.method !== 'POST' || !['session', 'turn', 'feedback', 'translation', 'speech'].some(route => endpoint === '/api/live/' + route)) {
      fail(404, 'Diese Seite ist nicht verfügbar.');
    }
    if (request.headers.get('Origin') !== env.LIVE_ORIGIN || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
      fail(403, 'Diese Anfrage ist nicht erlaubt.');
    }
    const data = await input(request, endpoint.endsWith('/turn'));
    if (endpoint.endsWith('/session')) return await newSession(request, env, data);
    const state = await openSession(env.LIVE_SESSION_KEY, env.LIVE_ORIGIN, data.session);
    if (!state) fail(401, 'Die Sitzung ist abgelaufen. Starte die Übung erneut.');
    const scenario = lessons.get(state.scenario);
    const lesson = scenario.levels[state.level];
    if (endpoint.endsWith('/turn')) return await turn(env, state, scenario, lesson, data);
    if (endpoint.endsWith('/feedback')) return await feedback(env, state, scenario, lesson);
    const text = safeText(data.text, maxReply);
    if (!text) fail(400, 'Der Text ist ungültig.');
    if (endpoint.endsWith('/speech')) return await speech(env, state, text);
    return await translation(env, state, text);
  } catch (error) {
    if (error instanceof Failure) return json({ error: error.message }, error.status);
    return json({ error: 'Die Live-Übung ist vorübergehend nicht verfügbar.' }, 503);
  }
}
