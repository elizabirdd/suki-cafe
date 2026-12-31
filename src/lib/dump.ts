import * as chrono from 'chrono-node';

export type Parsed = { text: string; due_at: string | null };

const BULLET = /^\s*(?:[-*•·–—>]+|\d{1,2}[.)]|\[[ x]?\])\s+/i;
const FILLER = /^(?:(?:and|then|also|so|ok|okay|oh|plus)\b[\s,]*)*(?:(?:i|we)\s+)?(?:(?:also|still|really)\s+)?(?:need to|needs to|have to|has to|gotta|got to|must|should|remember to|don'?t forget to|to-?do:?)\s+/i;
const MAX = 60;

function split(line: string): string[] {
  return line
    // A sentence end, but not "e.g. ", "Dr. " or "3. ".
    .split(/(?<=[a-z0-9)]{3}[.!?])\s+(?=[A-Z0-9])|\s*;\s+|,?\s+(?:and then|then also)\s+|,\s*(?:and\s+)?then\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function dueOf(text: string, now: Date): string | null {
  const [hit] = chrono.en.GB.parse(text, now, { forwardDate: true });
  if (!hit) return null;
  const { start } = hit;
  // A bare number or month ("may") is a guess, not a date.
  if (!start.isCertain('day') && !start.isCertain('weekday') && !/today|tonight|tomorrow|tmr|week|day/i.test(hit.text)) return null;
  const date = start.date();
  if (!start.isCertain('hour') && !/tonight|morning|afternoon|evening|noon/i.test(hit.text)) date.setHours(23, 59, 0, 0);
  return date.toISOString();
}

/** Turns a messy paragraph into checklist items: one per bullet, line or sentence, with any date it mentions. */
export function parseDump(raw: string, now = new Date()): Parsed[] {
  const items: Parsed[] = [];
  let heading = '';
  for (const line of raw.replace(/\r/g, '').split('\n')) {
    if (!line.trim()) { heading = ''; continue; }
    const bare = line.replace(BULLET, '').trim();
    if (/:$/.test(bare) && bare.length < 60) { heading = bare.slice(0, -1).trim(); continue; }
    for (const piece of split(bare)) {
      let text = piece.replace(FILLER, '').replace(/^(?:also|then|and)\b[\s,]*/i, '').replace(/[.;,\s]+$/, '').trim();
      if (!/[\p{L}\p{N}]/u.test(text)) continue;
      const due_at = dueOf(text.replace(/\btmr\b/gi, 'tomorrow'), now);
      text = text[0].toUpperCase() + text.slice(1);
      items.push({ text: heading ? `${heading}: ${text}` : text, due_at });
      if (items.length >= MAX) return items;
    }
  }
  return items;
}
