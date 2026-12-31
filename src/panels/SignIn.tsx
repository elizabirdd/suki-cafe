import { useState } from 'react';
import { db, sharesDojo } from '../lib/store';
import { Text } from '../ui';

export function SignIn({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fresh, setFresh] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="form narrow" onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setNote('');
      const who = { email: email.trim(), password };
      const { data, error } = fresh ? await db!.auth.signUp({ ...who, options: { emailRedirectTo: location.origin } }) : await db!.auth.signInWithPassword(who);
      setBusy(false);
      if (error) setNote(/invalid/i.test(error.message) ? 'That email and password did not match.' : error.message);
      else if (data.session) onDone();
      else { setFresh(false); setNote('Check your email for a link to confirm the address, then sign in here.'); }
    }}>
      <h2>{fresh ? 'Create the owner account' : 'Sign in'}</h2>
      {sharesDojo && <p>Use your Module Dojo email and password.</p>}
      {fresh && <p>The first account to sign in owns this café.</p>}
      <Text label="Email" type="email" value={email} onChange={setEmail} autoComplete="username" required />
      <Text label="Password" type="password" value={password} onChange={setPassword} autoComplete={fresh ? 'new-password' : 'current-password'} required />
      {note && <p className="problem" role="alert">{note}</p>}
      <div className="form-foot">{!sharesDojo && <button type="button" className="quiet" onClick={() => setFresh(!fresh)}>{fresh ? 'I have an account' : 'First time here'}</button>}<button className="main" disabled={busy}>{busy ? 'One moment…' : fresh ? 'Create account' : 'Sign in'}</button></div>
    </form>
  );
}
