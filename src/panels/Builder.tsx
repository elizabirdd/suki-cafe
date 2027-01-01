import { CheckCircle, Copy, DownloadSimple, Paperclip, UploadSimple, X } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DAYS } from '../lib/dates';
import { useStore } from '../lib/store';
import { buildPrompt, makeZip, parseTracker, paths, save, TRACKER, type Answers, type Attachment, type ExtraAnswer, type ModuleAnswer } from '../lib/tracker';
import { Choice, Field, Text } from '../ui';

type Step = 'mods?' | 'mod' | 'more-mods?' | 'extras?' | 'extra' | 'more-extras?' | 'files' | 'done';
type Draft = Answers & { step: Step; editing: number | null };
const KEPT = 'semester-cafe-builder';
const blank: Draft = { step: 'mods?', editing: null, modules: [], extras: [] };
const newMod: ModuleAnswer = { code: '', name: '', section: '', day: '', start: '', end: '', venue: '', exam: '', presentation: '', notes: '' };
const newExtra: ExtraAnswer = { name: '', role: '', when: '', notes: '' };
const NTH = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'];
const nth = (i: number) => NTH[i] ?? 'next';
const yesNo: ['' | 'yes' | 'no', string][] = [['yes', 'Yes'], ['no', 'No'], ['', 'Not sure']];
const size = (n: number) => (n < 1e6 ? `${Math.max(1, Math.round(n / 1e3))} KB` : `${(n / 1e6).toFixed(1)} MB`);
const label = (m: ModuleAnswer) => m.code.trim() || m.name.trim();

function start(): Draft {
  try { const d = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as Draft | null; if (d && Array.isArray(d.modules) && Array.isArray(d.extras)) return { ...blank, ...d }; } catch { /* nothing kept */ }
  return blank;
}

function Ask({ title, children, yes, no }: { title: string; children?: React.ReactNode; yes: () => void; no: () => void }) {
  const h = useRef<HTMLHeadingElement>(null);
  useEffect(() => { h.current?.focus(); }, [title]);
  return <div className="ask"><h2 tabIndex={-1} ref={h}>{title}</h2>{children}<div className="actions"><button className="main" onClick={yes}>Yes</button><button className="quiet" onClick={no}>No</button></div></div>;
}

function ModForm({ value, n, onSave, onBack, onRemove }: { value: ModuleAnswer; n: number; onSave: (m: ModuleAnswer) => void; onBack: () => void; onRemove?: () => void }) {
  const [m, setM] = useState(value);
  const set = (c: Partial<ModuleAnswer>) => setM({ ...m, ...c });
  return (
    <form className="form ask" onSubmit={(e) => { e.preventDefault(); if (label(m)) onSave(m); }}>
      <h2>{onRemove ? `Change ${label(value)}` : `Tell me about your ${nth(n)} module`}</h2>
      <p>Only the code is needed. Claude finds the rest in your course outline.</p>
      <div className="row"><Text label="Module code" value={m.code} onChange={(code) => set({ code })} placeholder="IS112" required autoFocus /><Text label="Module name" value={m.name} onChange={(name) => set({ name })} placeholder="Data Management" /><Text label="Section" value={m.section} onChange={(section) => set({ section })} placeholder="G3" /></div>
      <div className="row"><Field label="Class day">{(id) => <select id={id} value={m.day} onChange={(e) => set({ day: e.target.value })}><option value="">Not sure</option>{[1, 2, 3, 4, 5, 6, 0].map((d) => <option key={d} value={d}>{DAYS[d]}</option>)}</select>}</Field><Text label="Starts" type="time" value={m.start} onChange={(v) => set({ start: v })} /><Text label="Ends" type="time" value={m.end} onChange={(end) => set({ end })} /><Text label="Venue" value={m.venue} onChange={(venue) => set({ venue })} /></div>
      <div className="row"><Choice label="Is there an exam?" value={m.exam} options={yesNo} onChange={(exam) => set({ exam })} /><Choice label="Is there a presentation?" value={m.presentation} options={yesNo} onChange={(presentation) => set({ presentation })} /></div>
      <Field label="Anything else Claude should know?">{(id) => <textarea id={id} rows={2} value={m.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Weekly quiz every Friday, group project with four others" />}</Field>
      <div className="form-foot">{onRemove && <button type="button" className="quiet danger" onClick={onRemove}>Remove</button>}<button type="button" className="quiet" onClick={onBack}>Back</button><button className="main">{onRemove ? 'Save' : 'Next'}</button></div>
    </form>
  );
}

function ExtraForm({ value, n, onSave, onBack, onRemove }: { value: ExtraAnswer; n: number; onSave: (m: ExtraAnswer) => void; onBack: () => void; onRemove?: () => void }) {
  const [x, setX] = useState(value);
  const set = (c: Partial<ExtraAnswer>) => setX({ ...x, ...c });
  return (
    <form className="form ask" onSubmit={(e) => { e.preventDefault(); if (x.name.trim()) onSave(x); }}>
      <h2>{onRemove ? `Change ${value.name}` : `Tell me about your ${nth(n)} extracurricular`}</h2>
      <div className="row"><Text label="Name" value={x.name} onChange={(name) => set({ name })} placeholder="Fintech club" required autoFocus /><Text label="Your role" value={x.role} onChange={(role) => set({ role })} placeholder="Subcommittee member" /></div>
      <Text label="When does it meet?" value={x.when} onChange={(when) => set({ when })} placeholder="Every other Tuesday, 7pm" />
      <Field label="Anything else Claude should know?">{(id) => <textarea id={id} rows={2} value={x.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Workshop on 20 February, I handle speakers" />}</Field>
      <div className="form-foot">{onRemove && <button type="button" className="quiet danger" onClick={onRemove}>Remove</button>}<button type="button" className="quiet" onClick={onBack}>Back</button><button className="main">{onRemove ? 'Save' : 'Next'}</button></div>
    </form>
  );
}

/** The popup that asks for the course outlines. */
function FilesDialog({ answers, files, setFiles, onClose, onDone, busy, problem }: { answers: Answers; files: Attachment[]; setFiles: (f: Attachment[]) => void; onClose: () => void; onDone: () => void; busy: boolean; problem: string }) {
  const box = useRef<HTMLDialogElement>(null);
  const [over, setOver] = useState<string | null>(null);
  useEffect(() => { const d = box.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  const slots = [...new Set(answers.modules.map(label)), ''];
  const put = (list: FileList | null, of: string) => { if (list?.length) setFiles([...files, ...[...list].map((file) => ({ file, of }))]); };
  const missing = slots.filter((s) => s && !files.some((f) => f.of === s));
  return (
    <dialog ref={box} className="files" aria-labelledby="files-title" onCancel={(e) => { e.preventDefault(); onClose(); }} onKeyDown={(e) => { if (e.key === 'Escape') e.stopPropagation(); }}>
      <button className="round close" onClick={onClose} aria-label="Back to the questions"><X size={20} /></button>
      <h2 id="files-title">Attach your course outlines</h2>
      <p>PDF, Word, slides or screenshots all work. They go straight into your zip and are not uploaded anywhere.</p>
      <ul>{slots.map((s) => (
        <li key={s || 'other'} className={over === s ? 'is-over' : ''} onDragOver={(e) => { e.preventDefault(); setOver(s); }} onDragLeave={() => setOver(null)} onDrop={(e) => { e.preventDefault(); setOver(null); put(e.dataTransfer.files, s); }}>
          <div><b>{s || (answers.modules.length ? 'Anything else' : 'Your files')}</b><label className="quiet filepick"><Paperclip /> Add files<input type="file" multiple aria-label={`Add files for ${s || 'anything else'}`} onChange={(e) => { put(e.target.files, s); e.target.value = ''; }} /></label></div>
          {files.map((f, i) => f.of === s && <p key={i}><CheckCircle weight="fill" /><span>{f.file.name}</span><small>{size(f.file.size)}</small><button className="icon" onClick={() => setFiles(files.filter((_, j) => j !== i))} aria-label={`Remove ${f.file.name}`}><X /></button></p>)}
        </li>
      ))}</ul>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="form-foot">{missing.length > 0 && <p className="hint">No outline yet for {missing.join(', ')}. You can still continue.</p>}<button className="main" onClick={onDone} disabled={busy}>{busy ? 'Packing…' : 'Make my zip'}</button></div>
    </dialog>
  );
}

/** Takes the file Claude made and fills the whole semester from it. */
export function LoadTracker({ onLoaded }: { onLoaded?: () => void }) {
  const { data, add, setProfile, say } = useStore();
  const [text, setText] = useState(''), [problems, setProblems] = useState<string[]>([]);
  function use(raw: string) {
    const r = parseTracker(raw, data.profile);
    if ('problems' in r) { setProblems(r.problems); return; }
    const { term, modules, clubs, questions } = r.built; setProblems([]); setText('');
    const made = add('modules', modules.map((m, i) => ({ ...m.module, position: data.modules.length + i })));
    add('tasks', modules.flatMap((m, i) => m.tasks.map((t) => ({ ...t, module_id: made[i].id }))));
    const known = [...data.profile.clubs], ids = clubs.map(({ club }) => { const had = known.find((c) => c.name.toLowerCase() === club.name.toLowerCase()); if (had) return had.id; const id = crypto.randomUUID(); known.push({ ...club, id }); return id; });
    setProfile({ ...term, clubs: known });
    add('jots', [...clubs.flatMap((c, i) => c.todos.map((t) => ({ club_id: ids[i], text: t.text, due_at: t.due_at, done: false, source: '', created_at: new Date().toISOString() })))]);
    if (questions.length && made[0]) add('tasks', questions.map((q) => ({ module_id: (made.find((m) => q.toLowerCase().includes(m.code.toLowerCase())) ?? made[0]).id, week: 1, title: `Check: ${q}`, due_at: null, place: '', url: '', graded: false, weight: null, category: 'Other', notes: 'Claude could not find this in your outline.', done: false, routine: false })));
    try { localStorage.removeItem(KEPT); } catch { /* not kept */ }
    say(`Your ${TRACKER} is up${questions.length ? `, with ${questions.length} thing${questions.length > 1 ? 's' : ''} to check in week 1` : ''}.`); onLoaded?.();
  }
  return (
    <div className="load">
      <label className="quiet filepick"><UploadSimple /> Load tracker.json<input type="file" accept=".json,application/json,text/plain" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) use(await f.text()); }} /></label>
      <details><summary>Or paste what Claude wrote</summary><textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} aria-label="Tracker file text" />{text.trim() && <button className="main" onClick={() => use(text)}>Use this</button>}</details>
      {problems.length > 0 && <div className="problem" role="alert"><p>The file needs a few fixes. Send this list back to Claude:</p><ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul></div>}
    </div>
  );
}

/** Shown when there are no modules: a few questions, then a zip and a prompt that gets Claude to build the tracker. */
export function Builder({ byHand, example }: { byHand: () => void; example?: () => void }) {
  const { data, say } = useStore();
  const [d, setD] = useState<Draft>(start);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState(''), [copied, setCopied] = useState(false), [saved, setSaved] = useState(false);
  const made = useRef<Uint8Array<ArrayBuffer> | null>(null);
  const to = (c: Partial<Draft>) => setD((old) => ({ ...old, editing: null, ...c }));
  useEffect(() => { try { localStorage.setItem(KEPT, JSON.stringify(d)); } catch { /* fine, it lasts until the page closes */ } }, [d]);
  useEffect(() => { made.current = null; setSaved(false); }, [d.modules, d.extras, files]);
  const answers: Answers = d, prompt = useMemo(() => buildPrompt(d, data.profile, paths(files)), [d, data.profile, files]);
  const some = d.modules.length + d.extras.length > 0;

  async function pack() {
    setBusy(true); setProblem('');
    try { made.current = await makeZip(answers, data.profile, files); to({ step: 'done' }); } catch { setProblem('One of the files could not be read. Remove it and add it again.'); }
    setBusy(false);
  }
  async function download() {
    try { made.current ??= await makeZip(answers, data.profile, files); await save('semester-tracker.zip', made.current, 'application/zip'); setSaved(true); }
    catch (e) { if ((e as { code?: string }).code !== 'declined') say('The zip was not saved. Try the button again.'); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(prompt); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { say('Copying was blocked. Open "Read the prompt" and copy it by hand.'); }
  }

  const modAt = d.step === 'mod' ? d.editing : null, extraAt = d.step === 'extra' ? d.editing : null;
  const swap = <T,>(list: T[], i: number | null, v: T) => (i === null ? [...list, v] : list.map((x, j) => (j === i ? v : x)));
  return (
    <div className="builder">
      <div className="asking">
        {d.step === 'mods?' && <Ask title="Do you have modules this semester?" yes={() => to({ step: 'mod' })} no={() => to({ step: 'extras?' })}><p>Answer a few questions and attach your course outlines. You get a zip and a prompt that has Claude build your {TRACKER} for this page.</p></Ask>}
        {d.step === 'mod' && <ModForm key={`m${modAt ?? d.modules.length}`} n={d.modules.length} value={modAt === null ? newMod : d.modules[modAt]} onBack={() => to({ step: d.modules.length ? 'more-mods?' : 'mods?' })} onSave={(m) => to({ modules: swap(d.modules, modAt, m), step: 'more-mods?' })} onRemove={modAt === null ? undefined : () => { const modules = d.modules.filter((_, j) => j !== modAt); setFiles(files.map((f) => (f.of === label(d.modules[modAt]) ? { ...f, of: '' } : f))); to({ modules, step: modules.length ? 'more-mods?' : 'mods?' }); }} />}
        {d.step === 'more-mods?' && <Ask title="Any more modules?" yes={() => to({ step: 'mod' })} no={() => to({ step: d.extras.length ? 'more-extras?' : 'extras?' })} />}
        {d.step === 'extras?' && <Ask title="Any extracurriculars?" yes={() => to({ step: 'extra' })} no={() => to({ step: some ? 'files' : 'done' })}><p>Clubs, a TA job, a part-time job, anything with its own deadlines.</p></Ask>}
        {d.step === 'extra' && <ExtraForm key={`e${extraAt ?? d.extras.length}`} n={d.extras.length} value={extraAt === null ? newExtra : d.extras[extraAt]} onBack={() => to({ step: d.extras.length ? 'more-extras?' : 'extras?' })} onSave={(x) => to({ extras: swap(d.extras, extraAt, x), step: 'more-extras?' })} onRemove={extraAt === null ? undefined : () => { const extras = d.extras.filter((_, j) => j !== extraAt); to({ extras, step: extras.length ? 'more-extras?' : 'extras?' }); }} />}
        {d.step === 'more-extras?' && <Ask title="Any more extracurriculars?" yes={() => to({ step: 'extra' })} no={() => to({ step: 'files' })} />}
        {d.step === 'files' && <><div className="ask"><h2>Last thing: your course outlines</h2></div><FilesDialog answers={answers} files={files} setFiles={setFiles} onClose={() => to({ step: 'more-extras?' })} onDone={pack} busy={busy} problem={problem} /></>}
        {d.step === 'done' && (some ? (
          <div className="ask ready">
            <h2>Your zip and prompt are ready</h2>
            <div className="actions"><button className="main" onClick={download}><DownloadSimple size={20} /> {saved ? 'Download again' : 'Download the zip'}</button><button className="main" onClick={copy}><Copy size={20} /> {copied ? 'Copied' : 'Copy the prompt'}</button></div>
            {!files.length && <p className="hint">No course outlines are attached. Files are forgotten when the page reloads, so <button className="link" onClick={() => to({ step: 'files' })}>attach them</button> before you download.</p>}
            <ul className="how">
              <li><b>Download the zip</b> and <b>copy the prompt</b> with the buttons above.</li>
              <li><b>Open <a href="https://claude.ai/new" target="_blank" rel="noopener noreferrer">a new chat with Claude</a></b> and attach the zip. If it won't take a zip, unzip it and attach the files inside.</li>
              <li><b>Paste the prompt</b> and send it.</li>
              <li><b>Answer Claude's questions.</b> It lists anything your outlines didn't say, such as a missing exam date.</li>
              <li><b>Download tracker.json</b> from Claude when it's done.</li>
              <li><b>Come back here and load it.</b> Your modules, weekly checklists and deadlines fill in.</li>
            </ul>
            <LoadTracker />
            <details><summary>Read the prompt</summary><textarea readOnly rows={12} value={prompt} aria-label="Tracker prompt" onFocus={(e) => e.target.select()} /></details>
            {files.length > 0 && <p><button className="link" onClick={() => to({ step: 'files' })}>Change the attached files</button></p>}
          </div>
        ) : <div className="ask"><h2>Nothing to track, enjoy the break</h2><p>Come back when your modules are out.</p></div>)}
        {d.step === 'mods?' && !some && <div className="others"><LoadTracker /><p>{example && <><button className="link" onClick={example}>See a finished one</button> or </>}<button className="link" onClick={byHand}>{example ? 'add' : 'Add'} a module by hand</button></p></div>}
      </div>
      {(some || d.step !== 'mods?') && (
        <aside className="order" aria-label="Your answers">
          <h3>Your order</h3>
          <ul>{d.modules.map((m, i) => <li key={`m${i}`}><button onClick={() => to({ step: 'mod', editing: i })}><b>{label(m)}</b><span>{m.code.trim() && m.name}</span></button></li>)}
            {d.extras.map((x, i) => <li key={`e${i}`}><button onClick={() => to({ step: 'extra', editing: i })}><b>{x.name}</b><span>{x.role}</span></button></li>)}
            {files.length > 0 && <li><span>{files.length} file{files.length > 1 ? 's' : ''} attached</span></li>}</ul>
          {some && <p className="hint">Tap one to change it.</p>}
          <button className="link" onClick={() => { const before = d, kept = files; setD(blank); setFiles([]); say('Started over.', () => { setD(before); setFiles(kept); }); }}>Start over</button>
        </aside>
      )}
    </div>
  );
}
