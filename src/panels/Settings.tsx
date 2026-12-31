import { useState } from 'react';
import { readCalendarUrl, type CalendarState } from '../lib/calendar';
import { fmtTime } from '../lib/dates';
import { dojo } from '../lib/dojo';
import { db, sharesDojo, useStore } from '../lib/store';
import type { Club, Data, Profile } from '../lib/types';
import { COATS } from '../themes/shiba';
import { Choice, Field, keepPairs, PairList, Text, webUrl } from '../ui';
import { shrink } from './Pet';
import { ThemePicker } from './ThemePicker';

export function TermFields({ p, set }: { p: Profile; set: (c: Partial<Profile>) => void }) {
  return <>
    <Text label="Name of the term" value={p.term_name} onChange={(term_name) => set({ term_name })} placeholder="AY26/27 Term 2" />
    <div className="row">
      <Text label="Monday of week 1" type="date" value={p.term_start} onChange={(v) => v && set({ term_start: v })} required />
      <Text label="Weeks" type="number" min="1" max="30" value={String(p.term_weeks)} onChange={(v) => { const n = Math.round(Number(v)); if (n >= 1 && n <= 30) set({ term_weeks: n }); }} />
      <Field label="Recess week">{(id) => <select id={id} value={p.recess_week ?? ''} onChange={(e) => set({ recess_week: e.target.value ? Number(e.target.value) : null })}><option value="">None</option>{Array.from({ length: p.term_weeks }, (_, i) => <option key={i} value={i + 1}>Week {i + 1}</option>)}</select>}</Field>
    </div>
  </>;
}

export function PetFields({ p, set }: { p: Profile; set: (c: Partial<Profile>) => void }) {
  const [problem, setProblem] = useState('');
  return <>
    <Text label="Pet's name" value={p.pet_name} onChange={(pet_name) => set({ pet_name })} />
    <Choice label="Coat" value={p.pet_coat} options={Object.entries(COATS).map(([k, c]) => [k, c.name])} onChange={(pet_coat) => set({ pet_coat })} />
    <div className="photo">{p.pet_photo && <img src={p.pet_photo} alt="" />}
      <label className="quiet filepick">{p.pet_photo ? 'Change photo' : 'Add a photo'}<input type="file" accept="image/*" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { set({ pet_photo: await shrink(f) }); setProblem(''); } catch { setProblem('That picture could not be opened. Try a JPG or PNG.'); } }} /></label>
      {p.pet_photo && <button type="button" className="quiet" onClick={() => set({ pet_photo: '' })}>Remove photo</button>}</div>
    {problem && <p className="problem" role="alert">{problem}</p>}
  </>;
}

export function ClubFields({ clubs, onChange }: { clubs: Club[]; onChange: (c: Club[]) => void }) {
  const edit = (i: number, change: Partial<Club>) => onChange(clubs.map((c, j) => (i === j ? { ...c, ...change } : c)));
  return <>
    {clubs.map((c, i) => <fieldset className="club" key={c.id}><legend>{c.name || 'New club'}</legend>
      <div className="row"><Text label="Club" value={c.name} onChange={(name) => edit(i, { name })} /><Text label="Your role" value={c.role} onChange={(role) => edit(i, { role })} /></div>
      <PairList value={c.links} onChange={(links) => edit(i, { links })} what="link" />
      <button type="button" className="quiet danger" onClick={() => onChange(clubs.filter((_, j) => j !== i))}>Remove club</button>
    </fieldset>)}
    <button type="button" className="quiet" onClick={() => onChange([...clubs, { id: crypto.randomUUID(), name: '', role: '', links: [] }])}>Add a club</button>
  </>;
}

function CalendarField({ calendar }: { calendar: CalendarState }) {
  const { data, setProfile, mode } = useStore();
  const [url, setUrl] = useState(data.profile.calendar_url);
  const [state, setState] = useState('');
  const [busy, setBusy] = useState(false);
  if (mode === 'visitor') return <p>Sign in to connect a calendar.</p>;
  return (
    <form className="form" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setState('');
      try { if (url.trim()) { const items = await readCalendarUrl(url.trim()); setState(`Connected. ${items.length} coming up in the next few months.`); } else setState('Disconnected.'); setProfile({ calendar_url: url.trim() }); }
      catch (error) { setState((error as Error).message); }
      setBusy(false);
    }}>
      <details open={!data.profile.calendar_url}><summary>How to get the link</summary><ol>
        <li>On your iPhone, open Calendar and tap Calendars at the bottom. On a Mac, look at the list on the left.</li>
        <li>Tap the ⓘ beside the calendar you want (on a Mac, right-click it and choose Sharing Settings).</li>
        <li>Turn on Public Calendar, then copy the link and paste it here.</li>
      </ol><p>Anyone who has that link can read that calendar, so share one with only the things you want on the board. It has to be an iCloud calendar.</p></details>
      <Text label="Calendar link" value={url} onChange={setUrl} placeholder="webcal://p01-caldav.icloud.com/published/…" />
      <div className="form-foot">{calendar.at && <span className="hint">Last read at {fmtTime(calendar.at)}</span>}<button className="main" disabled={busy || (!url.trim() && !data.profile.calendar_url)}>{busy ? 'Checking…' : url.trim() ? 'Connect' : 'Disconnect'}</button></div>
      {state && <p role="status">{state}</p>}
    </form>
  );
}

export function Settings({ calendar, onSignIn }: { calendar: CalendarState; onSignIn: () => void }) {
  const { data, mode, setProfile, signOut, replaceAll, say } = useStore();
  const p = data.profile;
  const [draft, setDraft] = useState(p);
  const set = (c: Partial<Profile>) => setDraft((d) => ({ ...d, ...c }));
  const keep = (keys: (keyof Profile)[], change: Partial<Profile> = {}) => (e: React.FormEvent) => {
    e.preventDefault();
    setProfile({ ...Object.fromEntries(keys.map((k) => [k, draft[k]])), ...change }); say('Saved.');
  };
  return (
    <div className="settings">
      <h2>Settings</h2>
      <section><h3>Theme</h3><ThemePicker /></section>
      <section><h3>Apple Calendar</h3><CalendarField calendar={calendar} /></section>
      <section><h3>Term</h3><form className="form" onSubmit={keep(['term_name', 'term_start', 'term_weeks', 'recess_week'])}><TermFields p={draft} set={set} /><p className="hint">Changing week 1 moves the week labels. Deadlines you already added keep their dates.</p><div className="form-foot"><button className="main">Save term</button></div></form></section>
      <section><h3>Pet</h3><form className="form" onSubmit={keep(['pet_name', 'pet_photo', 'pet_coat', 'care_days'])}><PetFields p={draft} set={set} /><Text label="Days before a wash is due" type="number" min="1" max="365" value={String(draft.care_days)} onChange={(v) => { const n = Math.round(Number(v)); if (n >= 1 && n <= 365) set({ care_days: n }); }} /><div className="form-foot"><button className="main">Save pet</button></div></form></section>
      <section><h3>Clubs</h3><form className="form" onSubmit={keep([], { clubs: draft.clubs.filter((c) => c.name.trim()).map((c) => ({ ...c, links: keepPairs(c.links) })) })}><ClubFields clubs={draft.clubs} onChange={(clubs) => set({ clubs })} /><div className="form-foot"><button className="main">Save clubs</button></div></form></section>
      <section><h3>Opening</h3><label className="mini"><input type="checkbox" className="tick" checked={p.skip_outside} onChange={(e) => setProfile({ skip_outside: e.target.checked })} />Go straight to the counter</label></section>
      {!dojo && <section><h3>Learning app</h3><form className="form" onSubmit={keep([], { learn_url: webUrl(draft.learn_url) })}><Text label="Link" value={draft.learn_url} onChange={(learn_url) => set({ learn_url })} placeholder="https://" /><div className="form-foot"><button className="main">Save link</button></div></form></section>}
      <section><h3>Your data</h3>
        {mode === 'local' && <><p>Saved in this browser only. Download a copy now and then.</p><div className="actions">
          <button className="quiet" onClick={() => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })); a.download = 'semester-cafe-backup.json'; a.click(); URL.revokeObjectURL(a.href); }}>Download a copy</button>
          <label className="quiet filepick">Restore a copy<input type="file" accept=".json" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { const next = JSON.parse(await f.text()) as Data; if (!next.profile || !Array.isArray(next.modules)) throw new Error(); const before = data; replaceAll(next); say('Copy restored.', () => replaceAll(before)); } catch { say('That file is not a café copy.'); } }} /></label></div></>}
        {mode === 'visitor' && <p>You are looking at sample data. {db && <button className="link" onClick={onSignIn}>Sign in</button>}</p>}
        {mode === 'owner' && <><p>Saved to your own database, so your laptop and phone match.</p><button className="quiet" onClick={signOut}>Sign out{sharesDojo && ' here'}</button></>}
      </section>
    </div>
  );
}
