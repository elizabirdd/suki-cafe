import type { Module, Profile } from './types';

export const DAY = 86_400_000;
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** 'YYYY-MM-DD' as local midnight. `new Date('2027-01-11')` would be UTC and can land on the wrong day. */
export function fromDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function toDay(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}
export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}
/** Whole calendar days from a to b, safe across daylight saving. */
export function daysBetween(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY);
}
export function at(date: Date, time: string): Date {
  const [h, m] = time.split(':').map(Number);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), h || 0, m || 0);
}

/** Monday of a teaching week. Week 1 starts on term_start. */
export function weekStart(profile: Profile, week: number): Date {
  return addDays(fromDay(profile.term_start), (week - 1) * 7);
}
/** 0 before term, then 1, 2, 3 … (can run past term_weeks into the exam weeks). */
export function weekOf(profile: Profile, date: Date): number {
  const days = daysBetween(fromDay(profile.term_start), date);
  return days < 0 ? 0 : Math.floor(days / 7) + 1;
}
export function classDate(profile: Profile, module: Pick<Module, 'day'>, week: number): Date | null {
  if (module.day === null) return null;
  return addDays(weekStart(profile, week), (module.day + 6) % 7);
}

const dayFmt = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true });
export const fmtDay = (d: Date) => dayFmt.format(d).replace(',', '');
export const fmtTime = (d: Date) => timeFmt.format(d).replace(/\s/g, ' ').toLowerCase();
export const fmtClock = (t: string) => (t ? fmtTime(at(new Date(), t)) : '');

export function fmtDue(iso: string | null): string {
  if (!iso) return 'No date';
  const d = new Date(iso);
  return `${fmtDay(d)}, ${fmtTime(d)}`;
}
export function away(date: Date, now = new Date()): string {
  const n = daysBetween(now, date);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  if (n < 0) return `${-n} days ago`;
  return `in ${n} days`;
}
/** Value for <input type="datetime-local"> in the person's own time zone. */
export function toInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${toDay(d)}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const fromInput = (value: string) => (value ? new Date(value).toISOString() : null);
/** Start of the first Monday on or after a date. */
export function nextMonday(date: Date): string {
  return toDay(addDays(date, (8 - (date.getDay() || 7)) % 7));
}
