import { useEffect, useRef, useState } from 'react';
import { DAYS, fromInput, toInput } from '../lib/dates';
import { buildRoutine, STARTER_ROUTINE, type Routine } from '../lib/routine';
import { useStore } from '../lib/store';
import type { Module, Weight } from '../lib/types';
import { Choice, Field, keepPairs, PairList, Text, webUrl } from '../ui';

type Draft = Omit<Module, 'id'>;
const blank = (position: number): Draft => ({
  code: '', name: '', section: '', day: null, start: '', end: '', venue: '', elearn_url: '', has_exam: false, exam_at: null, exam_venue: '',
  has_presentation: false, presentation_at: null, weights: [], contacts: [], links: [], topics: {}, position,
});

export function ModuleForm({ module, onDone }: { module?: Module; onDone: (id?: string) => void }) {
  const { data, add, patch, remove } = useStore();
  const editing = !!module;
  const [m, setM] = useState<Draft>(() => module ?? blank(data.modules.length));
  const [exam, setExam] = useState<'' | 'yes' | 'no'>(editing ? (module.has_exam ? 'yes' : 'no') : '');
  const [talk, setTalk] = useState<'' | 'yes' | 'no'>(editing ? (module.has_presentation ? 'yes' : 'no') : '');
  const [routine, setRoutine] = useState<Routine[]>(STARTER_ROUTINE);
  const [step, setStep] = useState(0);
  const [problem, setProblem] = useState('');
  const set = (change: Partial<Draft>) => setM((old) => ({ ...old, ...change }));
  const steps = editing ? ['The basics', 'Exam and presentation', 'Marks and people'] : ['The basics', 'Exam and presentation', 'Marks and people', 'Weekly work'];
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { form.current?.closest('.sheet')?.scrollTo(0, 0); }, [step]);
  const last = step === steps.length - 1;

  const setWeight = (i: number, change: Partial<Weight>) => set({ weights: m.weights.map((w, j) => (i === j ? { ...w, ...change } : w)) });
  const total = m.weights.reduce((sum, w) => sum + (w.percent ?? 0), 0);

  function save() {
    const row: Draft = {
      ...m, code: m.code.trim(), name: m.name.trim(), elearn_url: webUrl(m.elearn_url), links: keepPairs(m.links),
      weights: m.weights.filter((w) => w.label.trim()), contacts: m.contacts.filter((c) => c.name.trim()),
      has_exam: exam === 'yes', exam_at: exam === 'yes' ? m.exam_at : null, has_presentation: talk === 'yes', presentation_at: talk === 'yes' ? m.presentation_at : null,
    };
    if (module) { patch('modules', module.id, row); onDone(module.id); return; }
    const [made] = add('modules', [row]);
    add('tasks', buildRoutine(data.profile, row, routine, 1, data.profile.term_weeks - 1).map((t) => ({ ...t, module_id: made.id })));
    onDone(made.id);
  }
  function next(e: React.FormEvent) {
    e.preventDefault();
    if (step === 1 && (!exam || !talk)) { setProblem('Answer both questions to go on. You can add the dates later.'); return; }
    setProblem('');
    if (last) save(); else setStep(step + 1);
  }

  return (
    <form className="form" onSubmit={next} ref={form}>
      <div className="form-head">
        <h2>{editing ? `Edit ${module.code}` : 'Add a module'}</h2>
        <ol className="steps">{steps.map((s, i) => <li key={s} aria-current={i === step ? 'step' : undefined}><button type="button" disabled={!editing && i > step} onClick={() => setStep(i)}>{s}</button></li>)}</ol>
      </div>

      {step === 0 && <>
        <div className="row">
          <Text label="Module code" value={m.code} onChange={(code) => set({ code })} placeholder="IS112" required autoFocus />
          <Text label="Section" value={m.section} onChange={(section) => set({ section })} placeholder="G9" />
        </div>
        <Text label="Module name" value={m.name} onChange={(name) => set({ name })} placeholder="Data Management" />
        <div className="row">
          <Field label="Class day">{(id) => (
            <select id={id} value={m.day ?? ''} onChange={(e) => set({ day: e.target.value === '' ? null : Number(e.target.value) })}>
              <option value="">Not set yet</option>{[1, 2, 3, 4, 5, 6, 0].map((d) => <option key={d} value={d}>{DAYS[d]}</option>)}
            </select>)}</Field>
          <Text label="Starts" type="time" value={m.start} onChange={(start) => set({ start })} />
          <Text label="Ends" type="time" value={m.end} onChange={(end) => set({ end })} />
        </div>
        <Text label="Room" value={m.venue} onChange={(venue) => set({ venue })} />
        <Text label="eLearn page" value={m.elearn_url} onChange={(elearn_url) => set({ elearn_url })} placeholder="https://elearn.smu.edu.sg/d2l/home/…" hint="Open the module on eLearn and copy the address." />
      </>}

      {step === 1 && <>
        <Choice label="Is there a final exam?" value={exam} options={[['yes', 'Yes'], ['no', 'No']]} onChange={(v) => { setExam(v); setProblem(''); }} />
        {exam === 'yes' && <div className="row"><Text label="Exam starts" type="datetime-local" value={toInput(m.exam_at)} onChange={(v) => set({ exam_at: fromInput(v) })} hint="Leave empty if it is not out yet." /><Text label="Exam room" value={m.exam_venue} onChange={(exam_venue) => set({ exam_venue })} /></div>}
        <Choice label="Is there a group project with a presentation?" value={talk} options={[['yes', 'Yes'], ['no', 'No']]} onChange={(v) => { setTalk(v); setProblem(''); }} />
        {talk === 'yes' && <Text label="Presentation day" type="datetime-local" value={toInput(m.presentation_at)} onChange={(v) => set({ presentation_at: fromInput(v) })} hint="Leave empty if it is not out yet." />}
      </>}

      {step === 2 && <>
        <h3>How it is marked</h3>
        {m.weights.map((w, i) => (
          <div className="pair weight" key={i}>
            <input aria-label="Part" placeholder="Exam" value={w.label} onChange={(e) => setWeight(i, { label: e.target.value })} />
            <input aria-label="Percent" type="number" min="0" max="100" step="any" placeholder="%" value={w.percent ?? ''} onChange={(e) => setWeight(i, { percent: e.target.value === '' ? null : Number(e.target.value) })} />
            <input aria-label="Marks so far or a note" placeholder="Marks so far" value={w.note ?? ''} onChange={(e) => setWeight(i, { note: e.target.value })} />
            <button type="button" className="quiet" onClick={() => set({ weights: m.weights.filter((_, j) => j !== i) })}>Remove</button>
          </div>
        ))}
        <p><button type="button" className="quiet" onClick={() => set({ weights: [...m.weights, { label: '', percent: null }] })}>Add a part</button>{m.weights.length > 0 && <span className="hint"> Adds up to {total}%{total !== 100 && ', not 100% yet'}</span>}</p>
        <h3>Professor and TAs</h3>
        {m.contacts.map((c, i) => {
          const edit = (change: object) => set({ contacts: m.contacts.map((x, j) => (i === j ? { ...x, ...change } : x)) });
          return (
            <div className="pair contact" key={i}>
              <input aria-label="Name" placeholder="Name" value={c.name} onChange={(e) => edit({ name: e.target.value })} />
              <input aria-label="Role" placeholder="Professor" value={c.role ?? ''} onChange={(e) => edit({ role: e.target.value })} />
              <input aria-label="Email" placeholder="Email" type="email" value={c.email ?? ''} onChange={(e) => edit({ email: e.target.value })} />
              <input aria-label="Telegram" placeholder="@telegram" value={c.handle ?? ''} onChange={(e) => edit({ handle: e.target.value })} />
              <button type="button" className="quiet" onClick={() => set({ contacts: m.contacts.filter((_, j) => j !== i) })}>Remove</button>
            </div>
          );
        })}
        <button type="button" className="quiet" onClick={() => set({ contacts: [...m.contacts, { name: '' }] })}>Add a person</button>
        <h3>Links</h3>
        <PairList value={m.links} onChange={(links) => set({ links })} what="link" />
      </>}

      {step === 3 && <>
        <p>Tick what repeats. It goes into every week except recess, with the right dates, and you can change any single one later.</p>
        {routine.map((r, i) => {
          const edit = (change: Partial<Routine>) => setRoutine(routine.map((x, j) => (i === j ? { ...x, ...change } : x)));
          const anchor = m.day === null ? 'Monday' : 'class';
          return (
            <div className={`routine ${r.on ? '' : 'is-off'}`} key={i}>
              <input type="checkbox" className="tick" checked={r.on} onChange={(e) => edit({ on: e.target.checked })} aria-label={`Include ${r.title || 'this line'}`} />
              <input aria-label="What" value={r.title} placeholder="What repeats?" onChange={(e) => edit({ title: e.target.value })} />
              <select aria-label="Due" value={r.offset} onChange={(e) => edit({ offset: Number(e.target.value) })}>
                {[-3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((o) => <option key={o} value={o}>{o === 0 ? `On ${anchor === 'class' ? 'class day' : 'Monday'}` : `${Math.abs(o)} day${Math.abs(o) > 1 ? 's' : ''} ${o < 0 ? 'before' : 'after'} ${anchor}`}</option>)}
              </select>
              <label className="mini"><input type="checkbox" className="tick" checked={r.graded} onChange={(e) => edit({ graded: e.target.checked })} />Graded</label>
              <label className="mini"><input type="number" min="0" max="100" step="any" value={r.weight ?? ''} onChange={(e) => edit({ weight: e.target.value === '' ? null : Number(e.target.value) })} />% each</label>
            </div>
          );
        })}
        <button type="button" className="quiet" onClick={() => setRoutine([...routine, { title: '', offset: 0, time: '23:59', place: 'eLearn', category: 'Other', graded: false, weight: null, on: true }])}>Add a line</button>
      </>}

      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="form-foot">
        {editing && <button type="button" className="quiet danger" onClick={() => { remove('modules', module.id); onDone(); }}>Remove module</button>}
        <button type="button" className="quiet" onClick={() => (step ? setStep(step - 1) : onDone(module?.id))}>{step ? 'Back' : 'Cancel'}</button>
        {editing && !last && <button type="button" className="quiet" onClick={save}>Save</button>}
        <button className="main">{last ? (editing ? 'Save' : 'Add module') : 'Next'}</button>
      </div>
    </form>
  );
}
