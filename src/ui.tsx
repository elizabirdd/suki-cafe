import { useId, type ReactNode } from 'react';
import type { Pair } from './lib/types';

/** Turns what someone typed into a web address, and refuses anything that isn't one (such as javascript:). */
export function webUrl(raw: string): string {
  const text = raw.trim();
  if (!text) return '';
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[\w.-]+:\d/.test(text) ? text : `https://${text}`);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : '';
  } catch { return ''; }
}
export const Out = ({ url, children, className }: { url: string; children: ReactNode; className?: string }) => {
  const href = webUrl(url);
  return href ? <a className={className} href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span className={className}>{children}</span>;
};

export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>{children(id)}{hint && <p className="hint">{hint}</p>}</div>;
}
type TextProps = { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string; hint?: string; required?: boolean; autoFocus?: boolean; autoComplete?: string; min?: string; max?: string };
export const Text = ({ label, hint, value, onChange, type = 'text', ...rest }: TextProps) => (
  <Field label={label} hint={hint}>{(id) => <input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />}</Field>
);
export const Check = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <input type="checkbox" className="tick" checked={on} onChange={(e) => onChange(e.target.checked)} aria-label={label} />
);
export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const name = useId();
  return (
    <fieldset className="choice"><legend>{label}</legend>
      {options.map(([v, text]) => <label key={v}><input type="radio" name={name} checked={v === value} onChange={() => onChange(v)} /><span>{text}</span></label>)}
    </fieldset>
  );
}

/** A short editable list of name + address pairs. */
export function PairList({ value, onChange, what }: { value: Pair[]; onChange: (v: Pair[]) => void; what: string }) {
  const set = (i: number, change: Partial<Pair>) => onChange(value.map((p, j) => (i === j ? { ...p, ...change } : p)));
  return (
    <div className="pairs">
      {value.map((p, i) => (
        <div className="pair" key={i}>
          <input aria-label={`${what} name`} placeholder="Name" value={p.title} onChange={(e) => set(i, { title: e.target.value })} />
          <input aria-label={`${what} address`} placeholder="https://" inputMode="url" value={p.url} onChange={(e) => set(i, { url: e.target.value })} />
          <button type="button" className="quiet" onClick={() => onChange(value.filter((_, j) => j !== i))}>Remove</button>
        </div>
      ))}
      <button type="button" className="quiet" onClick={() => onChange([...value, { title: '', url: '' }])}>Add {what}</button>
    </div>
  );
}
export const keepPairs = (list: Pair[]) => list.map((p) => ({ title: p.title.trim() || p.url.trim(), url: webUrl(p.url) })).filter((p) => p.url);
