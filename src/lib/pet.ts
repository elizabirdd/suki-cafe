import { addDays, daysBetween, fromDay } from './dates';
import type { Data } from './types';

export type PetState = {
  groom: string | null; bath: string | null; last: string | null;
  days: number | null; mood: 'clean' | 'dirty' | 'unknown'; dueOn: Date | null;
};

export function petState(data: Data, now = new Date()): PetState {
  const latest = (kind: string) => data.care.filter((c) => c.kind === kind).map((c) => c.on_date).sort().at(-1) ?? null;
  const groom = latest('groom'), bath = latest('bath');
  const last = [groom, bath].filter(Boolean).sort().at(-1) ?? null;
  if (!last) return { groom, bath, last, days: null, mood: 'unknown', dueOn: null };
  const days = daysBetween(fromDay(last), now);
  return { groom, bath, last, days, mood: days > data.profile.care_days ? 'dirty' : 'clean', dueOn: addDays(fromDay(last), data.profile.care_days) };
}
