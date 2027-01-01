import { useState } from 'react';
import { cleanArt, parseTheme, themeVars, type Theme } from '../lib/theme';
import { useStore } from '../lib/store';
import scenePreview from '../scene/cafe/preview.webp';
import { THEMES } from '../themes';
import { THEME_PROMPT } from '../themes/prompt';

const Preview = ({ theme }: { theme: Theme }) => {
  if (theme.scene === '3d') return <span className="preview" aria-hidden="true"><img src={scenePreview} alt="" /></span>;
  const [x, y, w, h] = theme.outside.door.wide;
  return (
    <span className="preview" style={themeVars(theme) as React.CSSProperties} aria-hidden="true">
      <span className="art" dangerouslySetInnerHTML={{ __html: cleanArt(theme.outside.wide, `pv${theme.id}-`, 'xMidYMid slice') }} />
      <span className="art" style={{ left: `${x / 16}%`, top: `${y / 10}%`, width: `${w / 16}%`, height: `${h / 10}%` }} dangerouslySetInnerHTML={{ __html: cleanArt(theme.outside.door.art, `pd${theme.id}-`) }} />
    </span>
  );
};

export function ThemePicker() {
  const { data, setProfile, say } = useStore();
  const { theme_id, custom_theme } = data.profile;
  const [making, setMaking] = useState(false);
  const [text, setText] = useState('');
  const [problems, setProblems] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const all = [...THEMES, ...(custom_theme ? [custom_theme as Theme] : [])];

  function use(raw: string) {
    const result = parseTheme(raw);
    if ('problems' in result) { setProblems(result.problems); return; }
    setProblems([]); setText(''); setMaking(false);
    setProfile({ custom_theme: result.theme, theme_id: 'custom' });
    say(`${result.theme.name} is up.`);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(THEME_PROMPT); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    catch { say('Copying was blocked. Open "Read the prompt" and copy it by hand.'); }
  }

  return (
    <div className="themes">
      <ul>{all.map((t) => <li key={t.id}><button aria-pressed={theme_id === t.id} onClick={() => setProfile({ theme_id: t.id })}><Preview theme={t} /><b>{t.name}</b><span>{t.blurb}</span></button></li>)}
        <li><button className="own" aria-expanded={making} onClick={() => setMaking(!making)}><b>{custom_theme ? 'Replace my own theme' : 'Make my own'}</b><span>Turn pictures you like into a theme, with Claude's help.</span></button></li></ul>
      {making && (
        <div className="making">
          <ol>
            <li><b>Copy the prompt.</b> <button className="main" type="button" onClick={copy}>{copied ? 'Copied' : 'Copy prompt'}</button>
              <details><summary>Read the prompt</summary><textarea readOnly rows={10} value={THEME_PROMPT} aria-label="Theme prompt" onFocus={(e) => e.target.select()} /></details></li>
            <li><b>Paste it into <a href="https://claude.ai/new" target="_blank" rel="noopener noreferrer">Claude</a></b> with one or more pictures of the look you want. Add a line about anything the pictures don't show.</li>
            <li><b>Bring back the theme file.</b> <label className="quiet filepick">Choose theme.json<input type="file" accept=".json,application/json,text/plain" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) use(await f.text()); }} /></label>
              <label htmlFor="theme-text">Or paste what Claude wrote</label>
              <textarea id="theme-text" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
              {text.trim() && <button className="main" type="button" onClick={() => use(text)}>Use this theme</button>}</li>
          </ol>
          {problems.length > 0 && <div className="problem" role="alert"><p>The theme needs a few fixes. Send this list back to Claude:</p><ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul></div>}
        </div>
      )}
    </div>
  );
}
