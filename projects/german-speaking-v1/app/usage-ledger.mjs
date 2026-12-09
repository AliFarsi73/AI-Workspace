const dayMs = 86_400_000;
const welcomeWindow = 600_000;

export const limits = Object.freeze({
  sessionTtl: 30 * 60_000,
  sessionsTotal: 100,
  sessionsDaily: 35,
  neuronsDaily: 8000,
  attemptsDaily: 500,
  attemptsPerPrefix: 8,
  turns: 8,
  feedback: 3,
  translation: 16,
  speech: 12,
});

export class UsageLedger {
  constructor(state) {
    this.storage = state.storage;
  }

  async fetch(request) {
    if (request.method !== 'POST') return new Response(null, { status: 405 });
    const data = await request.json();
    const now = Date.now();
    const day = Math.floor(now / dayMs);
    const ok = await this.storage.transaction(async tx => {
      if (data.action === 'attempt') {
        const daily = await tx.get('attempts') ?? {};
        const count = daily.day === day ? daily.count : 0;
        const key = 'attempt:' + data.source;
        const window = Math.floor(now / welcomeWindow);
        const entry = await tx.get(key) ?? {};
        const sourceCount = entry.window === window ? entry.count : 0;
        if (count >= limits.attemptsDaily || sourceCount >= limits.attemptsPerPrefix) return false;
        await tx.put('attempts', { day, count: count + 1 });
        await tx.put(key, { window, count: sourceCount + 1 });
        return true;
      }

      const key = 'session:' + data.id;
      const session = await tx.get(key);
      if (data.action === 'start') {
        const counter = await tx.get('starts') ?? { total: 0 };
        const dayCount = counter.day === day ? counter.dayCount : 0;
        if (session || counter.total >= limits.sessionsTotal || dayCount >= limits.sessionsDaily) return false;
        await tx.put('starts', { day, dayCount: dayCount + 1, total: counter.total + 1 });
        await tx.put(key, { expires: now + limits.sessionTtl, version: 0, counts: {} });
        return true;
      }
      if (!session || session.expires <= now || session.version !== data.version) return false;

      if (data.action === 'settle') {
        if (session.lease?.id !== data.lease) return false;
        if (data.advance) session.version++;
        delete session.lease;
        await tx.put(key, session);
        return true;
      }

      if (data.action !== 'reserve' || !['turns', 'feedback', 'translation', 'speech'].includes(data.operation) ||
          !Number.isSafeInteger(data.units) || data.units < 0 || !data.lease) return false;
      if (session.lease?.expires > now || (session.counts[data.operation] ?? 0) >= limits[data.operation]) return false;
      const usage = await tx.get('usage') ?? {};
      const units = usage.day === day ? usage.units : 0;
      if (units + data.units > limits.neuronsDaily) return false;
      await tx.put('usage', { day, units: units + data.units });
      session.counts[data.operation] = (session.counts[data.operation] ?? 0) + 1;
      session.lease = { id: data.lease, expires: now + 90_000 };
      await tx.put(key, session);
      return true;
    });
    if (ok && data.action === 'attempt' && !await this.storage.getAlarm()) {
      await this.storage.setAlarm(now + dayMs);
    }
    return new Response(null, { status: ok ? 204 : 429 });
  }

  async alarm() {
    const cutoff = Math.floor(Date.now() / welcomeWindow) - 1;
    const rows = await this.storage.list({ prefix: 'attempt:' });
    const expired = [...rows].filter(([, value]) => value.window < cutoff).map(([key]) => key);
    while (expired.length) await this.storage.delete(expired.splice(0, 100));
    if (rows.size) await this.storage.setAlarm(Date.now() + dayMs);
  }
}
