import { ArrowRight, Bell, Bone, BookOpenText, CalendarBlank, CaretLeft, CaretRight, Check, Exam, Flag, GearSix, Key, NotePencil, Presentation, Signpost, Sparkle, SquaresFour, Target, UsersThree, type Icon } from '@phosphor-icons/react';
import { useState, type CSSProperties } from 'react';
import { group, type Kind, type Notice } from '../lib/board';
import { addDays, away, DAYS, daysBetween, fmtClock, fmtDay, fmtTime, startOfDay, weekOf, weekStart } from '../lib/dates';
import { petState } from '../lib/pet';
import { useStore } from '../lib/store';
import { cleanArt, type Theme } from '../lib/theme';
import type { LearningState } from '../lib/useLearning';
import { petPicture, sitesPicture, wallPicture } from '../scene/Scene3D';
import { Stink } from '../scene/Stink';
import './overview.css';

type Place = 'menu' | 'board' | 'notepad' | 'links' | 'learn' | 'pet' | 'settings';
const NAV: [Place, Icon, string][] = [['menu', BookOpenText, 'Modules'], ['board', Signpost, 'Deadlines'], ['notepad', NotePencil, 'Extracurriculars'], ['links', Key, 'My sites'], ['learn', Target, 'Study progress'], ['pet', Bone, 'Grooming'], ['settings', GearSix, 'Settings']];
const KIND: Record<Kind, Icon> = { task: BookOpenText, exam: Exam, presentation: Presentation, deadline: Flag, event: CalendarBlank, club: UsersThree, calendar: CalendarBlank };
const RING = ['var(--teal)', 'var(--lime)', 'var(--mauve)'];
const FROM = 8, TO = 20; // the hours the week shows
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const hour = (t: string) => { const [h, m] = t.split(':').map(Number); return h + (m || 0) / 60; };

/** What opens on the café's order tablet: the whole app at a glance. Every card leads to the real thing. */
export function Overview({ theme, list, learning, go, back }: { theme: Theme; list: Notice[]; learning: LearningState; go: (to: Place, sub?: string) => void; back: () => void }) {
  const { data, patch, mode, showExample } = useStore();
  const { profile } = data;
  const now = new Date(), week = weekOf(profile, now), pet = petState(data), modules = [...data.modules].sort((a, b) => a.position - b.position);
  const [shown, setShown] = useState(Math.max(1, week));
  const name = profile.pet_name || 'Your pet', greet = now.getHours() < 12 ? 'Good morning' : now.getHours() < 18 ? 'Good afternoon' : 'Good evening';

  const rings = modules.slice(0, 3).map((m) => { const t = data.tasks.filter((x) => x.module_id === m.id), done = t.filter((x) => x.done).length; return { m, done: t.length ? done / t.length : 0 }; });
  const g = group(list), coming = [...g.late, ...g.today, ...g.week, ...g.later];
  const thisWeek = data.tasks.filter((t) => t.week === Math.max(1, week)), finished = thisWeek.filter((t) => t.done), share = thisWeek.length ? Math.round((finished.length / thisWeek.length) * 100) : null;
  const code = new Map(modules.map((m) => [m.id, m.code]));
  const ticked = [...finished].sort((a, b) => (b.due_at ?? '').localeCompare(a.due_at ?? '')).slice(0, 1);

  const start = weekStart(profile, shown), days = Array.from({ length: 7 }, (_, i) => addDays(start, i)), recess = shown === profile.recess_week;
  const extras = list.filter((n) => n.kind !== 'task' && n.kind !== 'club' && !n.allDay);
  const place = (from: number, to: number): CSSProperties => { const a = Math.min(Math.max(from, FROM), TO - 1.5), b = Math.min(Math.max(to, a + 1.5), TO); return { top: `${((a - FROM) / (TO - FROM)) * 100}%`, height: `${((b - a) / (TO - FROM)) * 100}%` }; };

  const exam = list.find((n) => n.kind === 'exam'), left = exam ? daysBetween(now, exam.when) : null;
  const along = Math.min(1, Math.max(0, daysBetween(weekStart(profile, 1), now) / (profile.term_weeks * 7)));
  const open = data.jots.filter((j) => !j.done), wash = pet.dueOn ? daysBetween(startOfDay(now), pet.dueOn) : null, l = learning.data;
  const tick = (n: Notice) => { if (n.source && n.canTick) patch(n.source.table as 'tasks', n.source.id, { done: true }); };

  return (
    <div className="pad">
      <nav className="pad-side" aria-label="Café">
        <p className="pad-name">Semester Café</p>
        <ul><li><button aria-current="page"><SquaresFour weight="fill" />Overview</button></li>{NAV.map(([to, I, text]) => <li key={to}><button onClick={() => go(to)}><I weight="fill" />{text}</button></li>)}</ul>
        <div className="pad-glow">
          <Sparkle weight="fill" /><p>{modules.length ? 'Turn a messy message into a checklist' : 'Let Claude build your semester tracker'}</p>
          <button className="pill dark" onClick={() => go(modules.length ? 'notepad' : 'menu')}>Try it <CaretRight weight="bold" /></button>
        </div>
        <p className="pad-term"><b>{profile.term_name || 'This term'}</b><span>{week < 1 ? `Starts ${away(weekStart(profile, 1))}` : week > profile.term_weeks ? 'Exam weeks' : `Week ${week} of ${profile.term_weeks}`}</span></p>
      </nav>

      <div className="pad-main">
        <header><div><h1>{greet}</h1><button className="pad-back" onClick={back}>Back to the counter <CaretRight weight="bold" /></button></div>
          <button className="square" onClick={() => go('board')} aria-label={`Deadlines, ${g.late.length + g.today.length} late or due today`}><Bell weight="fill" />{g.late.length + g.today.length > 0 && <i>{g.late.length + g.today.length}</i>}</button>
        </header>

        <button className="card hero" onClick={() => go('pet')} style={{ backgroundImage: `url(${wallPicture})` }}>
          {profile.pet_photo ? <img className="is-photo" src={profile.pet_photo} alt="" /> : theme.scene === '3d' ? <img src={petPicture(pet.mood === 'dirty')} alt="" /> : <span className="art" dangerouslySetInnerHTML={{ __html: cleanArt(theme.inside.objects.pet.art, 'ov-') }} />}
          {pet.mood === 'dirty' && <Stink front={!!profile.pet_photo || theme.scene !== '3d'} />}
          <span className="glass"><b>{name}</b><span>{pet.mood === 'dirty' ? `Due a wash, ${pet.days} days` : pet.mood === 'clean' ? 'Fresh and clean' : 'Add the last wash'}</span></span>
        </button>

        <section className="card rings">
          <h2><button onClick={() => go('menu')}>Module work done</button></h2>
          <div className="dial">
            <svg viewBox="0 0 200 200" aria-hidden="true">{RING.map((c, i) => { const r = 92 - i * 14, len = 2 * Math.PI * r, d = rings[i]?.done ?? 0; return <g key={c} fill="none" strokeWidth="9" stroke={c} transform="rotate(-90 100 100)"><circle cx="100" cy="100" r={r} opacity=".22" />{d > 0 && <circle cx="100" cy="100" r={r} strokeDasharray={`${len * d} ${len}`} strokeLinecap="round" />}</g>; })}</svg>
            <p><b>{modules.length ? Math.round((data.tasks.filter((t) => t.done).length / Math.max(1, data.tasks.length)) * 100) : 0}%</b><span>of the term</span></p>
          </div>
          {rings.length ? <ul>{rings.map(({ m, done }, i) => <li key={m.id}><button onClick={() => go('menu', m.id)}><i style={{ background: RING[i] }} /><b>{Math.round(done * 100)}%</b><span>{m.code}</span></button></li>)}</ul> : <div className="no-mods"><button className="pill dark" onClick={() => go('menu')}>Add your modules <CaretRight weight="bold" /></button>{mode === 'visitor' && <button className="fill-in" onClick={showExample}>See it filled in</button>}</div>}
        </section>

        <section className="card due">
          <header><h2><button onClick={() => go('board')}>Deadlines</button></h2>{share !== null && <p><b>{share}%</b></p>}</header>
          {share !== null && <div className="bar-wrap"><div className="grad" style={{ '--at': `${share}%` } as CSSProperties} /><p><span>This week's work</span><span>{finished.length} of {thisWeek.length} done</span></p></div>}
          <ul>
            {ticked.map((t) => <li key={t.id} className="is-done"><span className="thumb"><BookOpenText /></span><div><b>{code.get(t.module_id)} {t.title}</b><span>Done</span></div><button className="tickoff" aria-pressed="true" aria-label={`Mark ${t.title} as not done`} onClick={() => patch('tasks', t.id, { done: false })}><Check weight="bold" /></button></li>)}
            {coming.slice(0, 7).map((n) => { const I = KIND[n.kind], late = g.late.includes(n); return (
              <li key={n.key}><span className={`thumb is-${n.kind}`}><I /></span><div><b>{n.kind === 'task' ? `${n.from} ${n.title}` : n.title}</b><span className={late ? 'late' : ''}>{late ? `Late, ${away(n.when)}` : `${fmtDay(n.when)}${n.allDay ? '' : `  |  ${fmtTime(n.when)}`}`}</span></div>
                {n.canTick && n.source ? <button className="tickoff" aria-pressed="false" aria-label={`Mark ${n.title} as done`} onClick={() => tick(n)} /> : <small>{away(n.when)}</small>}</li>); })}
            {!coming.length && <li className="none">Nothing due. Enjoy it.</li>}
          </ul>
        </section>

        <section className="card wk">
          <header><button className="pill" disabled={shown <= 1} onClick={() => setShown(shown - 1)}><CaretLeft weight="bold" /> Week {Math.max(1, shown - 1)}</button><h2>{recess ? 'Recess week' : `Week ${shown}`}<small>{fmtDay(start)} to {fmtDay(days[6])}</small></h2><button className="pill" onClick={() => setShown(shown + 1)}>Week {shown + 1} <CaretRight weight="bold" /></button></header>
          <div className="grid7">
            <div className="hours" aria-hidden="true">{[8, 11, 14, 17, 20].map((h) => <span key={h} style={{ top: `${((h - FROM) / (TO - FROM)) * 100}%` }}>{h > 12 ? h - 12 : h} {h < 12 ? 'am' : 'pm'}</span>)}</div>
            {days.map((d) => { const wd = d.getDay(), same = (x: Date) => x.toDateString() === d.toDateString(); return (
              <div key={wd} className={`day ${same(now) ? 'is-today' : ''}`}><h3><span>{DAYS[wd].slice(0, 3)}</span> {d.getDate()}</h3><div>
                {!recess && shown <= profile.term_weeks && modules.filter((m) => m.day === wd && m.start).map((m) => <button key={m.id} className="slot" style={place(hour(m.start), m.end ? hour(m.end) : hour(m.start) + 2)} onClick={() => go('menu', m.id)}><b>{m.code}</b><span>{fmtClock(m.start)}</span></button>)}
                {extras.filter((n) => same(n.when)).map((n) => { const s = n.when.getHours() + n.when.getMinutes() / 60; return <button key={n.key} className="slot light" style={place(s, s + 2)} onClick={() => go('board')}><b>{n.title}</b><span>{fmtTime(n.when)}</span></button>; })}
              </div></div>); })}
          </div>
        </section>

        <button className="card stat" onClick={() => (exam?.source ? go('menu', exam.source.id) : go('menu'))}>
          <b>{left ?? Math.max(0, profile.term_weeks - Math.max(0, week))}</b><span>{left !== null ? `${left === 1 ? 'day' : 'days'} to ${exam!.title}` : 'teaching weeks left'}</span><small>{exam ? fmtDay(exam.when) : 'No exam date added yet'}</small>
          <span className="term"><span className="grad" style={{ '--at': `${along * 100}%` } as CSSProperties} /><span><i>Week 1</i><i>Week {profile.term_weeks}</i></span></span>
        </button>
        <button className="card stat sand" onClick={() => go('notepad')}><b>{open.length}</b><span>extracurricular {open.length === 1 ? 'to-do' : 'to-dos'}</span><small>{profile.clubs.length ? plural(profile.clubs.length, 'club') : 'No clubs yet'}</small><span className="pill">View all</span></button>
        <button className="card stat stone" onClick={() => go('learn')}><b>{l ? l.streak : '–'}</b><span>{l ? 'day study streak' : 'Study progress'}</span><small>{l ? `${plural(l.week, 'card')} in 7 days` : 'Connect your learning app'}</small><span className="pill">View all</span></button>
        <button className="card stat glow" onClick={() => go('pet')}><Sparkle weight="fill" /><b>{wash === null ? '–' : Math.abs(wash)}</b><span>{wash === null ? 'No wash added yet' : wash < 0 ? `${wash === -1 ? 'day' : 'days'} past wash day` : `${wash === 1 ? 'day' : 'days'} to next wash`}</span><small>Grooming</small></button>
        <button className="card stat spot-sites" onClick={() => go('links')} style={{ backgroundImage: `url(${sitesPicture})` }}><span className="glass">My sites{data.links.length ? ` (${data.links.length})` : ''} <ArrowRight weight="bold" /></span></button>
      </div>
    </div>
  );
}
