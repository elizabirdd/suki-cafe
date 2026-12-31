import { ArrowSquareOut, PencilSimple, Plus } from '@phosphor-icons/react';
import { useState } from 'react';
import { addDays, away, classDate, DAYS, fmtClock, fmtDay, fmtDue, fromInput, toInput, weekOf, weekStart } from '../lib/dates';
import { useStore } from '../lib/store';
import type { Module, Task } from '../lib/types';
import { Check, Field, Out, Text, webUrl } from '../ui';
import { ModuleForm } from './ModuleForm';

const CATEGORIES = ['Reading', 'Quiz', 'Assignment', 'Participation', 'Lab', 'Project', 'Exam', 'Other'];

function TaskForm({ task, moduleId, week, onDone }: { task?: Task; moduleId: string; week: number; onDone: () => void }) {
  const { add, patch, remove } = useStore();
  const [t, setT] = useState<Omit<Task, 'id'>>(task ?? { module_id: moduleId, week, title: '', due_at: null, place: '', url: '', graded: false, weight: null, category: 'Other', notes: '', done: false, routine: false });
  const set = (change: Partial<Task>) => setT({ ...t, ...change });
  return (
    <form className="form inline" onSubmit={(e) => {
      e.preventDefault();
      const row = { ...t, title: t.title.trim(), url: webUrl(t.url) };
      if (!row.title) return;
      if (task) patch('tasks', task.id, row); else add('tasks', [row]);
      onDone();
    }}>
      <div className="row"><Text label="What" value={t.title} onChange={(title) => set({ title })} required autoFocus /><Text label="Due" type="datetime-local" value={toInput(t.due_at)} onChange={(v) => set({ due_at: fromInput(v) })} /></div>
      <div className="row"><Text label="Where" value={t.place} onChange={(place) => set({ place })} placeholder="eLearn, in person…" /><Text label="Link" value={t.url} onChange={(url) => set({ url })} placeholder="https://" /></div>
      <div className="row">
        <Field label="Kind">{(id) => <select id={id} value={t.category} onChange={(e) => set({ category: e.target.value })}>{[...new Set([...CATEGORIES, t.category])].map((c) => <option key={c}>{c}</option>)}</select>}</Field>
        <Text label="Worth (%)" type="number" value={t.weight === null ? '' : String(t.weight)} onChange={(v) => set({ weight: v === '' ? null : Number(v) })} />
        <label className="mini"><input type="checkbox" className="tick" checked={t.graded} onChange={(e) => set({ graded: e.target.checked })} />Graded</label>
      </div>
      <Text label="Notes" value={t.notes} onChange={(notes) => set({ notes })} />
      <div className="form-foot">{task && <button type="button" className="quiet danger" onClick={() => { remove('tasks', task.id); onDone(); }}>Remove</button>}<button type="button" className="quiet" onClick={onDone}>Cancel</button><button className="main">{task ? 'Save' : 'Add'}</button></div>
    </form>
  );
}

export function TaskRow({ task, code }: { task: Task; code?: string }) {
  const { patch } = useStore();
  const [open, setOpen] = useState(false);
  if (open) return <li><TaskForm task={task} moduleId={task.module_id} week={task.week} onDone={() => setOpen(false)} /></li>;
  const late = !task.done && task.due_at && new Date(task.due_at) < new Date();
  return (
    <li className={`task ${task.done ? 'is-done' : ''}`}>
      <Check on={task.done} onChange={(done) => patch('tasks', task.id, { done })} label={`${task.title} done`} />
      <div className="task-main">
        <span className="task-title">{code && <b>{code}</b>}{task.title}</span>
        <span className="task-meta">
          <span className={late ? 'is-late' : ''}>{fmtDue(task.due_at)}</span>
          {task.place && <Out url={task.url}>{task.place}</Out>}
          {task.graded && <span>Graded</span>}
          {task.weight !== null && <span>{task.weight}%</span>}
          <span>{task.category}</span>
        </span>
        {task.notes && <span className="task-notes">{task.notes}</span>}
      </div>
      <button className="icon" onClick={() => setOpen(true)} aria-label={`Edit ${task.title}`}><PencilSimple /></button>
    </li>
  );
}

const byDue = (a: Task, b: Task) => (a.due_at ?? '9').localeCompare(b.due_at ?? '9') || a.title.localeCompare(b.title);

function Overview({ go }: { go: (id: string) => void }) {
  const { data } = useStore();
  const now = new Date();
  const { profile } = data;
  const week = weekOf(profile, now);
  const shown = Math.max(1, week);
  const start = weekStart(profile, shown);
  const due = data.tasks.filter((t) => t.week === shown).sort(byDue);
  const done = due.filter((t) => t.done).length;
  const days = [1, 2, 3, 4, 5, 6, 0].filter((d) => (d > 0 && d < 6) || data.modules.some((m) => m.day === d));
  const code = new Map(data.modules.map((m) => [m.id, m.code]));
  const undated = data.modules.filter((m) => m.day === null);
  return (
    <>
      <h2>{week === 0 ? `Term starts ${away(start)}` : week === profile.recess_week ? 'Recess week' : week > profile.term_weeks ? 'Exam weeks' : `Week ${week}`}<small>{fmtDay(start)} to {fmtDay(addDays(start, 6))}</small></h2>
      <div className="timetable" style={{ '--days': days.length } as React.CSSProperties}>
        {days.map((d) => {
          const date = addDays(start, (d + 6) % 7);
          const classes = data.modules.filter((m) => m.day === d).sort((a, b) => a.start.localeCompare(b.start));
          const isToday = date.toDateString() === now.toDateString();
          return (
            <section key={d} className={`${isToday ? 'is-today' : ''} ${classes.length ? '' : 'is-free'}`}>
              <h3>{DAYS[d].slice(0, 3)} <span>{date.getDate()}</span></h3>
              {classes.map((m) => <button key={m.id} onClick={() => go(m.id)}><b>{m.code}</b><span>{[fmtClock(m.start), fmtClock(m.end)].filter(Boolean).join(' to ')}</span>{m.venue && <span>{m.venue}</span>}</button>)}
            </section>
          );
        })}
      </div>
      {undated.length > 0 && <p className="hint">No class time yet: {undated.map((m, i) => <span key={m.id}>{i > 0 && ', '}<button className="link" onClick={() => go(m.id)}>{m.code}</button></span>)}</p>}
      <h3>{shown === week ? 'This week' : 'Week 1'}{due.length > 0 && <small>{done} of {due.length} done</small>}</h3>
      {due.length ? <ul className="tasks">{due.map((t) => <TaskRow key={t.id} task={t} code={code.get(t.module_id)} />)}</ul> : <p>Nothing on the list for this week.</p>}
    </>
  );
}

function ModulePage({ m, onEdit }: { m: Module; onEdit: () => void }) {
  const { data, patch } = useStore();
  const { profile } = data;
  const now = new Date();
  const current = weekOf(profile, now);
  const tasks = data.tasks.filter((t) => t.module_id === m.id);
  const lastWeek = Math.max(profile.term_weeks, ...tasks.map((t) => t.week), m.exam_at ? weekOf(profile, new Date(m.exam_at)) : 0);
  const [week, setWeek] = useState(Math.min(Math.max(current, 1), lastWeek));
  const [all, setAll] = useState(false);
  const [adding, setAdding] = useState(false);
  const weeks = Array.from({ length: lastWeek }, (_, i) => i + 1);
  const shown = all ? weeks.filter((w) => tasks.some((t) => t.week === w)) : [week];
  const big = [m.has_exam && { name: 'Exam', at: m.exam_at, where: m.exam_venue }, m.has_presentation && { name: 'Presentation', at: m.presentation_at, where: '' }].filter((x) => !!x);
  return (
    <div className="module">
      <header>
        <h2>{m.code}<small>{m.name}</small></h2>
        <p>{[m.section, m.day !== null && DAYS[m.day], [fmtClock(m.start), fmtClock(m.end)].filter(Boolean).join(' to '), m.venue].filter(Boolean).join(', ') || 'No class time yet'}</p>
        <div className="actions">{m.elearn_url && <Out url={m.elearn_url} className="main">Open eLearn <ArrowSquareOut /></Out>}<button className="quiet" onClick={onEdit}>Edit module</button></div>
      </header>

      <section className="weeks">
        <div className="weekbar" role="group" aria-label="Weeks">
          {weeks.map((w) => {
            const list = tasks.filter((t) => t.week === w);
            const state = !list.length ? '' : list.every((t) => t.done) ? 'is-done' : 'has-work';
            return <button key={w} className={`${state} ${w === current ? 'is-now' : ''}`} aria-pressed={!all && w === week} aria-label={`Week ${w}${w === current ? ', this week' : ''}${w === profile.recess_week ? ', recess' : ''}`} onClick={() => { setWeek(w); setAll(false); setAdding(false); }}>{w === profile.recess_week ? 'R' : w}</button>;
          })}
          <button className="all" aria-pressed={all} onClick={() => setAll(!all)}>All</button>
        </div>
        {shown.map((w) => {
          const date = classDate(profile, m, w);
          const list = tasks.filter((t) => t.week === w).sort(byDue);
          return (
            <section key={w} className="week">
              <h3>{w === profile.recess_week ? 'Recess week' : `Week ${w}`}<small>{date && w !== profile.recess_week && w <= profile.term_weeks ? `Class ${fmtDay(date)}` : `From ${fmtDay(weekStart(profile, w))}`}</small></h3>
              {!all && <input className="topic" aria-label={`Topic for week ${w}`} key={`${m.id}${w}`} defaultValue={m.topics[w] ?? ''} placeholder="What is this week about?" onBlur={(e) => { const v = e.target.value.trim(); if (v !== (m.topics[w] ?? '')) patch('modules', m.id, { topics: { ...m.topics, [w]: v } }); }} />}
              {all && m.topics[w] && <p>{m.topics[w]}</p>}
              {list.length > 0 && <ul className="tasks">{list.map((t) => <TaskRow key={t.id} task={t} />)}</ul>}
              {!all && (adding ? <TaskForm moduleId={m.id} week={w} onDone={() => setAdding(false)} /> : <button className="quiet" onClick={() => setAdding(true)}><Plus /> Add to week {w}</button>)}
            </section>
          );
        })}
      </section>

      <aside>
        {big.map((b) => <section key={b.name} className="bigday"><h3>{b.name}</h3>{b.at ? <p><b>{fmtDue(b.at)}</b><br />{away(new Date(b.at))}{b.where && `, ${b.where}`}</p> : <p>Date not out yet. <button className="link" onClick={onEdit}>Add it</button></p>}</section>)}
        {m.weights.length > 0 && <section><h3>How it is marked</h3><ul className="weights">{m.weights.map((w, i) => <li key={i} style={{ '--w': `${w.percent ?? 0}%` } as React.CSSProperties}><span>{w.label}</span><b>{w.percent ?? 0}%</b>{w.note && <em>{w.note}</em>}</li>)}</ul></section>}
        {m.contacts.length > 0 && <section><h3>People</h3><ul className="people">{m.contacts.map((c, i) => <li key={i}><b>{c.name}</b>{c.role && <span>{c.role}</span>}{c.email && <a href={`mailto:${c.email}`}>{c.email}</a>}{c.handle && <Out url={/^@\w+$/.test(c.handle) ? `https://t.me/${c.handle.slice(1)}` : ''}>{c.handle}</Out>}</li>)}</ul></section>}
        {m.links.length > 0 && <section><h3>Links</h3><ul className="people">{m.links.map((l, i) => <li key={i}><Out url={l.url}>{l.title}</Out></li>)}</ul></section>}
      </aside>
    </div>
  );
}

export function Menu({ sub, go }: { sub: string; go: (sub: string) => void }) {
  const { data } = useStore();
  const [editing, setEditing] = useState(false);
  const modules = [...data.modules].sort((a, b) => a.position - b.position || a.code.localeCompare(b.code));
  const m = modules.find((x) => x.id === sub);
  if (sub === 'new') return <ModuleForm onDone={(id) => go(id ?? '')} />;
  if (m && editing) return <ModuleForm module={m} onDone={(id) => { setEditing(false); if (!data.modules.some((x) => x.id === id)) go(''); }} />;
  return (
    <>
      <nav className="mods" aria-label="Modules">
        <button aria-current={!m || undefined} onClick={() => go('')}>This week</button>
        {modules.map((x) => <button key={x.id} aria-current={x === m || undefined} onClick={() => { setEditing(false); go(x.id); }}>{x.code}</button>)}
        <button className="add" onClick={() => go('new')}><Plus /> Module</button>
      </nav>
      {m ? <ModulePage key={m.id} m={m} onEdit={() => setEditing(true)} /> : modules.length ? <Overview go={go} /> : (
        <div className="empty"><h2>No modules yet</h2><p>Add your first one. It asks for the class time, whether there is an exam or a presentation, and what repeats every week, then fills in the whole term.</p><button className="main" onClick={() => go('new')}>Add a module</button></div>
      )}
    </>
  );
}
