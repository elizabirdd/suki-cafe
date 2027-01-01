import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { dojo } from './dojo';
import { emptyData, emptyProfile, sampleData, uid, withoutModules } from './sample';
import type { Data, Profile, TableName, Tables } from './types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;
/** The café can live in the same Supabase project as Module Dojo. Then one sign-in opens both. */
export const sharesDojo = !!dojo && url === (import.meta.env.VITE_DOJO_SUPABASE_URL as string | undefined);
export const db: SupabaseClient | null = url && key ? (sharesDojo ? dojo : createClient(url, key, { auth: { storageKey: 'cafe' } })) : null;

/** Set for the hosted preview, where nothing can be saved. */
const previewOnly = import.meta.env.VITE_PREVIEW === '1';

const NAMES: TableName[] = ['modules', 'tasks', 'events', 'care', 'jots', 'links'];
const LOCAL = 'semester-cafe';

/** local: saved in this browser. owner: signed in. visitor: sample data, nothing kept. */
export { previewOnly };
export type Mode = 'loading' | 'local' | 'owner' | 'visitor' | 'broken';
type Toast = { id: number; text: string; undo?: () => void };
type Store = {
  data: Data; mode: Mode; toast: Toast | null;
  add: <T extends TableName>(table: T, rows: Omit<Tables[T], 'id'>[]) => Tables[T][];
  patch: <T extends TableName>(table: T, id: string, change: Partial<Tables[T]>) => void;
  remove: <T extends TableName>(table: T, id: string) => void;
  setProfile: (change: Partial<Profile>) => void;
  say: (text: string, undo?: () => void) => void;
  hush: () => void;
  look: () => void; leaveSample: () => void; showExample: () => void; replaceAll: (data: Data) => void; signOut: () => void; retry: () => void;
};
const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

function readLocal(): Data {
  try {
    const saved = JSON.parse(localStorage.getItem(LOCAL) ?? 'null') as Data | null;
    if (saved?.profile) return { ...emptyData(), ...saved, profile: { ...emptyProfile(), ...saved.profile } };
  } catch { /* unreadable, so start fresh */ }
  return emptyData();
}

const mine = (row: Record<string, unknown>) => { const { user_id: _, ...rest } = row; return rest; };

/** Supabase returns at most 1,000 rows at a time, and a term of weekly tasks can get close. */
async function readAll(client: SupabaseClient, table: string) {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await client.from(table).select('*').order('id').range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

async function readRemote(client: SupabaseClient): Promise<Data> {
  const [profile, ...tables] = await Promise.all([client.from('cafe_profile').select('*').maybeSingle(), ...NAMES.map((n) => readAll(client, `cafe_${n}`))]);
  if (profile.error) throw profile.error;
  const data = emptyData();
  NAMES.forEach((n, i) => { (data as Record<TableName, unknown[]>)[n] = tables[i].map(mine); });
  if (profile.data) data.profile = { ...data.profile, ...(mine(profile.data) as Partial<Profile>) };
  return data;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(() => (db ? sampleData() : previewOnly ? withoutModules(sampleData()) : readLocal()));
  const [mode, setMode] = useState<Mode>(db ? 'loading' : previewOnly ? 'visitor' : 'local');
  const [toast, setToast] = useState<Toast | null>(null);
  const ref = useRef(data);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);

  const say = useCallback((text: string, undo?: () => void) => setToast({ id: Date.now(), text, undo }), []);
  const hush = useCallback(() => setToast(null), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 8000 : 4500);
    return () => clearTimeout(t);
  }, [toast]);

  const commit = useCallback((next: Data) => {
    ref.current = next;
    setData(next);
    if (modeRef.current === 'local') {
      try { localStorage.setItem(LOCAL, JSON.stringify(next)); } catch { say('This browser is out of space, so that change will not be kept.'); }
    }
  }, [say]);

  const load = useCallback(async () => {
    if (!db) return;
    const { data: auth } = await db.auth.getSession();
    if (!auth.session) { ref.current = sampleData(); setData(ref.current); setMode('visitor'); return; }
    try {
      const claim = await db.rpc('cafe_claim');
      if (claim.error) throw claim.error;
      if (!claim.data) { setMode('visitor'); say('This café belongs to someone else, so you are seeing sample data.'); return; }
      const fresh = await readRemote(db);
      if (waiting.current) return; // a newer change is still being saved
      ref.current = fresh; setData(fresh); setMode('owner');
    } catch {
      if (modeRef.current === 'owner') say('Could not refresh. Your last changes are still shown.'); else setMode('broken');
    }
  }, [say]);

  useEffect(() => {
    if (!db) return;
    void load();
    const { data: sub } = db.auth.onAuthStateChange((event) => {
      // Supabase holds a lock during this callback, so the reload has to start after it.
      if (event === 'SIGNED_OUT' || (event === 'SIGNED_IN' && modeRef.current !== 'owner')) setTimeout(() => void load(), 0);
    });
    const again = () => { if (document.visibilityState === 'visible' && modeRef.current === 'owner') void load(); };
    document.addEventListener('visibilitychange', again);
    return () => { sub.subscription.unsubscribe(); document.removeEventListener('visibilitychange', again); };
  }, [load]);

  /** Saves in order, so an edit can't overtake the row it edits. */
  const send = useCallback((job: (client: SupabaseClient) => PromiseLike<{ error: unknown }>) => {
    if (!db || modeRef.current !== 'owner') return;
    waiting.current++;
    queue.current = queue.current.then(async () => {
      let failed = false;
      try { failed = !!(await job(db!)).error; } catch { failed = true; }
      waiting.current--;
      if (failed) { say('That change did not save. Check your connection and try again.'); if (!waiting.current) void load(); }
    });
  }, [load, say]);

  const store = useMemo<Store>(() => {
    const insert = <T extends TableName>(table: T, rows: Tables[T][]) => {
      commit({ ...ref.current, [table]: [...ref.current[table], ...rows] });
      send((c) => c.from(`cafe_${table}`).insert(rows));
    };
    return {
      data, mode, toast, say, hush,
      add(table, rows) {
        const made = rows.map((r) => ({ ...r, id: uid() })) as Tables[typeof table][];
        if (made.length) insert(table, made);
        return made;
      },
      patch(table, id, change) {
        commit({ ...ref.current, [table]: ref.current[table].map((r) => (r.id === id ? { ...r, ...change } : r)) });
        send((c) => c.from(`cafe_${table}`).update(change as never).eq('id', id));
      },
      remove(table, id) {
        const row = ref.current[table].find((r) => r.id === id);
        if (!row) return;
        const kids = table === 'modules' ? ref.current.tasks.filter((t) => t.module_id === id) : [];
        commit({ ...ref.current, tasks: ref.current.tasks.filter((t) => !kids.includes(t)), [table]: ref.current[table].filter((r) => r.id !== id && !(kids as unknown[]).includes(r)) });
        send((c) => c.from(`cafe_${table}`).delete().eq('id', id));
        say('Removed.', () => { insert(table, [row] as Tables[typeof table][]); if (kids.length) insert('tasks', kids); });
      },
      setProfile(change) {
        const first = !ref.current.profile.onboarded;
        const profile = { ...ref.current.profile, ...change };
        commit({ ...ref.current, profile });
        // After setup, send only what changed, so a phone and a laptop don't undo each other's settings.
        send((c) => (first ? c.from('cafe_profile').upsert(profile) : c.from('cafe_profile').update(change).not('user_id', 'is', null)));
      },
      look() { modeRef.current = 'visitor'; setMode('visitor'); ref.current = sampleData(); setData(ref.current); },
      leaveSample() { modeRef.current = 'local'; setMode('local'); ref.current = readLocal(); setData(ref.current); },
      showExample() { ref.current = sampleData(); setData(ref.current); },
      replaceAll(next) { commit(next); },
      signOut() { void db?.auth.signOut({ scope: 'local' }); },
      retry() { setMode('loading'); void load(); },
    };
  }, [data, mode, toast, commit, send, say, hush, load]);

  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}
