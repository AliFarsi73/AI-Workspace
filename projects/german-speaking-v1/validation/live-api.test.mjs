import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createLiveApi } from '../app/live-api.mjs';
import worker from '../app/worker.mjs';
import { limits, UsageLedger } from '../app/usage-ledger.mjs';

const origin = 'https://preview.test';
const invite = 'local-test-invite-Jt02';
const firstReply = 'Kannst du mir erklären, was ich machen soll?';
const translationSample = 'می‌توانی توضیح بدهی چه کاری باید انجام بدهم؟';
const distinctPartnerCue = 'Prüfe zuerst die Bestellung.';

let fakeTransport;
beforeEach(t => {
  let unexpected = 0;
  t.mock.method(globalThis, 'fetch', (input, options) => {
    if (fakeTransport) return fakeTransport(input, options);
    unexpected++;
    throw new Error('The independent fake-provider suite disallows network fetch.');
  });
  t.after(() => {
    fakeTransport = undefined;
    assert.equal(unexpected, 0, 'No route attempted real network fetch');
  });
});

function storage() {
  let records = new Map();
  let transactions = Promise.resolve();
  let alarm = null;
  const access = map => ({
    async get(key) { return structuredClone(map.get(key)); },
    async put(key, value) { map.set(key, structuredClone(value)); },
    async delete(key) { return map.delete(key); },
  });
  return {
    async get(key) { return access(records).get(key); },
    async put(key, value) { return access(records).put(key, value); },
    async delete(key) {
      if (Array.isArray(key)) return key.filter(item => records.delete(item)).length;
      return access(records).delete(key);
    },
    async getAlarm() { return alarm; },
    async setAlarm(time) { alarm = time; },
    async list({ prefix }) { return new Map([...records].filter(([key]) => key.startsWith(prefix))); },
    transaction(callback) {
      const current = transactions.then(async () => {
        const draft = structuredClone(records);
        const result = await callback(access(draft));
        records = draft;
        return result;
      });
      transactions = current.catch(() => {});
      return current;
    },
  };
}

function fixture({ handling = {}, envChanges = {} } = {}) {
  const calls = [];
  const usageCalls = [];
  const instances = new Map();
  const mode = input => input.messages?.[0]?.content?.startsWith('You are a supportive German tutor')
    ? 'feedback'
    : input.messages?.[0]?.content?.startsWith('Translate') ? 'translation' : 'turn';
  const env = {
    LIVE_ENABLED: '1',
    LIVE_ORIGIN: origin,
    LIVE_INVITE_CODE: invite,
    LIVE_SESSION_KEY: Buffer.alloc(32, 7).toString('base64url'),
    AI: {
      async run(model, payload) {
        const kind = /whisper/i.test(model) ? 'transcription' : mode(payload);
        calls.push({ kind, model, payload });
        if (handling[kind]) return handling[kind](payload);
        if (kind === 'transcription') return { text: firstReply };
        const results = {
          turn: { accepted: true, reply: distinctPartnerCue },
          feedback: { positive: 'Gut nachgefragt.', corrections: [] },
          translation: { translation: translationSample },
        };
        return { response: JSON.stringify(results[kind]) };
      },
    },
    USAGE: {
      idFromName: name => name,
      get(id) {
        if (!instances.has(id)) instances.set(id, new UsageLedger({ storage: storage() }, env));
        return {
          async fetch(input, init) {
            const request = new Request(input, init);
            usageCalls.push({ id, ...await request.clone().json() });
            return instances.get(id).fetch(request);
          },
        };
      },
    },
    ...envChanges,
  };
  return { env, calls, usageCalls };
}

function liveResponse(env, path, body, options = {}) {
  const { headers = {}, method = body === undefined ? 'GET' : 'POST' } = options;
  const requestHeaders = {
    origin,
    'cf-connecting-ip': '203.0.113.8',
    ...headers,
  };
  const formatted = body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body);
  if (typeof formatted === 'string') requestHeaders['content-type'] ??= 'application/json';
  return createLiveApi(new Request(`${origin}/api/live/${path}`, {
    method,
    headers: requestHeaders,
    body: formatted,
  }), env);
}

async function api(env, path, body, options) {
  const response = await liveResponse(env, path, body, options);
  return { status: response.status, headers: response.headers, result: await response.json() };
}

function start(env, fields = {}, options) {
  return api(env, 'session', { scenario: 'colleague', level: 'A2', code: invite, consent: true, ...fields }, options);
}

function denied(response) {
  assert.ok(response.status >= 400, JSON.stringify(response.result));
}

function pcmWav(samples = 8_000, header = {}) {
  const bytes = Buffer.alloc(44 + samples * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(header.channels ?? 1, 22);
  bytes.writeUInt32LE(header.rate ?? 16_000, 24);
  bytes.writeUInt32LE(header.byteRate ?? 32_000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(header.dataBytes ?? samples * 2, 40);
  for (let index = 0; index < samples; index += 1) {
    bytes.writeInt16LE(Math.round(600 * Math.sin(index / 20)), 44 + index * 2);
  }
  return new Blob([bytes], { type: 'audio/wav' });
}

function recording(session, audio) {
  const form = new FormData();
  form.set('session', session);
  form.set('audio', audio, 'local-synthetic.wav');
  return form;
}

test('L01: unavailable configuration, wrong origin and missing consent block dispatch', async () => {
  for (const envChanges of [
    { LIVE_ENABLED: '0' },
    { LIVE_SESSION_KEY: 'invalid' },
    { LIVE_INVITE_CODE: 'short' },
    { AI: undefined },
    { USAGE: undefined },
  ]) {
    const { env, calls } = fixture({ envChanges });
    const status = await api(env, 'status');
    assert.equal(status.result.enabled, false);
    assert.deepEqual(Object.keys(status.result).sort(), ['enabled', 'tts']);
    denied(await start(env));
    assert.deepEqual(calls, []);
  }

  const { env, calls } = fixture();
  const status = await api(env, 'status');
  assert.equal(status.result.enabled, true);
  assert.equal(status.result.tts, 'local-device');
  denied(await start(env, { consent: false }));
  denied(await start(env, { code: 'local-wrong-invite' }));
  denied(await start(env, {}, { headers: { origin: 'https://other.invalid' } }));
  denied(await start(env, {}, { headers: { origin: 'null' } }));
  denied(await start(env, {}, { headers: { 'content-type': 'text/plain' } }));
  denied(await api(env, 'turn', { session: 'bad-token', text: firstReply }));
  assert.deepEqual(calls, []);
});

test('L03–L05 and L08: isolated encrypted sessions reject tampering, parallel turns and replay', async () => {
  const { env, calls } = fixture({
    handling: {
      async turn() {
        await delay(50);
        return { response: JSON.stringify({ accepted: true, reply: distinctPartnerCue }) };
      },
    },
  });
  const a = await start(env);
  const b = await start(env, { scenario: 'teacher', level: 'B1' });
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.notEqual(a.result.session, b.result.session);
  assert.doesNotMatch(JSON.stringify(a.result), new RegExp(invite));
  assert.equal(a.headers.get('cache-control'), 'no-store');
  const bytes = a.result.session.split('');
  const position = Math.floor(bytes.length / 2);
  bytes[position] = bytes[position] === 'x' ? 'Y' : 'x';
  denied(await api(env, 'turn', { session: bytes.join(''), text: firstReply }));
  assert.deepEqual(calls, []);

  const original = { session: a.result.session, text: firstReply };
  const rounds = await Promise.all([api(env, 'turn', original), api(env, 'turn', original)]);
  const successful = rounds.find(result => result.status === 200);
  assert.ok(successful, JSON.stringify(rounds));
  assert.equal(rounds.filter(result => result.status === 200).length, 1);
  assert.equal(successful.result.accepted, true);
  assert.equal(successful.result.step, a.result.step + 1);
  const tokenParts = successful.result.session.split('.')
    .map(part => Buffer.from(part, 'base64url').toString('utf8'));
  assert.ok(tokenParts.every(part => !part.includes(firstReply) && !part.includes(distinctPartnerCue)));
  denied(await api(env, 'turn', original));
  denied(await api(env, 'turn', { ...original, text: 'Was soll ich mit der Liste tun?' }));
  assert.equal(calls.length, 1);

  const otherText = 'Wie geht es meinem Kind im Unterricht?';
  const independent = await api(env, 'turn', { session: b.result.session, text: otherText });
  assert.equal(independent.status, 200);
  assert.equal(calls.length, 2);
  assert.doesNotMatch(JSON.stringify(calls[1].payload), /Kannst du mir erklären/);
  const user = JSON.parse(calls[1].payload.messages.find(item => item.role === 'user').content);
  assert.equal(user.learnerAnswer, otherText);
  assert.deepEqual(user.history, []);
});

test('L03: keeping an expired token cannot create a provider invocation', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-01-01T10:00:00Z') });
  const { env, calls } = fixture();
  const session = await start(env);
  assert.equal(session.status, 200);
  t.mock.timers.tick(2 * 24 * 60 * 60 * 1_000);
  denied(await api(env, 'turn', { session: session.result.session, text: firstReply }));
  assert.deepEqual(calls, []);
});

test('L04 and L08: malformed WAV is rejected before inference; a bounded recording is decoded', async () => {
  const { env, calls } = fixture();
  const startResult = await start(env);
  assert.equal(startResult.status, 200);
  const { session } = startResult.result;
  for (const invalid of [
    pcmWav(8_000, { rate: 44_100 }),
    pcmWav(8_000, { channels: 2 }),
    pcmWav(8_000, { byteRate: 16_000 }),
    pcmWav(8_000, { dataBytes: 2 }),
    pcmWav(15 * 16_000 + 1),
  ]) denied(await api(env, 'turn', recording(session, invalid)));
  assert.deepEqual(calls, []);
  const valid = await api(env, 'turn', recording(session, pcmWav()));
  assert.equal(valid.status, 200, JSON.stringify(valid.result));
  assert.equal(valid.result.transcript, firstReply);
  assert.deepEqual(calls.map(call => call.kind), ['transcription', 'turn']);
});

test('L07 and L08: translation is on demand and accepts only displayed session text', async () => {
  const { env, calls } = fixture();
  const opened = await start(env);
  assert.equal(opened.status, 200);
  const { session, reply } = opened.result;
  assert.deepEqual(calls, [], 'Session creation does not send displayed text for translation');
  denied(await api(env, 'translation', { session, text: 'Nicht aus dem sichtbaren Gespräch.' }));
  assert.deepEqual(calls, []);
  const translated = await api(env, 'translation', { session, text: reply });
  assert.equal(translated.status, 200, JSON.stringify(translated.result));
  assert.equal(translated.result.translation, translationSample);
  assert.deepEqual(calls.map(call => call.kind), ['translation']);
  denied(await api(env, 'speech', { session, text: reply }));
  assert.deepEqual(calls.map(call => call.kind), ['translation'], 'Disabled speech did not call a provider');
});

test('L04: a rejected attempt stays on its step and advances replay protection only', async () => {
  let reviewed = 0;
  const { env, calls } = fixture({
    handling: {
      turn() {
        reviewed++;
        return { response: JSON.stringify(reviewed === 1
          ? { accepted: false, reply: 'Frag, was du bei der Bestellung prüfen sollst.' }
          : { accepted: true, reply: distinctPartnerCue }) };
      },
    },
  });
  const opened = await start(env);
  assert.equal(opened.status, 200);
  const old = { session: opened.result.session, text: 'Der Himmel ist blau.' };
  const rejected = await api(env, 'turn', old);
  assert.equal(rejected.status, 200);
  assert.equal(rejected.result.accepted, false);
  assert.equal(rejected.result.step, opened.result.step);
  assert.equal(rejected.result.complete, false);
  assert.notEqual(rejected.result.session, old.session);
  denied(await api(env, 'turn', old));
  assert.equal(calls.length, 1);
  const corrected = await api(env, 'turn', { session: rejected.result.session, text: firstReply });
  assert.equal(corrected.status, 200);
  assert.equal(corrected.result.step, opened.result.step + 1);
  assert.equal(calls.length, 2);
});

test('L04: malformed provider data and provider errors do not leak or become success', async () => {
  const marker = 'FAKE_PROVIDER_INTERNAL_DIAGNOSTIC';
  for (const turn of [
    () => ({ response: JSON.stringify({ accepted: 'true', reply: marker }) }),
    () => ({ response: JSON.stringify({ accepted: true, reply: '' }) }),
    () => ({ response: `invalid ${marker}` }),
    () => { throw new Error(marker); },
  ]) {
    const { env, calls } = fixture({ handling: { turn } });
    const opened = await start(env);
    assert.equal(opened.status, 200);
    const invalid = await api(env, 'turn', { session: opened.result.session, text: firstReply });
    denied(invalid);
    assert.doesNotMatch(JSON.stringify(invalid.result), new RegExp(marker));
    assert.equal(invalid.result.accepted, undefined);
    assert.equal(invalid.result.complete, undefined);
    assert.equal(calls.length, 1, 'No automatic provider retry after invalid output');
  }
});

test('L07: feedback refuses or drops an invented correction', async () => {
  const own = 'Ich vergleiche die Bestellung mit die Liste.';
  const madeUp = 'Dieser Satz wurde nicht gesagt.';
  const { env, calls } = fixture({
    handling: {
      feedback: () => ({ response: JSON.stringify({
        positive: 'Gut nach der Aufgabe gefragt.',
        corrections: [
          { source: madeUp, replacement: 'Anders formuliert.', explanation: 'Eine Erklärung.' },
          { source: own, replacement: 'Ich vergleiche die Bestellung mit der Liste.', explanation: 'Nach mit steht der Dativ.' },
        ],
      }) }),
    },
  });
  const opened = await start(env);
  assert.equal(opened.status, 200);
  let current = opened.result;
  for (const text of [firstReply, 'Wann soll ich dir schreiben?', own]) {
    const submitted = await api(env, 'turn', { session: current.session, text });
    assert.equal(submitted.status, 200);
    current = submitted.result;
  }
  assert.equal(current.complete, true);
  const feedback = await api(env, 'feedback', { session: current.session });
  assert.doesNotMatch(JSON.stringify(feedback.result), new RegExp(madeUp));
  if (feedback.status === 200) {
    assert.ok(feedback.result.corrections.length <= 2);
    assert.ok(feedback.result.corrections.every(item => item.source === own));
  } else denied(feedback);
  assert.equal(calls.filter(call => call.kind === 'feedback').length, 1);
  if (feedback.status === 200) {
    denied(await api(env, 'translation', { session: current.session, text: feedback.result.positive }));
    const authorized = await api(env, 'translation', {
      session: feedback.result.session, text: feedback.result.positive,
    });
    assert.equal(authorized.status, 200);
    assert.equal(authorized.result.translation, translationSample);
  }
});

test('L06: reservation is atomic across sessions, canceled work remains charged, and daily units roll over', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-01-01T23:59:50Z') });
  const ledger = new UsageLedger({ storage: storage() });
  async function send(body) {
    return (await ledger.fetch(new Request('https://quota.invalid/', {
      method: 'POST', body: JSON.stringify(body),
    }))).status;
  }
  assert.equal(await send({ action: 'start', id: 'a' }), 204);
  assert.equal(await send({ action: 'start', id: 'b' }), 204);
  const reserves = ['a', 'b'].map(id => ({
    action: 'reserve', id, version: 0, operation: 'turns', units: 5_000, lease: `${id}-lease`,
  }));
  const outcome = await Promise.all(reserves.map(send));
  assert.deepEqual(outcome.toSorted(), [204, 429]);
  const winner = reserves[outcome.indexOf(204)];
  const other = reserves[outcome.indexOf(429)];
  assert.equal(await send({ ...winner, action: 'settle', advance: false }), 204);
  assert.equal(await send({ ...other, units: limits.neuronsDaily - 4_999 }), 429, 'An uncertain provider failure is not refunded');
  assert.equal(await send({ ...other, units: limits.neuronsDaily - 5_000 }), 204, 'The available remainder is usable');
  assert.equal(await send({ ...other, action: 'settle', advance: true }), 204);
  assert.equal(await send({ ...other, units: 0 }), 429, 'The former version cannot reserve again');

  t.mock.timers.tick(20_000);
  assert.equal(await send({ ...winner, lease: 'after-rollover', units: limits.neuronsDaily }), 204);
  assert.equal(await send({ ...winner, lease: 'after-rollover', action: 'settle', advance: true }), 204);
  t.mock.timers.tick(limits.sessionTtl);
  assert.equal(await send({ ...winner, lease: 'expired', version: 1, units: 0 }), 429);
});

test('L06: invitation attempts are bounded by source prefix and quota transport fails closed', async () => {
  const { env, calls, usageCalls } = fixture();
  for (let index = 0; index < limits.attemptsPerPrefix; index += 1) {
    const wrong = await start(env, { code: 'not-the-invitation' }, { headers: { 'cf-connecting-ip': `203.0.113.${index + 1}` } });
    assert.equal(wrong.status, 403);
  }
  const limited = await start(env, {}, { headers: { 'cf-connecting-ip': '203.0.113.200' } });
  assert.equal(limited.status, 429);
  const hashes = usageCalls.filter(call => call.action === 'attempt').map(call => call.source);
  assert.equal(new Set(hashes).size, 1, 'Same /24 shares a pseudonymous counter');
  assert.doesNotMatch(JSON.stringify(usageCalls), /203\.0\.113/, 'The raw source address is absent from ledger calls');
  assert.deepEqual(calls, []);

  const outage = fixture({
    envChanges: { USAGE: { idFromName: name => name, get: () => ({ fetch() { throw new Error('test-transport-error'); } }) } },
  });
  const unavailable = await start(outage.env);
  denied(unavailable);
  assert.doesNotMatch(JSON.stringify(unavailable.result), /test-transport-error/);
  assert.deepEqual(outage.calls, []);
});

test('L01 and L09: the Worker disabled gate is separate from same-origin offline practice', async () => {
  const { env, calls } = fixture({ envChanges: { LIVE_ENABLED: '0' } });
  const result = await worker.fetch(new Request(`${origin}/api/live/status`), env);
  assert.deepEqual(await result.json(), { enabled: false, tts: 'local-device' });
  assert.equal(result.headers.get('Cache-Control'), 'no-store');

  const guided = await worker.fetch(new Request(`${origin}/api/mock/turn`, {
    method: 'POST', headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ scenario: 'colleague', level: 'A2', turn: 0, kind: 'sample' }),
  }), env);
  assert.equal(guided.status, 200);
  assert.equal((await guided.json()).status, 'accepted');
  assert.deepEqual(calls, []);
});

test('L06: daily and pilot start limits persist across different sessions', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-01-01T10:00:00Z') });
  const ledger = new UsageLedger({ storage: storage() });
  async function create(index) {
    return (await ledger.fetch(new Request('https://quota.invalid/', {
      method: 'POST', body: JSON.stringify({ action: 'start', id: `session-${index}` }),
    }))).status;
  }
  for (let index = 0; index < limits.sessionsTotal; index += 1) {
    assert.equal(await create(index), 204);
    if ((index + 1) % limits.sessionsDaily === 0) {
      assert.equal(await create(index + 1), 429, 'The same UTC date is full');
      t.mock.timers.tick(86_400_000);
    }
  }
  t.mock.timers.tick(86_400_000);
  assert.equal(await create(limits.sessionsTotal), 429, 'Daily reset does not reset the pilot-wide cap');
});

test('L08 and L09: optional Piper dispatch uses private authentication and bounded audio only through a fake transport', async () => {
  const endpoint = 'https://voice.invalid/synthesize';
  const credentials = {
    LIVE_TTS_URL: endpoint,
    LIVE_TTS_SECRET: 'synthetic-tts-only-credential-T8R11',
    LIVE_TTS_ACCESS_CLIENT_ID: 'synthetic-access-id',
    LIVE_TTS_ACCESS_CLIENT_SECRET: 'synthetic-access-secret',
  };
  const partial = fixture({ envChanges: { ...credentials, LIVE_TTS_ACCESS_CLIENT_SECRET: undefined } });
  assert.equal((await api(partial.env, 'status')).result.enabled, false);
  denied(await start(partial.env));
  assert.deepEqual(partial.calls, []);

  const { env, calls } = fixture({ envChanges: credentials });
  const status = await api(env, 'status');
  assert.deepEqual(status.result, { enabled: true, tts: 'piper' });
  assert.doesNotMatch(JSON.stringify(status.result), /synthetic/);
  const started = await start(env);
  assert.equal(started.status, 200);
  const { session, reply } = started.result;
  denied(await api(env, 'speech', { session, text: 'Not part of this turn' }));

  const waveform = pcmWav(1_600);
  const dispatched = [];
  let tooLong = false;
  fakeTransport = async (input, options) => {
    dispatched.push({ input: String(input), options });
    const data = tooLong ? new Uint8Array(1_500_001) : waveform;
    return new Response(data, { headers: { 'content-type': 'audio/wav' } });
  };
  const useful = await liveResponse(env, 'speech', { session, text: reply });
  assert.equal(useful.status, 200);
  assert.equal(useful.headers.get('content-type'), 'audio/wav');
  assert.equal((await useful.arrayBuffer()).byteLength, waveform.size);
  assert.equal(dispatched.length, 1);
  const [{ input, options }] = dispatched;
  const headers = new Headers(options.headers);
  assert.equal(input, endpoint);
  assert.equal(options.redirect, 'error');
  assert.equal(headers.get('Authorization'), `Bearer ${credentials.LIVE_TTS_SECRET}`);
  assert.equal(headers.get('CF-Access-Client-Id'), credentials.LIVE_TTS_ACCESS_CLIENT_ID);
  assert.equal(headers.get('CF-Access-Client-Secret'), credentials.LIVE_TTS_ACCESS_CLIENT_SECRET);
  assert.deepEqual(JSON.parse(options.body), { text: reply }, 'Only the current German partner reply leaves for speech');
  assert.deepEqual(calls, []);

  tooLong = true;
  const rejected = await api(env, 'speech', { session, text: reply });
  assert.equal(rejected.status, 502);
  assert.doesNotMatch(JSON.stringify(rejected.result), /synthetic/);
  assert.equal(dispatched.length, 2);
});
