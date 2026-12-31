import { addDays, daysBetween, startOfDay } from './dates';
import type { CalendarItem, Data, TableName } from './types';

export type Kind = 'task' | 'exam' | 'presentation' | 'deadline' | 'event' | 'club' | 'calendar';
export type Notice = {
  key: string; kind: Kind; title: string; from: string; when: Date; allDay: boolean; place: string; url: string;
  routine: boolean; source: { table: TableName; id: string } | null; canTick: boolean;
};

export const KIND_LABEL: Record<Kind, string> = {
  task: 'Module work', exam: 'Exam', presentation: 'Presentation', deadline: 'Deadline',
  event: 'Event', club: 'Extracurricular', calendar: 'Apple Calendar',
};

/** Everything with a date, from every corner of the café, nearest first. */
export function notices(data: Data, calendar: CalendarItem[], now = new Date()): Notice[] {
  const out: Notice[] = [];
  const today = startOfDay(now);
  const code = new Map(data.modules.map((m) => [m.id, m.code]));
  for (const t of data.tasks) {
    if (t.done || !t.due_at) continue;
    out.push({ key: `t${t.id}`, kind: 'task', title: t.title, from: code.get(t.module_id) ?? '', when: new Date(t.due_at), allDay: false, place: t.place, url: t.url, routine: t.routine, source: { table: 'tasks', id: t.id }, canTick: true });
  }
  for (const m of data.modules) {
    const source = { table: 'modules' as const, id: m.id };
    if (m.has_exam && m.exam_at && new Date(m.exam_at) >= today) out.push({ key: `x${m.id}`, kind: 'exam', title: `${m.code} exam`, from: m.name, when: new Date(m.exam_at), allDay: false, place: m.exam_venue, url: '', routine: false, source, canTick: false });
    if (m.has_presentation && m.presentation_at && new Date(m.presentation_at) >= today) out.push({ key: `p${m.id}`, kind: 'presentation', title: `${m.code} presentation`, from: m.name, when: new Date(m.presentation_at), allDay: false, place: m.venue, url: '', routine: false, source, canTick: false });
  }
  for (const e of data.events) {
    if (e.done || (e.kind === 'event' && new Date(e.at) < today)) continue;
    out.push({ key: `e${e.id}`, kind: e.kind, title: e.title, from: '', when: new Date(e.at), allDay: e.all_day, place: e.place, url: '', routine: false, source: { table: 'events', id: e.id }, canTick: true });
  }
  const club = new Map(data.profile.clubs.map((c) => [c.id, c.name]));
  for (const j of data.jots) {
    if (j.done || !j.due_at) continue;
    out.push({ key: `j${j.id}`, kind: 'club', title: j.text, from: club.get(j.club_id) ?? '', when: new Date(j.due_at), allDay: false, place: '', url: '', routine: false, source: { table: 'jots', id: j.id }, canTick: true });
  }
  for (const c of calendar) {
    const start = parseCalendar(c.start);
    const end = c.end ? parseCalendar(c.end) : start;
    // An all-day event ends at the next midnight, so "ends after today began" also has to start by then.
    if (end < today || (c.allDay && +end === +today && end > start)) continue;
    out.push({ key: `c${c.id}`, kind: 'calendar', title: c.title, from: '', when: start < today ? today : start, allDay: c.allDay, place: c.place, url: '', routine: false, source: null, canTick: false });
  }
  return out.sort((a, b) => +a.when - +b.when || a.title.localeCompare(b.title));
}

/** All-day dates arrive as 'YYYY-MM-DD' and must be read as local days. */
export function parseCalendar(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(value);
}

export function group(list: Notice[], now = new Date()) {
  const late: Notice[] = [], today: Notice[] = [], week: Notice[] = [], later: Notice[] = [], quiet: Notice[] = [];
  const horizon = addDays(startOfDay(now), 14);
  for (const n of list) {
    const gap = daysBetween(now, n.when);
    const past = n.canTick && n.kind !== 'event' && (n.allDay ? gap < 0 : n.when < now);
    if (past) late.push(n);
    else if (gap <= 0) today.push(n);
    else if (gap <= 7) week.push(n);
    else if (n.routine && n.when >= horizon) quiet.push(n);
    else later.push(n);
  }
  return { late, today, week, later, quiet };
}
