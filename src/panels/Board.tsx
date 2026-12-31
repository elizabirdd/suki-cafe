import { CalendarBlank, ChalkboardTeacher, Exam, Flag, NotePencil, Student, UsersThree, type Icon } from '@phosphor-icons/react';
import { useState } from 'react';
import { group, KIND_LABEL, type Kind, type Notice } from '../lib/board';
import { away, fmtDay, fmtTime, fromInput } from '../lib/dates';
import { useStore } from '../lib/store';
import type { CalendarState } from '../lib/calendar';
import { Check, Choice, Out, Text } from '../ui';

export const ICONS: Record<Kind, Icon> = { task: NotePencil, exam: Exam, presentation: ChalkboardTeacher, deadline: Flag, event: Student, club: UsersThree, calendar: CalendarBlank };

function Row({ n }: { n: Notice }) {
  const { patch, remove } = useStore();
  const I = ICONS[n.kind];
  return (
    <li className="notice">
      <I className="kind" size={26} aria-label={KIND_LABEL[n.kind]} />
      <div><b>{n.title}</b><span>{[n.from, n.place && !n.url && n.place].filter(Boolean).join(', ')}{n.url && <> <Out url={n.url}>{n.place || 'Open'}</Out></>}{n.source?.table === 'events' && <>{n.place && '. '}<button className="link" onClick={() => remove('events', n.source!.id)} aria-label={`Remove ${n.title}`}>Remove</button></>}</span></div>
      <time dateTime={n.when.toISOString()}><b>{fmtDay(n.when)}</b><span>{n.allDay ? 'All day' : fmtTime(n.when)}, {away(n.when)}</span></time>
      {n.canTick && n.source && <Check on={false} label={`${n.title} done`} onChange={() => patch(n.source!.table as 'tasks', n.source!.id, { done: true })} />}
    </li>
  );
}

export function Board({ list, calendar, openSettings }: { list: Notice[]; calendar: CalendarState; openSettings: () => void }) {
  const { add } = useStore();
  const [only, setOnly] = useState<Kind | null>(null);
  const [adding, setAdding] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [draft, setDraft] = useState({ title: '', at: '', place: '', kind: 'deadline' as 'deadline' | 'event' });
  const kinds = (Object.keys(KIND_LABEL) as Kind[]).filter((k) => list.some((n) => n.kind === k));
  const g = group(only ? list.filter((n) => n.kind === only) : list);
  const parts: [string, Notice[]][] = [['Late', g.late], ['Today', g.today], ['Next 7 days', g.week], ['Later', quiet ? [...g.later, ...g.quiet].sort((a, b) => +a.when - +b.when) : g.later]];
  const none = parts.every(([, l]) => !l.length) && !g.quiet.length;
  return (
    <>
      <header className="board-head">
        <h2>Coming up</h2>
        <button className="main" onClick={() => setAdding(!adding)}>{adding ? 'Close' : 'Add a date'}</button>
      </header>
      {adding && (
        <form className="form inline" onSubmit={(e) => {
          e.preventDefault();
          const at = fromInput(draft.at);
          if (!draft.title.trim() || !at) return;
          add('events', [{ title: draft.title.trim(), at, all_day: false, kind: draft.kind, place: draft.place.trim(), done: false }]);
          setDraft({ ...draft, title: '', at: '', place: '' }); setAdding(false);
        }}>
          <Choice label="What is it?" value={draft.kind} options={[['deadline', 'Deadline'], ['event', 'Event']]} onChange={(kind) => setDraft({ ...draft, kind })} />
          <div className="row"><Text label="Name" value={draft.title} onChange={(title) => setDraft({ ...draft, title })} required autoFocus /><Text label="When" type="datetime-local" value={draft.at} onChange={(at) => setDraft({ ...draft, at })} required /><Text label="Where" value={draft.place} onChange={(place) => setDraft({ ...draft, place })} /></div>
          <div className="form-foot"><button className="main">Put it on the board</button></div>
        </form>
      )}
      {kinds.length > 1 && <div className="legend" role="group" aria-label="Show only">{kinds.map((k) => { const I = ICONS[k]; return <button key={k} aria-pressed={only === k} onClick={() => setOnly(only === k ? null : k)}><I size={20} />{KIND_LABEL[k]}</button>; })}</div>}
      {calendar.status === 'error' && <p className="problem" role="alert">Apple Calendar: {calendar.error} <button className="link" onClick={calendar.refresh}>Try again</button></p>}
      {calendar.status === 'off' && <p className="board-note">Your Apple Calendar can show here too. <button className="link" onClick={openSettings}>Connect it</button></p>}
      {none && <div className="empty"><p>Nothing coming up. Enjoy the coffee.</p></div>}
      {parts.map(([name, items]) => items.length > 0 && <section key={name}><h3>{name}</h3><ul className="notices">{items.map((n) => <Row key={n.key} n={n} />)}</ul></section>)}
      {!quiet && g.quiet.length > 0 && <button className="quiet" onClick={() => setQuiet(true)}>Show {g.quiet.length} weekly items more than two weeks away</button>}
    </>
  );
}
