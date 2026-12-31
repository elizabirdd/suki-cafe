import ICAL from 'ical.js';

export type Item = { id: string; title: string; start: string; end: string | null; allDay: boolean; place: string };

/** Only published-calendar hosts, so this can't be used to reach anything else. */
const HOSTS = [/^p\d+-caldav(ws)?\.icloud\.com$/, /^(www|caldav)\.icloud\.com$/, /^calendar\.google\.com$/, /^outlook\.(live|office365)\.com$/, /^outlook\.office\.com$/];
const LIMIT = 5_000_000;

export class CalendarError extends Error {}

export function checkUrl(raw: string): URL {
  let url: URL;
  try { url = new URL(raw.trim().replace(/^webcals?:/i, 'https:')); } catch { throw new CalendarError('That is not a calendar link.'); }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || !HOSTS.some((h) => h.test(url.hostname))) {
    throw new CalendarError('Use a public link from Apple Calendar, Google Calendar or Outlook.');
  }
  return url;
}

export async function fetchCalendar(raw: string): Promise<string> {
  let url = checkUrl(raw);
  const signal = AbortSignal.timeout(10_000);
  for (let hop = 0; hop < 4; hop++) {
    const res = await fetch(url, { redirect: 'manual', signal, headers: { accept: 'text/calendar' } });
    const to = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && to) { url = checkUrl(new URL(to, url).href); continue; }
    if (!res.ok || !res.body) throw new CalendarError('The calendar link did not answer. Check that Public Calendar is still on.');
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > LIMIT) throw new CalendarError('That calendar is too large to read.');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
  }
  throw new CalendarError('The calendar link kept redirecting.');
}

const iso = (t: ICAL.Time) => {
  if (t.isDate) return t.toString();
  // A floating time means "this hour, wherever I am", so leave the zone off for the browser to fill in.
  if (t.zone === ICAL.Timezone.localTimezone) return t.toString();
  return t.toJSDate().toISOString();
};

export function readCalendar(text: string, from: Date, to: Date): Item[] {
  let root: ICAL.Component;
  try { root = new ICAL.Component(ICAL.parse(text)); } catch { throw new CalendarError('That link did not return a calendar.'); }
  for (const zone of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(new ICAL.Timezone(zone), String(zone.getFirstPropertyValue('tzid')));

  const all = root.getAllSubcomponents('vevent').map((c) => new ICAL.Event(c));
  const masters = all.filter((e) => !e.isRecurrenceException());
  const changes = all.filter((e) => e.isRecurrenceException());
  const out: Item[] = [];
  const add = (event: ICAL.Event, start: ICAL.Time, end: ICAL.Time | null, key: string) => {
    const s = start.toJSDate(), e = end?.toJSDate() ?? s;
    if (e < from || s > to || event.component.getFirstPropertyValue('status') === 'CANCELLED') return;
    out.push({ id: `${event.uid}/${key}`, title: event.summary || 'Untitled', start: iso(start), end: end ? iso(end) : null, allDay: start.isDate, place: event.location ?? '' });
  };
  for (const event of masters) {
    if (!event.startDate) continue;
    if (!event.isRecurring()) { add(event, event.startDate, event.endDate, '0'); continue; }
    for (const change of changes) if (change.uid === event.uid) event.relateException(change);
    const steps = event.iterator();
    for (let i = 0; i < 20_000; i++) {
      const next = steps.next();
      if (!next || next.toJSDate() > to) break;
      const o = event.getOccurrenceDetails(next);
      add(o.item, o.startDate, o.endDate, next.toString());
    }
  }
  return out.sort((a, b) => a.start.localeCompare(b.start)).slice(0, 400);
}

export async function calendarResponse(body: unknown): Promise<{ status: number; body: unknown }> {
  const url = (body as { url?: unknown } | null)?.url;
  if (typeof url !== 'string' || url.length > 2000) return { status: 400, body: { error: 'Add a calendar link first.' } };
  try {
    const now = Date.now();
    const items = readCalendar(await fetchCalendar(url), new Date(now - 2 * 86_400_000), new Date(now + 150 * 86_400_000));
    return { status: 200, body: { items } };
  } catch (error) {
    if (error instanceof CalendarError) return { status: 422, body: { error: error.message } };
    return { status: 502, body: { error: 'The calendar could not be reached. Try again in a minute.' } };
  }
}
