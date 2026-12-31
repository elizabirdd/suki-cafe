import { useState } from 'react';
import { useStore } from '../lib/store';
import type { Profile } from '../lib/types';
import { ClubFields, PetFields, TermFields } from './Settings';
import { ThemePicker } from './ThemePicker';

/** First launch: theme, term, pet, clubs. Everything here can be changed later in Settings. */
export function Welcome({ onDone }: { onDone: () => void }) {
  const { data, setProfile, look, mode } = useStore();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Profile>(data.profile);
  const set = (c: Partial<Profile>) => setDraft((d) => ({ ...d, ...c }));
  const titles = ['Choose how your café looks', 'When is your term?', 'Who sits on the counter?', 'Your clubs'];
  function finish() {
    const { theme_id: _t, custom_theme: _c, ...rest } = draft;
    setProfile({ ...rest, clubs: draft.clubs.filter((c) => c.name.trim()), onboarded: true });
    onDone();
  }
  return (
    <div className="welcome sheet" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
      <form className="form body" onSubmit={(e) => { e.preventDefault(); if (step < 3) setStep(step + 1); else finish(); }}>
        <p className="count">Step {step + 1} of 4</p>
        <h1 id="welcome-title">{titles[step]}</h1>
        {step === 0 && <ThemePicker />}
        {step === 1 && <TermFields p={draft} set={set} />}
        {step === 2 && <PetFields p={draft} set={set} />}
        {step === 3 && <><p>Each one gets a tab in the notepad. Skip this if you have none.</p><ClubFields clubs={draft.clubs} onChange={(clubs) => set({ clubs })} /></>}
        <div className="form-foot">
          {step === 0 && mode === 'local' && <button type="button" className="quiet" onClick={look}>Look around with sample data</button>}
          {step > 0 && <button type="button" className="quiet" onClick={() => setStep(step - 1)}>Back</button>}
          <button className="main">{step < 3 ? 'Next' : 'Open the café'}</button>
        </div>
      </form>
    </div>
  );
}
