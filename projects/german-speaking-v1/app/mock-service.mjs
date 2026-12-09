const levels = new Set(['A2', 'B1']);

export function isLevel(level) {
  return levels.has(level);
}

function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 });
}

export function mockReply(level, { turn, kind, text }) {
  if (!Number.isInteger(turn) || turn < 0 || turn >= level.turns.length) {
    throw badRequest('Dieser Gesprächsschritt ist ungültig.');
  }
  const fixture = level.turns[turn];
  if (kind === 'unclear') return { status: 'unclear' };
  if (kind === 'recorded') {
    // The local demo never receives audio. The fixture is editable before it
    // becomes part of the exercise, so it cannot be mistaken for recognition.
    return { status: 'confirm', text: fixture.sample.text, translation: fixture.sample.translation };
  }
  if (kind === 'sample') return { status: 'accepted', text: fixture.sample.text, translation: fixture.sample.translation };
  if (kind !== 'confirmed' || typeof text !== 'string' || text.length > 500) {
    throw badRequest('Diese Antwort ist ungültig.');
  }
  const trimmed = text.trim();
  if (!trimmed) return { status: 'unclear' };
  return {
    status: 'accepted',
    text: trimmed,
    translation: trimmed === fixture.sample.text ? fixture.sample.translation : null,
  };
}

export function mockFeedback(level, turns) {
  if (!Array.isArray(turns) || !turns.length || turns.length > level.turns.length ||
      turns.some(text => typeof text !== 'string' || !text.trim() || text.length > 500)) {
    throw badRequest('Für die Rückmeldung brauchen wir gültige Antworten.');
  }
  const exactSources = new Set(turns.map(turn => turn.trim()));
  const corrections = level.feedback.corrections.filter(item => exactSources.has(item.source)).slice(0, 2);
  const followedScript = turns.length === level.turns.length &&
    turns.every((text, index) => text === level.turns[index].sample.text);
  const positive = followedScript
    ? level.feedback.praise
    : { text: 'Gut, du hast geantwortet und das Sprechen geübt.', translation: 'خوب بود، پاسخ دادی و صحبت کردن را تمرین کردی.' };
  return { positive, corrections, complete: turns.length === level.turns.length };
}
