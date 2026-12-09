const levels = new Set(['A2', 'B1']);

export function isLevel(level) {
  return levels.has(level);
}

function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function normalizedText(text) {
  return text.normalize('NFKC').toLocaleLowerCase('de-DE')
    .replace(/[\p{P}]+/gu, ' ').replace(/\s+/gu, ' ').trim();
}

function acceptedText(item) {
  return typeof item === 'string' ? { text: item, translation: null } : item;
}

function rightChoice(turn) {
  return turn.choices?.find(choice => choice.correct === true) ?? turn.sample;
}

function transition(turn) {
  return turn.acknowledgment ?? turn.acknowledgement ?? null;
}

function rejection(turn, feedback) {
  return {
    status: 'rejected',
    feedback: feedback ?? turn.recovery ?? {
      text: 'Diese Formulierung ist in der Demo nicht hinterlegt. Versuche es mit der passenden Antwort unten.',
      translation: 'این عبارت در نسخهٔ نمایشی تعریف نشده است. پاسخ مناسب زیر را امتحان کن.',
    },
    solution: rightChoice(turn),
    hint: turn.expectation ?? null,
  };
}

export function mockReply(level, { turn, kind, text, choice }) {
  if (!Number.isInteger(turn) || turn < 0 || turn >= level.turns.length) {
    throw badRequest('Dieser Gesprächsschritt ist ungültig.');
  }
  const fixture = level.turns[turn];
  if (kind === 'sample') {
    const model = rightChoice(fixture);
    return { status: 'accepted', kind, text: model.text, translation: model.translation, reaction: transition(fixture) };
  }
  if (kind === 'choice') {
    if (!Number.isInteger(choice) || !fixture.choices?.[choice]) throw badRequest('Diese Antwort ist ungültig.');
    const picked = fixture.choices[choice];
    if (!picked.correct) return rejection(fixture, picked.feedback);
    return {
      status: 'accepted', kind, choice, text: picked.text, translation: picked.translation,
      feedback: picked.feedback, reaction: transition(fixture),
    };
  }
  if (kind !== 'written' || typeof text !== 'string' || text.length > 500) {
    throw badRequest('Diese Antwort ist ungültig.');
  }
  const trimmed = text.trim();
  if (!trimmed) return { status: 'empty' };
  const expected = normalizedText(trimmed);
  const variants = [rightChoice(fixture), ...(fixture.accepted ?? []).map(acceptedText)];
  const match = expected && variants.find(item => normalizedText(item.text) === expected);
  if (!match) return rejection(fixture);
  return { status: 'accepted', kind, text: trimmed, translation: match.translation, reaction: transition(fixture) };
}

export function mockFeedback(level, turns) {
  if (!Array.isArray(turns) || !turns.length || turns.length > level.turns.length) {
    throw badRequest('Für die Rückmeldung brauchen wir gültige Antworten.');
  }
  const replies = turns.map((reply, turn) => {
    if (!reply || !['choice', 'written', 'sample'].includes(reply.kind)) {
      throw badRequest('Für die Rückmeldung brauchen wir gültige Antworten.');
    }
    const accepted = mockReply(level, { ...reply, turn });
    if (accepted.status !== 'accepted') throw badRequest('Diese Antwort passt noch nicht zur Übung.');
    return accepted;
  });
  const written = replies.filter(reply => reply.kind === 'written');
  const complete = replies.length === level.turns.length;
  const credit = complete && written.length === replies.length;
  const corrections = [];
  for (const item of level.feedback.corrections) {
    const learner = written.find(reply => normalizedText(reply.text) === normalizedText(item.source));
    if (learner) corrections.push({ ...item, source: learner.text });
    if (corrections.length === 2) break;
  }
  const positive = credit ? level.feedback.praise : written.length > 0
    ? { text: 'Mindestens eine deiner eigenen Textantworten hat zur Situation gepasst.', translation: 'دست‌کم یکی از پاسخ‌های نوشتاری خودت با موقعیت هماهنگ بود.' }
    : { text: 'Du hast passende Formulierungen für diese Situation gesehen.', translation: 'عبارت‌های مناسب این موقعیت را دیدی.' };
  return { positive, corrections, complete, credit, writtenCount: written.length };
}
