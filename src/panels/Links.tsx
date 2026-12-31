import { useState } from 'react';
import { DOJO_URL } from '../lib/dojo';
import { useStore } from '../lib/store';
import type { Pair } from '../lib/types';
import { Out, Text, webUrl } from '../ui';

const Plate = ({ l, onRemove }: { l: Pair; onRemove?: () => void }) => (
  <li><Out url={l.url} className="plate">{l.title}</Out>{onRemove && <button className="quiet" onClick={onRemove} aria-label={`Remove ${l.title}`}>Remove</button>}</li>
);

export function Links({ go }: { go: (module: string) => void }) {
  const { data, add, remove, mode } = useStore();
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [editing, setEditing] = useState(false);
  const [problem, setProblem] = useState('');
  const learn = data.profile.learn_url || (mode === 'visitor' ? '' : DOJO_URL);
  const mine = [...data.links].sort((a, b) => a.position - b.position);
  const modules = [...data.modules].sort((a, b) => a.position - b.position);
  return (
    <>
      <header className="board-head"><h2>My sites</h2><button className="quiet" onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button></header>
      <section><h3>Every day</h3>
        <ul className="plates">{learn && <Plate l={{ title: 'Module Dojo', url: learn }} />}{mine.map((l) => <Plate key={l.id} l={l} onRemove={editing ? () => remove('links', l.id) : undefined} />)}</ul>
        {!mine.length && !learn && !editing && <p>Add the sites you open every week. <button className="link" onClick={() => setEditing(true)}>Add one</button></p>}
        {editing && <form className="form inline" onSubmit={(e) => {
          e.preventDefault();
          const good = webUrl(url);
          if (!good) { setProblem('That does not look like a web address.'); return; }
          add('links', [{ title: title.trim() || new URL(good).hostname, url: good, grp: '', position: data.links.length }]);
          setTitle(''); setUrl(''); setProblem('');
        }}><div className="row"><Text label="Name" value={title} onChange={setTitle} /><Text label="Address" value={url} onChange={setUrl} placeholder="https://" required /></div>{problem && <p className="problem" role="alert">{problem}</p>}<div className="form-foot"><button className="main">Add site</button></div></form>}
      </section>
      {modules.map((m) => {
        const list = [...(m.elearn_url ? [{ title: 'eLearn', url: m.elearn_url }] : []), ...m.links];
        return <section key={m.id}><h3>{m.code}<small>{m.name}</small></h3>{list.length ? <ul className="plates">{list.map((l, i) => <Plate key={i} l={l} />)}</ul> : <p className="hint">No links yet. <button className="link" onClick={() => go(m.id)}>Open {m.code}</button> and choose Edit module.</p>}</section>;
      })}
      {data.profile.clubs.filter((c) => c.links.length).map((c) => <section key={c.id}><h3>{c.name}</h3><ul className="plates">{c.links.map((l, i) => <Plate key={i} l={l} />)}</ul></section>)}
    </>
  );
}
