import { Bone, BookOpenText, DoorOpen, GearSix, Key, NotePencil, Signpost, SquaresFour, Target, X, type Icon } from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { group, notices } from './lib/board';
import { useCalendar } from './lib/calendar';
import { away, DAYS, fmtClock, fmtDay, weekOf } from './lib/dates';
import { petState } from './lib/pet';
import { db, previewOnly, useStore } from './lib/store';
import { parseTheme, SPOTS, themeVars, type Spot, type Theme } from './lib/theme';
import { useLearning } from './lib/useLearning';
import { Board } from './panels/Board';
import { Learn } from './panels/Learn';
import { Links } from './panels/Links';
import { Menu } from './panels/Menu';
import { Notepad } from './panels/Notepad';
import { Overview } from './panels/Overview';
import { Pet } from './panels/Pet';
import { Settings } from './panels/Settings';
import { SignIn } from './panels/SignIn';
import { Welcome } from './panels/Welcome';
import { Scene3D } from './scene/Scene3D';
import { Stage } from './scene/Stage';
import { themeById } from './themes';
import { COATS } from './themes/shiba';

type View = Spot | 'settings' | 'signin' | 'tablet';
const ICON: Record<Spot, Icon> = { menu: BookOpenText, board: Signpost, notepad: NotePencil, links: Key, learn: Target, pet: Bone };
/** Short enough to fit six across a phone. */
const SHORT: Record<Spot, string> = { menu: 'Modules', board: 'Deadlines', notepad: 'Clubs', links: 'Sites', learn: 'Study', pet: 'Pet' };
const ORDER: Spot[] = ['menu', 'board', 'notepad', 'links', 'learn', 'pet'];
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** #/menu/abc → ['menu', 'abc']. The address keeps your place on reload, and Back closes a panel. */
function readHash(): { place: 'outside' | 'inside'; view: View | null; sub: string } {
  const [a = '', b = ''] = location.hash.replace(/^#\/?/, '').split('/');
  const view = ([...SPOTS, 'settings', 'signin', 'tablet'] as string[]).includes(a) ? (a as View) : null;
  return { place: view || a === 'counter' ? 'inside' : 'outside', view, sub: decodeURIComponent(b) };
}

export function App() {
  const { data, mode, toast, hush, leaveSample, retry } = useStore();
  const { profile } = data;
  const [route, setRoute] = useState(readHash);
  useEffect(() => { const on = () => setRoute(readHash()); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  const go = useCallback((view: View | 'counter' | '', sub = '') => { location.hash = view ? `/${view}${sub ? `/${encodeURIComponent(sub)}` : ''}` : '/'; }, []);

  const theme = useMemo<Theme>(() => {
    if (profile.theme_id === 'custom' && profile.custom_theme) {
      const r = parseTheme(JSON.stringify(profile.custom_theme));
      if ('theme' in r) return r.theme;
    }
    return themeById(profile.theme_id);
  }, [profile.theme_id, profile.custom_theme]);
  const vars = useMemo(() => ({ ...themeVars(theme), ...(COATS[profile.pet_coat] ?? COATS.red).vars }), [theme, profile.pet_coat]);
  useEffect(() => {
    for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k === 'colorScheme' ? 'color-scheme' : k, v);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme.colors.paper);
  }, [vars, theme]);

  const calendar = useCalendar(mode === 'visitor' ? '' : profile.calendar_url);
  const learning = useLearning(mode);
  const list = useMemo(() => notices(data, calendar.items), [data, calendar.items]);
  const pet = petState(data);
  const week = weekOf(profile, new Date());

  const { fill, tags } = useMemo(() => {
    const g = group(list);
    const soon = [...g.today, ...g.week, ...g.later].slice(0, 3);
    const mods = [...data.modules].sort((a, b) => a.position - b.position);
    const sites = [...data.links].sort((a, b) => a.position - b.position).map((l) => l.title);
    const fill: Record<string, string> = {};
    soon.forEach((n, i) => { fill[`next${i + 1}`] = clip(n.from && n.kind === 'task' ? `${n.from} ${n.title}` : n.title, 23); fill[`when${i + 1}`] = `${fmtDay(n.when)}, ${away(n.when)}`; });
    if (!soon.length) fill.next1 = 'Nothing due';
    mods.slice(0, 7).forEach((m, i) => { fill[`mod${i + 1}`] = clip(m.code, 12); fill[`modname${i + 1}`] = m.name; if (m.day !== null) fill[`modwhen${i + 1}`] = `${DAYS[m.day].slice(0, 3)} ${fmtClock(m.start)}`; });
    if (!mods.length) fill.mod1 = 'Add yours';
    [...sites, ...mods.map((m) => m.code)].slice(0, 5).forEach((s, i) => { fill[`link${i + 1}`] = clip(s, 9); });
    data.jots.filter((j) => !j.done).slice(0, 5).forEach((j, i) => { fill[`jot${i + 1}`] = clip(j.text, 22); });
    const open = data.jots.filter((j) => !j.done).length;
    const now = g.late.length ? { text: `${g.late.length} late`, alert: true } : g.today.length ? { text: `${g.today.length} today` } : undefined;
    const tags: Partial<Record<Spot, { text: string; alert?: boolean }>> = {
      board: now, notepad: open ? { text: `${open} to do` } : undefined,
      menu: week >= 1 && week <= profile.term_weeks ? { text: week === profile.recess_week ? 'Recess' : `Week ${week}` } : undefined,
      pet: pet.mood === 'dirty' ? { text: 'Needs a wash', alert: true } : pet.days !== null ? { text: 'Clean' } : undefined,
      learn: learning.data?.streak ? { text: `${learning.data.streak} day streak` } : undefined,
    };
    return { fill, tags };
  }, [list, data, week, profile.term_weeks, profile.recess_week, pet.mood, pet.days, learning.data]);

  const courses = learning.data?.courses ?? [];
  const learnState = courses.length && courses.every((c) => c.done >= c.of) ? 'done' : courses.some((c) => c.done > 0) ? 'started' : 'none';
  const needsWelcome = !profile.onboarded && (mode === 'local' || mode === 'owner');
  const place = route.view || route.place === 'inside' || (profile.skip_outside && !location.hash) ? 'inside' : 'outside';
  const view = needsWelcome ? null : route.view;
  useEffect(() => { if (view === 'signin' && mode === 'owner') go('counter'); }, [view, mode, go]);

  const sheet = useRef<HTMLDivElement>(null);
  useEffect(() => { sheet.current?.scrollTo(0, 0); }, [route.sub]);

  // Close with Escape, and give focus back to the object that was opened.
  const before = useRef<View | null>(null);
  useEffect(() => {
    if (view) { if (before.current !== view) { sheet.current?.focus(); sheet.current?.scrollTo(0, 0); } }
    else if (before.current) document.querySelector<HTMLElement>(`.spot.${before.current}, .spot.${before.current}-spot`)?.focus();
    before.current = view;
    if (!view) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) go('counter'); };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [view, go]);

  if (mode === 'loading') return <div className="wait" role="status">Opening the café…</div>;
  if (mode === 'broken') return <div className="wait"><h1>The café could not reach its database</h1><p>Nothing is lost. Check your connection, or whether the Supabase project is paused.</p><button className="main" onClick={retry}>Try again</button></div>;

  const Scene = theme.scene === '3d' ? Scene3D : Stage;
  return (
    <>
      <Scene theme={theme} place={place} vars={vars} fill={fill} tags={tags} pet={pet.mood} learn={learnState} quiet={!!view || needsWelcome} onDoor={() => go('counter')} onSpot={(s) => go(s)} />
      {!needsWelcome && !view && (
        <div className="corner">
          {mode === 'visitor' && <p>Sample data{previewOnly ? ' preview' : <>. {db ? <button className="link" onClick={() => go('signin')}>Sign in</button> : <button className="link" onClick={leaveSample}>Set up mine</button>}</>}</p>}
          {place === 'inside' && !profile.skip_outside && <button className="round" onClick={() => go('')} aria-label="Step outside"><DoorOpen size={22} /></button>}
          {place === 'inside' && theme.scene !== '3d' && <button className="round" onClick={() => go('tablet')} aria-label="Overview"><SquaresFour size={22} /></button>}
          <button className="round" onClick={() => go('settings')} aria-label="Settings"><GearSix size={22} /></button>
        </div>
      )}
      {needsWelcome && <Welcome onDone={() => go('counter')} />}
      {view === 'tablet' && (
        <div className="veil" onClick={(e) => { if (e.target === e.currentTarget) go('counter'); }}>
          <div className="tablet" role="dialog" aria-modal="true" aria-label="Overview" tabIndex={-1} ref={sheet}><Overview theme={theme} list={list} learning={learning} go={go} back={() => go('counter')} /></div>
        </div>
      )}
      {view && view !== 'tablet' && (
        <div className="veil" onClick={(e) => { if (e.target === e.currentTarget) go('counter'); }}>
          <div className={`sheet view-${view}`} role="dialog" aria-modal="true" aria-label={view === 'settings' ? 'Settings' : view === 'signin' ? 'Sign in' : theme.words[view]} tabIndex={-1} ref={sheet}>
            <nav className="bar" aria-label="Café">
              {ORDER.map((s) => { const I = ICON[s]; return <button key={s} aria-current={view === s ? 'page' : undefined} onClick={() => go(s)}><I size={22} /><span>{SHORT[s]}</span></button>; })}
            </nav>
            <button className="round close" onClick={() => go('counter')} aria-label="Back to the counter"><X size={20} /></button>
            <div className="body" key={view}>
              {view === 'menu' && <Menu sub={route.sub} go={(s) => go('menu', s)} />}
              {view === 'board' && <Board list={list} calendar={calendar} openSettings={() => go('settings')} />}
              {view === 'notepad' && <Notepad sub={route.sub} go={(s) => go('notepad', s)} openSettings={() => go('settings')} />}
              {view === 'links' && <Links go={(id) => go('menu', id)} />}
              {view === 'learn' && <Learn learning={learning} openSettings={() => go('settings')} />}
              {view === 'pet' && <Pet theme={theme} openSettings={() => go('settings')} />}
              {view === 'settings' && <Settings calendar={calendar} onSignIn={() => go('signin')} />}
              {view === 'signin' && db && <SignIn onDone={() => go('counter')} />}
            </div>
          </div>
        </div>
      )}
      {toast && <div className="toast" role="status" key={toast.id}>{toast.text}{toast.undo && <button onClick={() => { const { undo } = toast; hush(); undo!(); }}>Undo</button>}</div>}
    </>
  );
}
