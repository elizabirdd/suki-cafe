import { describe, expect, it } from 'vitest';
import { group, notices } from '../src/lib/board';
import { classDate, weekOf } from '../src/lib/dates';
import { summarise } from '../src/lib/dojo';
import { parseDump } from '../src/lib/dump';
import { petState } from '../src/lib/pet';
import { buildRoutine, STARTER_ROUTINE } from '../src/lib/routine';
import { emptyData, emptyProfile, sampleData } from '../src/lib/sample';
import { parseTheme } from '../src/lib/theme';
import { buildPrompt, makeZip, parseTracker, type Answers } from '../src/lib/tracker';
import { strFromU8, unzipSync } from 'fflate';
import { THEMES } from '../src/themes';
import { calendarResponse, checkUrl, readCalendar } from '../server/ics';

const profile = { ...emptyProfile(), term_start: '2027-01-11', term_weeks: 14, recess_week: 8 };
const local = (iso: string | null) => { const d = new Date(iso!); return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()]; };

describe('term weeks', () => {
  it('counts weeks from the Monday of week 1', () => {
    expect(weekOf(profile, new Date(2027, 0, 10))).toBe(0);
    expect(weekOf(profile, new Date(2027, 0, 11))).toBe(1);
    expect(weekOf(profile, new Date(2027, 0, 17, 23))).toBe(1);
    expect(weekOf(profile, new Date(2027, 3, 21))).toBe(15);
  });
  it('finds class days, with Sunday at the end of the week', () => {
    expect(classDate(profile, { day: 2 }, 2)?.getDate()).toBe(19);
    expect(classDate(profile, { day: 0 }, 1)?.getDate()).toBe(17);
  });
  it('fills every week but recess, dated around the class', () => {
    const rows = buildRoutine(profile, { day: 5, end: '11:30', elearn_url: 'https://e.example' }, STARTER_ROUTINE.map((r) => ({ ...r, on: true })), 1, 13);
    expect(rows.some((r) => r.week === 8)).toBe(false);
    expect(new Set(rows.map((r) => r.week)).size).toBe(12);
    const w2 = rows.filter((r) => r.week === 2);
    expect(local(w2.find((r) => r.title === 'Pre-reading')!.due_at)).toEqual([2027, 1, 21, 23, 59]);
    expect(local(w2.find((r) => r.title === 'Weekly quiz')!.due_at)).toEqual([2027, 1, 24, 23, 59]);
    expect(local(w2.find((r) => r.title === 'Class participation')!.due_at)).toEqual([2027, 1, 22, 11, 30]);
  });
});

describe('info dump', () => {
  const now = new Date(2027, 0, 13, 10); // a Wednesday
  it('splits a messy paragraph and reads the dates', () => {
    const got = parseDump('need to email the sponsor by friday, then also book the room. Also ask Wei about the deck next Tuesday', now);
    expect(got.map((g) => g.text)).toEqual(['Email the sponsor by friday', 'Book the room', 'Ask Wei about the deck next Tuesday']);
    expect(local(got[0].due_at)).toEqual([2027, 1, 15, 23, 59]);
    expect(got[1].due_at).toBeNull();
    expect(local(got[2].due_at)).toEqual([2027, 1, 19, 23, 59]);
  });
  it('splits on "then" after a comma, but not on "then" inside a thought', () => {
    expect(parseDump('email Acme, then book the room', now)).toHaveLength(2);
    expect(parseDump('see who is free then', now)).toHaveLength(1);
  });
  it('reads bullets, headings, day-first dates and times', () => {
    const got = parseDump('Sponsors:\n- send deck to Acme 5/2\n- call Beta tmr 3pm\n\n1. submit claims', now);
    expect(got.map((g) => g.text)).toEqual(['Sponsors: Send deck to Acme 5/2', 'Sponsors: Call Beta tmr 3pm', 'Submit claims']);
    expect(local(got[0].due_at)).toEqual([2027, 2, 5, 23, 59]);
    expect(local(got[1].due_at)).toEqual([2027, 1, 14, 15, 0]);
  });
  it('does not invent dates or items', () => {
    expect(parseDump('  \n---\n', now)).toEqual([]);
    expect(parseDump('we may need 3 volunteers for IS112', now)[0].due_at).toBeNull();
  });
});

describe('pet', () => {
  const state = (dates: [('groom' | 'bath'), string][]) => petState({ ...emptyData(), care: dates.map(([kind, on_date], i) => ({ id: String(i), kind, on_date })) }, new Date(2027, 0, 22, 9));
  it('stays clean at exactly three weeks and gets dirty the day after', () => {
    expect(state([['groom', '2027-01-01']]).mood).toBe('clean');
    expect(state([['groom', '2026-12-31']]).mood).toBe('dirty');
  });
  it('counts whichever wash came last', () => expect(state([['groom', '2026-11-01'], ['bath', '2027-01-10']])).toMatchObject({ mood: 'clean', groom: '2026-11-01', bath: '2027-01-10', days: 12 }));
  it('says nothing before the first entry', () => expect(state([]).mood).toBe('unknown'));
});

describe('signboard', () => {
  it('puts the nearest first and mixes every source', () => {
    const now = new Date();
    const list = notices(sampleData(now), [{ id: 'a', title: 'Dentist', start: new Date(+now + 3 * 3_600_000).toISOString(), end: null, allDay: false, place: '' }], now);
    expect(list.map((n) => +n.when)).toEqual([...list.map((n) => +n.when)].sort((a, b) => a - b));
    expect(new Set(list.map((n) => n.kind))).toEqual(new Set(['task', 'exam', 'presentation', 'deadline', 'event', 'club', 'calendar']));
  });
  it('drops an all-day event once its day is over, and keeps one that is still running', () => {
    const now = new Date(2027, 0, 13, 10);
    const item = (start: string, end: string) => [{ id: 'a', title: 'x', start, end, allDay: true, place: '' }];
    expect(notices(emptyData(), item('2027-01-12', '2027-01-13'), now)).toHaveLength(0);
    expect(notices(emptyData(), item('2027-01-13', '2027-01-14'), now)).toHaveLength(1);
    expect(group(notices(emptyData(), item('2027-01-11', '2027-01-15'), now), now).today).toHaveLength(1);
  });
});

describe('calendar', () => {
  const wrap = (events: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${events}\r\nEND:VCALENDAR`.replace(/\n(?!\r)/g, '\n');
  const from = new Date('2027-01-01'), to = new Date('2027-02-01');
  it('repeats weekly events, minus a cancelled one, plus a moved one', () => {
    const items = readCalendar(wrap(['BEGIN:VEVENT', 'UID:1', 'SUMMARY:Training', 'DTSTART:20261201T100000Z', 'DTEND:20261201T110000Z', 'RRULE:FREQ=WEEKLY', 'EXDATE:20270112T100000Z', 'END:VEVENT', 'BEGIN:VEVENT', 'UID:1', 'SUMMARY:Training (moved)', 'RECURRENCE-ID:20270119T100000Z', 'DTSTART:20270120T120000Z', 'DTEND:20270120T130000Z', 'END:VEVENT'].join('\r\n')), from, to);
    expect(items.map((i) => i.start)).toEqual(['2027-01-05T10:00:00.000Z', '2027-01-20T12:00:00.000Z', '2027-01-26T10:00:00.000Z']);
    expect(items[1].title).toBe('Training (moved)');
  });
  it('uses the time zone in the file and keeps all-day dates as dates', () => {
    const tz = ['BEGIN:VTIMEZONE', 'TZID:Asia/Singapore', 'BEGIN:STANDARD', 'DTSTART:19820101T000000', 'TZOFFSETFROM:+0800', 'TZOFFSETTO:+0800', 'END:STANDARD', 'END:VTIMEZONE'];
    const items = readCalendar(wrap([...tz, 'BEGIN:VEVENT', 'UID:2', 'SUMMARY:Lunch', 'DTSTART;TZID=Asia/Singapore:20270111T120000', 'END:VEVENT', 'BEGIN:VEVENT', 'UID:3', 'SUMMARY:Holiday', 'DTSTART;VALUE=DATE:20270115', 'DTEND;VALUE=DATE:20270116', 'END:VEVENT'].join('\r\n')), from, to);
    expect(items[0].start).toBe('2027-01-11T04:00:00.000Z');
    expect(items[1]).toMatchObject({ start: '2027-01-15', allDay: true });
  });
  it('only fetches from calendar hosts', async () => {
    expect(checkUrl('webcal://p52-caldav.icloud.com/published/2/abc').href).toBe('https://p52-caldav.icloud.com/published/2/abc');
    for (const bad of ['http://localhost', 'https://169.254.169.254/', 'https://p52-caldav.icloud.com.evil.test/', 'https://a@p52-caldav.icloud.com/', 'file:///etc/passwd', 'nope']) expect(() => checkUrl(bad)).toThrow();
    expect((await calendarResponse({ url: 'https://example.com/a.ics' })).status).toBe(422);
    expect((await calendarResponse(null)).status).toBe(400);
  });
});

describe('themes', () => {
  it('ships themes that pass the same checks as an uploaded one', () => {
    for (const t of THEMES) expect(parseTheme('```json\n' + JSON.stringify(t) + '\n```')).toHaveProperty('theme');
  });
  it('explains what is wrong with a broken one', () => {
    expect(parseTheme('hello')).toHaveProperty('problems');
    const bad = structuredClone(THEMES[0]) as unknown as { colors: Record<string, string>; inside: { objects: Record<string, unknown> } };
    bad.colors.ink = '#f0f0f0'; delete bad.inside.objects.menu;
    const r = parseTheme(JSON.stringify(bad)) as { problems: string[] };
    expect(r.problems.join(' ')).toMatch(/too hard to read/);
    expect(r.problems.join(' ')).toMatch(/objects.menu is missing/);
  });
});

it('sums up Module Dojo progress', () => {
  const now = new Date(2027, 0, 13, 10);
  const on = (d: number) => ({ kind: 'review', occurred_at: new Date(2027, 0, d, 9).toISOString(), data: { ms: 60_000 } });
  const l = summarise({ courses: { is112: { of: 86, done: 1, title: 'IS112 Data Management', next: 'is112/metadata-describes-data', sections: [['a', 'b', 'data/db-basics', []]] } } }, { data: '2027-04-29' }, [on(12), on(11), on(9)], now);
  expect(l).toMatchObject({ streak: 2, today: 0, week: 3, minutes: 3 });
  expect(l.courses[0]).toMatchObject({ code: 'IS112', title: 'Data Management', next: 'Metadata describes data', examOn: '2027-04-29' });
});

describe('tracker builder', () => {
  const answers: Answers = { modules: [{ code: 'IS112', name: 'Data Management', section: 'G3', day: '1', start: '08:15', end: '11:30', venue: 'SR 2-1', exam: 'yes', presentation: '', notes: 'Quiz\nevery week' }], extras: [{ name: 'Fintech club', role: 'Member', when: '', notes: '' }] };
  const file = { format: 'semester-cafe-tracker-1', term: { name: 'T2', start: '2027-01-11', weeks: 14, recess_week: 8 }, questions: ['IS112: quiz 2 has no date'], modules: [{ code: 'IS112', name: 'Data Management', day: 1, start: '8:15', end: '11:30', exam: { at: '2027-04-29T13:00' }, presentation: null, weights: [{ label: 'Exam', percent: 40 }], links: [{ title: 'bad', url: 'javascript:alert(1)' }, { title: 'ok', url: 'https://example.com' }], topics: { 1: 'Intro' }, tasks: [{ week: 2, title: 'Quiz 1', due: '2027-01-20T23:59', graded: true, weight: 5, category: 'Quiz' }] }], clubs: [{ name: 'Fintech club', role: 'Member', todos: [{ text: 'Book a room', due: null }] }] };

  it('puts every answer and file in the prompt', () => {
    const text = buildPrompt(answers, profile, ['course-outlines/IS112/outline.pdf']);
    for (const part of ['IS112 - Data Management', 'Monday 08:15 to 11:30', 'Exam: yes', 'Presentation: not sure', 'Quiz / every week', 'Fintech club', '2027-01-11', 'course-outlines/IS112/outline.pdf', 'semester-cafe-tracker-1']) expect(text).toContain(part);
  });
  it('packs the prompt and the outlines, keeping files that share a name', async () => {
    const f = (t: string) => new File([t], 'outline.pdf');
    const out = unzipSync(await makeZip(answers, profile, [{ file: f('one'), of: 'IS112' }, { file: f('two'), of: 'IS112' }, { file: new File(['x'], '../../evil.pdf'), of: '' }]));
    expect(Object.keys(out).sort()).toEqual(['answers.json', 'course-outlines/IS112/outline (2).pdf', 'course-outlines/IS112/outline.pdf', 'course-outlines/Other/evil.pdf', 'prompt.txt']);
    expect(strFromU8(out['course-outlines/IS112/outline (2).pdf'])).toBe('two');
    expect(strFromU8(out['prompt.txt'])).toContain('outline (2).pdf');
  });
  it('reads the file Claude makes, even inside a code fence', () => {
    const r = parseTracker('```json\n' + JSON.stringify(file) + '\n```', profile);
    if (!('built' in r)) throw new Error(r.problems.join());
    const [{ module, tasks }] = r.built.modules;
    expect(module).toMatchObject({ code: 'IS112', start: '08:15', has_exam: true, has_presentation: false, links: [{ title: 'ok', url: 'https://example.com/' }] });
    expect(local(module.exam_at)).toEqual([2027, 4, 29, 13, 0]);
    expect(local(tasks[0].due_at)).toEqual([2027, 1, 20, 23, 59]);
    expect(r.built.clubs[0].todos[0].text).toBe('Book a room');
    expect(r.built.questions).toHaveLength(1);
  });
  it('the example in the prompt is itself a valid file', () => {
    const text = buildPrompt(answers, profile, []), from = text.indexOf('{\n  "format"');
    expect(parseTracker(text.slice(from, text.indexOf('\n}\n', from) + 2), profile)).toHaveProperty('built');
  });
  it('explains what is wrong', () => {
    const bad = structuredClone(file) as never as { term: { start: string }; modules: { tasks: { due: string }[] }[] };
    bad.term.start = '2027-01-12'; bad.modules[0].tasks[0].due = '2027-02-30T10:00';
    const r = parseTracker(JSON.stringify(bad), profile);
    expect('problems' in r && r.problems).toEqual(['term.start: 2027-01-12 is a Tuesday. It should be the Monday of week 1.', 'IS112, "Quiz 1": "2027-02-30T10:00" is not a date like 2027-01-15T23:59.']);
    expect(parseTracker('hello', profile)).toHaveProperty('problems');
  });
});
