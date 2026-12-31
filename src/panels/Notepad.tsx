import { useState } from 'react';
import { away, fmtDue, fromInput, toInput } from '../lib/dates';
import { parseDump } from '../lib/dump';
import { useStore } from '../lib/store';
import type { Jot } from '../lib/types';
import { Check, Out, Text } from '../ui';

function JotRow({ j }: { j: Jot }) {
  const { patch, remove } = useStore();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(j.text);
  const [due, setDue] = useState(toInput(j.due_at));
  if (open) return (
    <li><form className="form inline" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; patch('jots', j.id, { text: text.trim(), due_at: fromInput(due) }); setOpen(false); }}>
      <div className="row"><Text label="To do" value={text} onChange={setText} required autoFocus /><Text label="Due" type="datetime-local" value={due} onChange={setDue} /></div>
      <div className="form-foot"><button type="button" className="quiet danger" onClick={() => remove('jots', j.id)}>Remove</button><button type="button" className="quiet" onClick={() => setOpen(false)}>Cancel</button><button className="main">Save</button></div>
    </form></li>
  );
  return (
    <li className={j.done ? 'is-done' : ''}>
      <Check on={j.done} onChange={(done) => patch('jots', j.id, { done })} label={`${j.text} done`} />
      <button className="jot" onClick={() => setOpen(true)} aria-label={`Edit ${j.text}`}>{j.text}{j.due_at && <small className={!j.done && new Date(j.due_at) < new Date() ? 'is-late' : ''}>{fmtDue(j.due_at)}, {away(new Date(j.due_at))}</small>}</button>
    </li>
  );
}

export function Notepad({ sub, go, openSettings }: { sub: string; go: (sub: string) => void; openSettings: () => void }) {
  const { data, add, say, remove } = useStore();
  const { clubs } = data.profile;
  const club = clubs.find((c) => c.id === sub) ?? clubs[0];
  const [dumps, setDumps] = useState<Record<string, string>>({});
  if (!club) return <div className="empty"><h2>No clubs yet</h2><p>Add a club and it gets its own tab here.</p><button className="main" onClick={openSettings}>Add a club</button></div>;
  const raw = dumps[club.id] ?? '';
  const found = parseDump(raw);
  const mine = data.jots.filter((j) => j.club_id === club.id);
  const open = mine.filter((j) => !j.done).sort((a, b) => (a.due_at ?? '9').localeCompare(b.due_at ?? '9') || a.created_at.localeCompare(b.created_at));
  const done = mine.filter((j) => j.done).sort((a, b) => b.created_at.localeCompare(a.created_at));

  function sort() {
    const now = Date.now();
    const made = add('jots', found.map((f, i) => ({ club_id: club.id, text: f.text, due_at: f.due_at, done: false, source: i === 0 ? raw.slice(0, 5000) : '', created_at: new Date(now + i).toISOString() })));
    setDumps({ ...dumps, [club.id]: '' });
    say(`Added ${made.length} ${made.length === 1 ? 'thing' : 'things'} to do.`, () => { made.forEach((j) => remove('jots', j.id)); setDumps((d) => ({ ...d, [club.id]: raw })); say('Put back in the box.'); });
  }

  return (
    <>
      <nav className="clubs" aria-label="Clubs">{clubs.map((c) => <button key={c.id} aria-current={c === club || undefined} onClick={() => go(c.id)}>{c.name}</button>)}</nav>
      <div className="page">
        <header><h2>{club.name}</h2>{club.role && <p>{club.role}</p>}{club.links.length > 0 && <p className="club-links">{club.links.map((l, i) => <Out key={i} url={l.url}>{l.title}</Out>)}</p>}</header>
        <div className="dump">
          <label htmlFor="dump">Dump everything here</label>
          <textarea id="dump" rows={5} value={raw} onChange={(e) => setDumps({ ...dumps, [club.id]: e.target.value })} placeholder={'e.g. need to email the sponsor by friday, then book the room. Also ask Wei about the deck next Tuesday'} />
          {found.length > 0 && <div className="found"><p>This becomes:</p><ul>{found.map((f, i) => <li key={i}>{f.text}{f.due_at && <small>{fmtDue(f.due_at)}</small>}</li>)}</ul></div>}
          <button className="main" disabled={!found.length} onClick={sort}>{found.length ? `Add ${found.length} to the list` : 'Add to the list'}</button>
        </div>
        <h3>To do</h3>
        {open.length ? <ul className="jots">{open.map((j) => <JotRow key={j.id} j={j} />)}</ul> : <p>All clear.</p>}
        {done.length > 0 && <details><summary>Done ({done.length})</summary><ul className="jots">{done.map((j) => <JotRow key={j.id} j={j} />)}</ul></details>}
      </div>
    </>
  );
}
