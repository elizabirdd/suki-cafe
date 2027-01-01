import { useState } from 'react';
import { away, fmtDay, fromDay, toDay } from '../lib/dates';
import { petState } from '../lib/pet';
import { useStore } from '../lib/store';
import { cleanArt, type Theme } from '../lib/theme';
import { petPicture } from '../scene/Scene3D';
import { Stink } from '../scene/Stink';
import { Choice, Text } from '../ui';

/** Shrinks a photo in the browser so it is small enough to keep with the settings. */
export async function shrink(file: File, size = 520): Promise<string> {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const side = Math.min(img.width, img.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(size, side);
  canvas.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export function Pet({ theme, openSettings }: { theme: Theme; openSettings: () => void }) {
  const { data, add, remove } = useStore();
  const { profile } = data;
  const s = petState(data);
  const name = profile.pet_name || 'Your pet';
  const [kind, setKind] = useState<'groom' | 'bath'>('bath');
  const [day, setDay] = useState(toDay(new Date()));
  const log = [...data.care].sort((a, b) => b.on_date.localeCompare(a.on_date));
  const span = profile.care_days % 7 ? `${profile.care_days} days` : `${profile.care_days / 7} week${profile.care_days === 7 ? '' : 's'}`;
  return (
    <div className={`pet pet-is-${s.mood}`}>
      <div className="portrait">{profile.pet_photo ? <img src={profile.pet_photo} alt={name} /> : theme.scene === '3d' ? <img className="cutout" src={petPicture(s.mood === 'dirty')} alt={name} /> : <span className="art" dangerouslySetInnerHTML={{ __html: cleanArt(theme.inside.objects.pet.art, 'pp-') }} />}{s.mood === 'dirty' && <Stink front={!!profile.pet_photo || theme.scene !== '3d'} />}</div>
      <div>
        <h2>{name}</h2>
        {s.mood === 'dirty' && <p className="alert" role="status"><b>{name} is due a wash.</b> It has been {s.days} days, and the limit you set is {span}.</p>}
        {s.mood === 'clean' && s.dueOn && <p className="fresh" role="status"><b>Fresh and clean.</b> Next wash by {fmtDay(s.dueOn)}, {away(s.dueOn)}.</p>}
        {s.mood === 'unknown' && <p role="status">Add the last groom or bath below, and {name} will sparkle until the next one is due.</p>}
        <dl className="care">
          <div><dt>Last grooming</dt><dd>{s.groom ? <>{fmtDay(fromDay(s.groom))}<small>{away(fromDay(s.groom))}</small></> : 'Not added yet'}</dd></div>
          <div><dt>Last bath at home</dt><dd>{s.bath ? <>{fmtDay(fromDay(s.bath))}<small>{away(fromDay(s.bath))}</small></> : 'Not added yet'}</dd></div>
        </dl>
        <form className="form inline" onSubmit={(e) => { e.preventDefault(); if (day) add('care', [{ kind, on_date: day }]); }}>
          <Choice label="What happened?" value={kind} options={[['bath', 'Bath at home'], ['groom', 'Grooming']]} onChange={setKind} />
          <Text label="On" type="date" value={day} max={toDay(new Date())} onChange={setDay} required />
          <button className="main">Add {kind === 'bath' ? 'bath' : 'grooming'}</button>
        </form>
        {log.length > 0 && <details><summary>History ({log.length})</summary><ul className="history">{log.map((c) => <li key={c.id}><span>{c.kind === 'bath' ? 'Bath' : 'Grooming'}, {fmtDay(fromDay(c.on_date))}</span><button className="quiet" onClick={() => remove('care', c.id)}>Remove</button></li>)}</ul></details>}
        <p><button className="link" onClick={openSettings}>Change name, photo or coat</button></p>
      </div>
    </div>
  );
}
