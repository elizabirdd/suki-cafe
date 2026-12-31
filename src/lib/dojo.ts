import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { daysBetween, startOfDay, toDay } from './dates';

/**
 * Reads learning progress straight from Module Dojo, signed in as the learner.
 * Module Dojo's own row rules decide what can be read, and nothing here writes to it.
 */
const url = import.meta.env.VITE_DOJO_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_DOJO_SUPABASE_KEY as string | undefined;
export const DOJO_URL = (import.meta.env.VITE_DOJO_URL as string | undefined) ?? '';

export const dojo: SupabaseClient | null = url && key
  ? createClient(url, key, { auth: { storageKey: 'cafe-dojo', detectSessionInUrl: false } })
  : null;

export type Course = { id: string; code: string; title: string; done: number; of: number; next: string; examOn: string | null };
export type Learning = { courses: Course[]; streak: number; today: number; week: number; minutes: number; lastSeen: string | null };

type Standing = {
  courses?: Record<string, { of: number; done: number; next?: string; title: string; sections?: unknown[][] }>;
  examDays?: Record<string, string>;
};
type Event = { kind: string; occurred_at: string; data: { ms?: number } | null };

const pretty = (slug = '') => {
  const words = slug.split('/').pop()!.replace(/-/g, ' ');
  return words ? words[0].toUpperCase() + words.slice(1) : '';
};

export function summarise(standing: Standing, examDays: Record<string, string>, events: Event[], now = new Date()): Learning {
  const courses = Object.entries(standing.courses ?? {}).map(([id, c]) => {
    // A section reads [id, title, "area/topic", lessons], and exam days are kept per area.
    const area = String(c.sections?.[0]?.[2] ?? '').split('/')[0];
    const [code, ...rest] = c.title.split(' ');
    return { id, code, title: rest.join(' '), done: c.done, of: c.of, next: pretty(c.next), examOn: examDays[area] ?? null };
  });
  const work = events.filter((e) => e.kind === 'review' || e.kind === 'mock');
  const days = new Set(work.map((e) => toDay(new Date(e.occurred_at))));
  let streak = 0;
  const cursor = startOfDay(now);
  if (!days.has(toDay(cursor))) cursor.setDate(cursor.getDate() - 1); // today can still be saved
  while (days.has(toDay(cursor))) { streak++; cursor.setDate(cursor.getDate() - 1); }
  const reviews = work.filter((e) => e.kind === 'review');
  const recent = reviews.filter((e) => daysBetween(new Date(e.occurred_at), now) < 7);
  return {
    courses, streak,
    today: reviews.filter((e) => daysBetween(new Date(e.occurred_at), now) === 0).length,
    week: recent.length,
    minutes: Math.round(recent.reduce((sum, e) => sum + Math.min(e.data?.ms ?? 0, 300_000), 0) / 60_000),
    lastSeen: work.map((e) => e.occurred_at).sort().at(-1) ?? null,
  };
}

export async function readLearning(): Promise<Learning> {
  if (!dojo) throw new Error('Module Dojo is not set up.');
  const since = new Date(Date.now() - 120 * 86_400_000).toISOString();
  const [settings, events] = await Promise.all([
    dojo.from('settings').select('key,value').in('key', ['standing', 'examDays']),
    dojo.from('events').select('kind,occurred_at,data').in('kind', ['review', 'mock']).gte('occurred_at', since).order('occurred_at', { ascending: false }).limit(1000),
  ]);
  if (settings.error) throw settings.error;
  if (events.error) throw events.error;
  const get = (k: string) => settings.data.find((s) => s.key === k)?.value;
  return summarise((get('standing') ?? {}) as Standing, (get('examDays') ?? {}) as Record<string, string>, events.data as Event[]);
}
