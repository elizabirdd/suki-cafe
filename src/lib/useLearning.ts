import { useCallback, useEffect, useState } from 'react';
import { dojo, readLearning, type Learning } from './dojo';
import type { Mode } from './store';

export type LearningState = { status: 'off' | 'signed-out' | 'loading' | 'ready' | 'error'; data: Learning | null; refresh: () => void };

const SAMPLE: Learning = {
  streak: 5, today: 12, week: 84, minutes: 96, lastSeen: null,
  courses: [
    { id: 'db', code: 'DB201', title: 'Data Management', done: 21, of: 86, next: 'Keys that point to another table', examOn: null },
    { id: 'web', code: 'WEB113', title: 'Web Development', done: 34, of: 84, next: 'One form, two requests', examOn: null },
    { id: 'alg', code: 'ALG115', title: 'Algorithms', done: 9, of: 103, next: 'Watch the work grow', examOn: null },
  ],
};

export function useLearning(mode: Mode): LearningState {
  const [state, setState] = useState<Omit<LearningState, 'refresh'>>({ status: 'off', data: null });
  const [turn, setTurn] = useState(0);
  const refresh = useCallback(() => setTurn((t) => t + 1), []);
  useEffect(() => {
    if (mode === 'visitor') { setState({ status: 'ready', data: SAMPLE }); return; }
    if (!dojo || mode === 'loading' || mode === 'broken') { setState({ status: 'off', data: null }); return; }
    let live = true;
    void (async () => {
      const { data } = await dojo!.auth.getSession();
      if (!live) return;
      if (!data.session) { setState({ status: 'signed-out', data: null }); return; }
      setState((s) => ({ status: s.data && s.data !== SAMPLE ? s.status : 'loading', data: s.data === SAMPLE ? null : s.data }));
      try { const fresh = await readLearning(); if (live) setState({ status: 'ready', data: fresh }); } catch { if (live) setState((s) => (s.data ? s : { status: 'error', data: null })); }
    })();
    const back = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', back);
    return () => { live = false; document.removeEventListener('visibilitychange', back); };
  }, [mode, turn, refresh]);
  return { ...state, refresh };
}
