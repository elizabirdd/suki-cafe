import { ArrowSquareOut } from '@phosphor-icons/react';
import { useState } from 'react';
import { at, away, fmtDay, fromDay } from '../lib/dates';
import { dojo, DOJO_URL, type Course } from '../lib/dojo';
import type { LearningState } from '../lib/useLearning';
import { useStore } from '../lib/store';
import { Out, Text } from '../ui';

export function Learn({ learning, openSettings }: { learning: LearningState; openSettings: () => void }) {
  const { data, mode, add, patch, say } = useStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const link = data.profile.learn_url || DOJO_URL;

  if (!dojo && mode !== 'visitor') return (
    <div className="empty"><h2>Study progress</h2>{data.profile.learn_url
      ? <><p>Your learning app is one tap away.</p><Out url={link} className="main">Open it <ArrowSquareOut /></Out></>
      : <><p>Add a link to the app you study with, and it opens from here.</p><button className="main" onClick={openSettings}>Add a link</button></>}</div>
  );

  if (learning.status === 'signed-out') return (
    <form className="form narrow" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setProblem('');
      const { error } = await dojo!.auth.signInWithPassword({ email: email.trim(), password });
      setBusy(false); setPassword('');
      if (error) setProblem(/invalid/i.test(error.message) ? 'That email and password did not match. Use the ones you sign in to Module Dojo with.' : 'Module Dojo could not be reached. Try again in a minute.');
      else learning.refresh();
    }}>
      <h2>Connect Module Dojo</h2>
      <p>Sign in once with your Module Dojo account. The café only reads your progress.</p>
      <Text label="Email" type="email" value={email} onChange={setEmail} autoComplete="username" required />
      <Text label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" required />
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="form-foot"><button className="main" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></div>
    </form>
  );
  if (learning.status === 'error') return <div className="empty"><h2>Module Dojo did not answer</h2><p>Your progress is safe there. Try again in a minute.</p><button className="main" onClick={learning.refresh}>Try again</button></div>;
  if (!learning.data) return <div className="empty"><p>Fetching your progress…</p></div>;
  const l = learning.data;
  const find = (c: Course) => data.modules.find((m) => m.code.replace(/\s/g, '').toLowerCase() === c.code.toLowerCase());

  return (
    <>
      <header className="board-head"><h2>Module Dojo</h2>{link && mode !== 'visitor' && <Out url={link} className="main">Study now <ArrowSquareOut /></Out>}</header>
      <dl className="care">
        <div><dt>Streak</dt><dd>{l.streak} {l.streak === 1 ? 'day' : 'days'}{l.streak > 0 && !l.today && <small>Study today to keep it</small>}</dd></div>
        <div><dt>Cards today</dt><dd>{l.today}</dd></div>
        <div><dt>Last 7 days</dt><dd>{l.week} cards<small>{l.minutes} min</small></dd></div>
      </dl>
      {l.courses.length === 0 && <p>Open Module Dojo once, and your courses will show here.</p>}
      <ul className="courses">{l.courses.map((c) => {
        const m = find(c);
        const missing = m && c.examOn && !m.exam_at;
        return (
          <li key={c.id}>
            <h3>{c.code}<small>{c.title}</small></h3>
            <progress max={c.of} value={c.done} aria-label={`${c.code} lessons done`} />
            <p>{c.done} of {c.of} lessons{c.done < c.of && c.next && <>. Next: {c.next}</>}{c.examOn && <>. Exam {fmtDay(fromDay(c.examOn))}, {away(fromDay(c.examOn))}</>}</p>
            {mode !== 'visitor' && !m && <button className="quiet" onClick={() => {
              add('modules', [{ code: c.code, name: c.title, section: '', day: null, start: '', end: '', venue: '', elearn_url: '', has_exam: !!c.examOn, exam_at: c.examOn ? at(fromDay(c.examOn), '09:00').toISOString() : null, exam_venue: '', has_presentation: false, presentation_at: null, weights: [], contacts: [], links: [], topics: {}, position: data.modules.length }]);
              say(`${c.code} is on the menu. Check the exam time there: 9 am is a placeholder.`);
            }}>Add {c.code} to my modules</button>}
            {mode !== 'visitor' && missing && <button className="quiet" onClick={() => { patch('modules', m.id, { has_exam: true, exam_at: at(fromDay(c.examOn!), '09:00').toISOString() }); say('Exam day added. Check the time: 9 am is a placeholder.'); }}>Use this exam day for {m.code}</button>}
          </li>
        );
      })}</ul>
    </>
  );
}
