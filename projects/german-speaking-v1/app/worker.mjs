import colleague from '../content/colleague.json' with { type: 'json' };
import teacher from '../content/teacher.json' with { type: 'json' };
import appointment from '../content/appointment.json' with { type: 'json' };
import { createLiveApi, safeHeaders } from './live-api.mjs';
import { isLevel, mockFeedback, mockReply } from './mock-service.mjs';

export { UsageLedger } from './usage-ledger.mjs';

const lessons = [colleague, teacher, appointment];
const staticPaths = new Set(['/', '/index.html', '/style.css', '/app.js']);
const json = (body, status = 200) => Response.json(body, { status, headers: safeHeaders });

async function readMockInput(request) {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) {
    return json({ error: 'JSON erwartet.' }, 415);
  }
  if (Number(request.headers.get('content-length')) > 12288) return json({ error: 'Die Anfrage ist zu groß.' }, 413);
  const reader = request.body?.getReader();
  if (!reader) return json({ error: 'Die Anfrage ist leer.' }, 400);
  const decoder = new TextDecoder();
  let length = 0;
  let input = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 12288) {
        await reader.cancel();
        return json({ error: 'Die Anfrage ist zu groß.' }, 413);
      }
      input += decoder.decode(value, { stream: true });
    }
    return JSON.parse(input + decoder.decode());
  } catch {
    return json({ error: 'Die Anfrage ist ungültig.' }, 400);
  } finally {
    reader.releaseLock();
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path.startsWith('/api/live/')) return createLiveApi(request, env);
    if (request.method === 'GET' && path === '/api/scenarios') return json(lessons);

    if (request.method === 'POST' && ['/api/mock/turn', '/api/mock/feedback'].includes(path)) {
      if (request.headers.get('Sec-Fetch-Site') === 'cross-site' || request.headers.get('Origin') !== url.origin) {
        return json({ error: 'Diese Anfrage ist nicht erlaubt.' }, 403);
      }
      const data = await readMockInput(request);
      if (data instanceof Response) return data;
      const scenario = lessons.find(item => item.id === data?.scenario);
      if (!scenario || !isLevel(data.level)) return json({ error: 'Wähle eine passende Situation und ein Niveau.' }, 400);
      try {
        const lesson = scenario.levels[data.level];
        return json(path.endsWith('/turn') ? mockReply(lesson, data) : mockFeedback(lesson, data.turns));
      } catch (error) {
        return json({ error: error.status ? error.message : 'Die Übung ist gerade nicht verfügbar.' }, error.status ?? 500);
      }
    }

    const audio = /^\/(?:audio|voice)\/[a-z0-9][a-z0-9-]*\.mp3$/.test(path);
    if (!['GET', 'HEAD'].includes(request.method) || (!audio && !staticPaths.has(path) && path !== '/api/voices')) {
      return json({ error: 'Seite nicht gefunden.' }, 404);
    }
    let assetRequest = request;
    if (path === '/api/voices') {
      url.pathname = '/voice/voices.json';
      assetRequest = new Request(url, { method: request.method });
    }
    const asset = await env.ASSETS.fetch(assetRequest);
    const result = new Response(asset.body, asset);
    for (const [name, value] of Object.entries(safeHeaders)) result.headers.set(name, value);
    return result;
  },
};
