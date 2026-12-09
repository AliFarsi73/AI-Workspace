import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { mockReply, mockFeedback, isLevel } from './mock-service.mjs';

const project = new URL('../', import.meta.url);
const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/index.html', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
]);

const scenarioIds = ['colleague', 'teacher', 'appointment'];

async function scenario(id) {
  if (!scenarioIds.includes(id)) return null;
  return JSON.parse(await readFile(new URL(`content/${id}.json`, project), 'utf8'));
}

function send(response, status, value, type = 'application/json', headers = {}) {
  response.writeHead(status, {
    'Content-Type': type.startsWith('audio/') ? type : `${type}; charset=utf-8`,
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'self'; connect-src 'self'; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  response.end(type === 'application/json' ? JSON.stringify(value) : value);
}

function serveAudio(request, response, audio) {
  const size = audio.length;
  const headers = { 'Accept-Ranges': 'bytes', 'Content-Length': size };
  if (request.method === 'HEAD') return send(response, 200, null, 'audio/mpeg', headers);
  if (!request.headers.range) return send(response, 200, audio, 'audio/mpeg', headers);
  const match = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range);
  if (!match || (!match[1] && !match[2])) {
    return send(response, 416, null, 'audio/mpeg', { 'Content-Range': `bytes */${size}` });
  }
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start >= size || start > end) {
    return send(response, 416, null, 'audio/mpeg', { 'Content-Range': `bytes */${size}` });
  }
  const part = audio.subarray(start, end + 1);
  return send(response, 206, part, 'audio/mpeg', {
    ...headers,
    'Content-Length': part.length,
    'Content-Range': `bytes ${start}-${end}/${size}`,
  });
}

async function body(request) {
  const sizeLimit = 12_288;
  if (!/^application\/json(?:;|$)/i.test(request.headers['content-type'] ?? '')) {
    request.resume();
    throw Object.assign(new Error('JSON erwartet.'), { status: 415 });
  }
  if (Number(request.headers['content-length'] ?? 0) > sizeLimit) {
    request.resume();
    throw Object.assign(new Error('Die Anfrage ist zu groß.'), { status: 413 });
  }
  // Drain a bounded request and discard bodies that exceed the maximum.
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size <= sizeLimit) chunks.push(chunk);
  }
  if (size > sizeLimit) throw Object.assign(new Error('Die Anfrage ist zu groß.'), { status: 413 });
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('Die Anfrage ist ungültig.'), { status: 400 });
  }
}

export function createAppServer() {
  const server = http.createServer({ requestTimeout: 10_000 }, async (request, response) => {
    try {
      const path = new URL(request.url, 'http://local.invalid').pathname;
      if (path.startsWith('/api/live/')) {
        request.resume();
        if (request.method === 'GET' && path === '/api/live/status') {
          return send(response, 200, { enabled: false, tts: 'local-device' });
        }
        return send(response, 503, { error: 'Die Live-Übung ist nicht freigeschaltet.' });
      }
      if (request.method === 'GET' && assets.has(path)) {
        const [file, type] = assets.get(path);
        return send(response, 200, await readFile(new URL(file, import.meta.url)), type);
      }
      if (request.method === 'GET' && path === '/api/voices') {
        const voices = await readFile(new URL('voice/voices.json', import.meta.url), 'utf8').catch(error => {
          if (error.code === 'ENOENT') return null;
          throw error;
        });
        if (voices) return send(response, 200, JSON.parse(voices));
        return send(response, 200, { selected: null, samples: [] });
      }
      const audioFile = /^\/audio\/([a-z]+)-(a2|b1)-[1-3]-(main|help)\.mp3$/.exec(path);
      const sampleFile = /^\/voice\/[a-z0-9][a-z0-9-]{0,40}\.mp3$/.test(path);
      if (['GET', 'HEAD'].includes(request.method) && (sampleFile || audioFile && scenarioIds.includes(audioFile[1]))) {
        const audio = await readFile(new URL(path.slice(1), import.meta.url)).catch(error => {
          if (error.code === 'ENOENT') return null;
          throw error;
        });
        if (audio) return serveAudio(request, response, audio);
      }
      if (request.method === 'GET' && path === '/api/scenarios') {
        return send(response, 200, await Promise.all(scenarioIds.map(scenario)));
      }
      if (request.method === 'POST' && ['/api/mock/turn', '/api/mock/feedback'].includes(path)) {
        if (request.headers['sec-fetch-site'] === 'cross-site') {
          return send(response, 403, { error: 'Diese Anfrage ist nicht erlaubt.' });
        }
        const data = await body(request);
        const item = await scenario(data?.scenario);
        if (!item || !isLevel(data.level)) {
          return send(response, 400, { error: 'Wähle eine passende Situation und ein Niveau.' });
        }
        const level = item.levels[data.level];
        const output = path.endsWith('/turn') ? mockReply(level, data) : mockFeedback(level, data.turns);
        return send(response, 200, output);
      }
      send(response, 404, { error: 'Seite nicht gefunden.' });
    } catch (error) {
      send(response, error.status ?? 500, {
        error: error.status ? error.message : 'Etwas ist schiefgegangen. Versuche es bitte noch einmal.',
      });
    }
  });
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST ?? '127.0.0.1';
  createAppServer().listen(port, host, () => {
    console.log(`Sprechraum test preview listening on http://${host}:${port}`);
  });
}
