import { useCallback, useEffect, useState } from 'react';
import type { CalendarItem } from './types';

export type CalendarState = { status: 'off' | 'loading' | 'ready' | 'error'; items: CalendarItem[]; error: string; at: Date | null; refresh: () => void };

export async function readCalendarUrl(url: string): Promise<CalendarItem[]> {
  const res = await fetch('/api/calendar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }) });
  const body = await res.json().catch(() => null) as { items?: CalendarItem[]; error?: string } | null;
  if (!res.ok || !body?.items) throw new Error(body?.error ?? 'The calendar could not be read. Try again in a minute.');
  return body.items;
}

/** Re-reads the calendar on opening, on coming back to the tab, and every 15 minutes. */
export function useCalendar(url: string): CalendarState {
  const [state, setState] = useState<Omit<CalendarState, 'refresh'>>({ status: url ? 'loading' : 'off', items: [], error: '', at: null });
  const [turn, setTurn] = useState(0);
  const refresh = useCallback(() => setTurn((t) => t + 1), []);
  useEffect(() => {
    if (!url) { setState({ status: 'off', items: [], error: '', at: null }); return; }
    let live = true;
    setState((s) => ({ ...s, status: s.items.length ? s.status : 'loading' }));
    readCalendarUrl(url).then(
      (items) => live && setState({ status: 'ready', items, error: '', at: new Date() }),
      // Keep the last events on the board; old plans beat an empty board.
      (e: Error) => live && setState((s) => ({ ...s, status: 'error', error: e.message })),
    );
    const timer = setTimeout(refresh, 15 * 60_000);
    let left = 0;
    const back = () => { if (document.visibilityState === 'hidden') left = Date.now(); else if (left && Date.now() - left > 60_000) refresh(); };
    document.addEventListener('visibilitychange', back);
    return () => { live = false; clearTimeout(timer); document.removeEventListener('visibilitychange', back); };
  }, [url, turn, refresh]);
  return { ...state, refresh };
}
