import { addDays, at, fromDay, nextMonday, startOfDay, toDay, weekOf } from './dates';
import { buildRoutine, STARTER_ROUTINE } from './routine';
import type { Data, Module, Profile } from './types';

export const uid = () => crypto.randomUUID();

export function emptyProfile(now = new Date()): Profile {
  return {
    theme_id: 'sunlit', custom_theme: null, term_name: '', term_start: nextMonday(now), term_weeks: 14, recess_week: 8,
    pet_name: '', pet_photo: '', pet_coat: 'red', care_days: 21, calendar_url: '', learn_url: '', clubs: [], skip_outside: false, onboarded: false,
  };
}
export const emptyData = (): Data => ({ modules: [], tasks: [], events: [], care: [], jots: [], links: [], profile: emptyProfile() });

/** The preview starts here, so the tracker builder has something to build. The board still has a few dates on it. */
export const withoutModules = (d: Data): Data => ({ ...d, modules: [], tasks: [] });

/** The visitor's view: an invented student in the middle of an invented term. */
export function sampleData(now = new Date()): Data {
  const today = startOfDay(now);
  const start = addDays(today, -((today.getDay() + 6) % 7) - 21); // so today is always in week 4
  const profile: Profile = {
    ...emptyProfile(now), term_name: 'Sample term', term_start: toDay(start), pet_name: 'Mochi', onboarded: true, learn_url: '',
    clubs: [
      { id: 'c1', name: 'Fintech Club', role: 'Subcommittee member', links: [] },
      { id: 'c2', name: 'White Hat Society', role: 'Strategic partnerships', links: [] },
    ],
  };
  const make = (m: Partial<Module>, i: number): Module => ({
    id: uid(), code: '', name: '', section: 'G1', day: 1, start: '08:15', end: '11:30', venue: '', elearn_url: 'https://example.com', has_exam: false, exam_at: null, exam_venue: '',
    has_presentation: false, presentation_at: null, weights: [], contacts: [], links: [], topics: {}, position: i, ...m,
  });
  const on = (week: number, day: number, time: string) => at(addDays(fromDay(profile.term_start), (week - 1) * 7 + day), time).toISOString();
  const modules = [
    make({ code: 'DB201', name: 'Data Management', section: 'G3', day: 1, venue: 'Seminar Room 2-4', has_exam: true, exam_at: on(16, 3, '13:00'), exam_venue: 'Exam Hall', weights: [{ label: 'Participation', percent: 10 }, { label: 'Quizzes', percent: 20, note: '4/5, 5/5' }, { label: 'Project', percent: 30 }, { label: 'Exam', percent: 40 }], topics: { '3': 'Entities and relationships', '4': 'From diagram to tables', '5': 'Normal forms' }, contacts: [{ name: 'Prof. Aiko Tan', role: 'Professor', email: 'aiko@example.com' }] }, 0),
    make({ code: 'WEB113', name: 'Web Development', section: 'G7', day: 3, start: '12:00', end: '15:15', venue: 'Lab 3-1', has_presentation: true, presentation_at: on(13, 2, '12:00'), weights: [{ label: 'Labs', percent: 30 }, { label: 'Lab test', percent: 30 }, { label: 'Group project', percent: 40 }], topics: { '4': 'Forms and templates' } }, 1),
    make({ code: 'ALG115', name: 'Algorithms', section: 'G1', day: 4, start: '15:30', end: '18:45', venue: 'Seminar Room 3-2', has_exam: true, exam_at: on(16, 4, '09:00'), exam_venue: 'Exam Hall', weights: [{ label: 'Weekly quiz', percent: 10 }, { label: 'Midterm', percent: 35 }, { label: 'Exam', percent: 55 }], topics: { '4': 'Simple sorts' } }, 2),
  ];
  const week = weekOf(profile, now);
  const tasks = modules.flatMap((m) => [
    ...buildRoutine(profile, m, STARTER_ROUTINE.slice(0, 3).map((r) => ({ ...r, on: true })), 1, 13).map((t) => ({ ...t, id: uid(), module_id: m.id, done: t.week < week || (!!t.due_at && new Date(t.due_at) < now), url: '' })),
  ]);
  tasks.push({ id: uid(), module_id: modules[0].id, week: 5, title: 'Project proposal', due_at: at(addDays(today, 5), '23:59').toISOString(), place: 'eLearn', url: '', graded: true, weight: 5, category: 'Project', notes: 'One page, with the ER diagram', done: false, routine: false });
  return {
    profile, modules, tasks,
    events: [
      { id: uid(), title: 'Career fair', at: at(addDays(today, 3), '14:00').toISOString(), all_day: false, kind: 'event', place: 'Student centre', done: false },
      { id: uid(), title: 'Renew bus pass', at: at(addDays(today, 9), '23:59').toISOString(), all_day: false, kind: 'deadline', place: '', done: false },
    ],
    care: [{ id: uid(), kind: 'groom', on_date: toDay(addDays(today, -40)) }, { id: uid(), kind: 'bath', on_date: toDay(addDays(today, -6)) }],
    jots: [
      { id: uid(), club_id: 'c1', text: 'Draft the speaker shortlist', due_at: at(addDays(today, 2), '23:59').toISOString(), done: false, source: '', created_at: now.toISOString() },
      { id: uid(), club_id: 'c1', text: 'Book a room for the workshop', due_at: null, done: true, source: '', created_at: now.toISOString() },
      { id: uid(), club_id: 'c2', text: 'Follow up with two sponsors', due_at: null, done: false, source: '', created_at: now.toISOString() },
    ],
    links: [
      { id: uid(), title: 'eLearn', url: 'https://example.com', grp: '', position: 0 },
      { id: uid(), title: 'Library', url: 'https://example.com', grp: '', position: 1 },
      { id: uid(), title: 'Webmail', url: 'https://example.com', grp: '', position: 2 },
    ],
  };
}
