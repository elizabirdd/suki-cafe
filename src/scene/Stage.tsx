import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { cleanArt, SPOTS, TALL, WIDE, type Box, type Spot, type Theme } from '../lib/theme';
import { Stink } from './Stink';

export type Fill = Record<string, string>;
export type StageProps = {
  theme: Theme; place: 'outside' | 'inside'; vars: Record<string, string>; fill: Fill; pet: 'clean' | 'dirty' | 'unknown';
  learn: 'none' | 'started' | 'done'; tags: Partial<Record<Spot, { text: string; alert?: boolean }>>;
  onDoor: () => void; onSpot: (spot: Spot | 'tablet') => void; quiet: boolean;
};

export function useCleanTheme(theme: Theme) {
  return useMemo(() => {
    const cover = 'xMidYMid slice';
    return {
      outside: { wide: cleanArt(theme.outside.wide, 'ow-', cover), tall: cleanArt(theme.outside.tall, 'ot-', cover), door: cleanArt(theme.outside.door.art, 'od-') },
      inside: { wide: cleanArt(theme.inside.wide, 'iw-', cover), tall: cleanArt(theme.inside.tall, 'it-', cover) },
      objects: Object.fromEntries(SPOTS.map((s) => [s, cleanArt(theme.inside.objects[s].art, `${s}-`)])) as Record<Spot, string>,
    };
  }, [theme]);
}

const Art = ({ html }: { html: string }) => useMemo(() => <span className="art" dangerouslySetInnerHTML={{ __html: html }} />, [html]);

export function Stage({ theme, place, vars, fill, pet, learn, tags, onDoor, onSpot, quiet }: StageProps) {
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight });
  const [opening, setOpening] = useState(false);
  const art = useCleanTheme(theme);

  useLayoutEffect(() => {
    const watch = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    watch.observe(root.current!);
    return () => watch.disconnect();
  }, []);

  const tall = size.w / size.h < 0.8;
  const unit = tall ? TALL : WIDE;
  const scale = Math.max(size.w / unit.w, size.h / unit.h);
  const shape = tall ? 'tall' : 'wide';

  useLayoutEffect(() => {
    for (const el of root.current!.querySelectorAll('[data-fill]')) el.textContent = fill[el.getAttribute('data-fill')!] ?? '';
  }, [fill, art, place, shape]);

  const boxStyle = ([x, y, w, h]: Box): CSSProperties => ({ left: `${(x / unit.w) * 100}%`, top: `${(y / unit.h) * 100}%`, width: `${(w / unit.w) * 100}%`, height: `${(h / unit.h) * 100}%` });
  const door = theme.outside.door[shape];

  function enter() {
    if (opening) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { onDoor(); return; }
    setOpening(true);
    setTimeout(() => { setOpening(false); onDoor(); }, 1150);
  }

  return (
    <div ref={root} className={`stage pet-is-${pet} learn-is-${learn}`} style={vars as CSSProperties} inert={quiet}>
      <div
        key={`${place}-${shape}`} className={`set ${place} ${opening ? 'opening' : ''}`}
        style={{ width: unit.w * scale, height: unit.h * scale, transformOrigin: `${((door[0] + door[2] / 2) / unit.w) * 100}% ${((door[1] + door[3] * 0.6) / unit.h) * 100}%` }}
      >
        <Art html={art[place][shape]} />
        {place === 'outside' ? (
          <button className="spot door" style={boxStyle(door)} onClick={enter} autoFocus>
            <Art html={art.outside.door} /><span className="tag">{theme.words.door}</span>
          </button>
        ) : SPOTS.map((s) => {
          const tag = tags[s];
          return (
            <button key={s} className={`spot ${s}`} style={boxStyle(theme.inside.objects[s][shape])} onClick={() => onSpot(s)}>
              <Art html={art.objects[s]} />{s === 'pet' && pet === 'dirty' && <Stink front />}
              <span className="tag">{theme.words[s]}{tag && <em className={tag.alert ? 'is-alert' : ''}>{tag.text}</em>}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
