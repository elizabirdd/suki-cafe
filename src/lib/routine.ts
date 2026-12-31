import { addDays, at, classDate, weekStart } from './dates';
import type { Module, Profile, Task } from './types';

/** One line of the weekly rhythm: `offset` is days from class day (or from the week's Monday if there is no class day). */
export type Routine = {
  title: string; offset: number; time: string; place: string; category: string;
  graded: boolean; weight: number | null; on: boolean;
};

export const STARTER_ROUTINE: Routine[] = [
  { title: 'Pre-reading', offset: -1, time: '23:59', place: 'eLearn', category: 'Reading', graded: false, weight: null, on: true },
  { title: 'Weekly quiz', offset: 2, time: '23:59', place: 'eLearn', category: 'Quiz', graded: true, weight: 1, on: true },
  { title: 'Class participation', offset: 0, time: 'end', place: 'In person', category: 'Participation', graded: true, weight: null, on: false },
  { title: 'Lab or assignment', offset: 6, time: '23:59', place: 'eLearn', category: 'Assignment', graded: true, weight: null, on: false },
];

export function buildRoutine(
  profile: Profile, module: Pick<Module, 'day' | 'end' | 'elearn_url'>, lines: Routine[], from: number, to: number,
): Omit<Task, 'id' | 'module_id'>[] {
  const out: Omit<Task, 'id' | 'module_id'>[] = [];
  for (let week = from; week <= to; week++) {
    if (week === profile.recess_week) continue;
    const base = classDate(profile, module, week) ?? weekStart(profile, week);
    for (const line of lines) {
      if (!line.on || !line.title.trim()) continue;
      const time = line.time === 'end' ? module.end || '23:59' : line.time;
      out.push({
        week, title: line.title.trim(), due_at: at(addDays(base, line.offset), time).toISOString(),
        place: line.place, url: /elearn/i.test(line.place) ? module.elearn_url : '', graded: line.graded,
        weight: line.weight, category: line.category, notes: '', done: false, routine: true,
      });
    }
  }
  return out;
}
