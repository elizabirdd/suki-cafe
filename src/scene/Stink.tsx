import { useId } from 'react';

/** Stink for a pet that is due a wash, in the same light touch as the sparkles: see-through wisps, a faint haze and two small flies,
 *  kept to the back and tail so the face stays clear.
 *  Fills its parent, which needs a position. With reduced motion it stays as a still drawing. */
const WAVES = ['M82 22c-8-8 8-15 0-24s7-13 1-19', 'M110 38c-10-10 10-18 0-28s10-18 0-28 5-9 1-14', 'M140 68c-10-10 10-18 0-28s10-18 0-28 8-14 1-22', 'M170 98c-9-9 9-17 0-27s9-17 0-27 8-14 2-22'];
const PUFFS = [[96, 20, 0.8], [125, 40, 0.95], [155, 70, 1], [190, 92, 0.85]];
/** For a pet that faces forward (the drawn themes, or someone's own photo): around the head and sides instead. */
const FRONT_WAVES = ['M6 132c-9-9 9-17 0-27s9-17 0-27 8-14 2-22', 'M70 18c-9-9 9-16 0-25s7-13 1-19', 'M130 18c-9-9 9-16 0-25s7-13 1-19', 'M194 132c-9-9 9-17 0-27s9-17 0-27 8-14 2-22'];
const FRONT_PUFFS = [[14, 150, 0.9], [100, 8, 0.9], [22, 46, 0.7], [180, 50, 0.8]];
const Fly = ({ n }: { n: number }) => <g className={`fly fly-${n}`}><g><g transform="scale(.5)"><ellipse className="wing" cx="-3" cy="-5" rx="3.2" ry="5" transform="rotate(-28 -3 -5)" /><ellipse className="wing" cx="3" cy="-5" rx="3.2" ry="5" transform="rotate(28 3 -5)" /><ellipse cx="0" cy="0" rx="4.6" ry="3.6" fill="#23281d" /><circle cx="4.4" cy="-.6" r="2.3" fill="#23281d" /><circle cx="5.3" cy="-1.3" r=".8" fill="#fff" /></g></g></g>;

/** Dark purple, brown, and a little dark green. */
const TINTS = ['#4b2a5c', '#5a3a22', '#4b2a5c', '#38472a'];

export function Stink({ front = false }: { front?: boolean }) {
  const id = useId();
  return (
    <svg className={front ? 'stink is-front' : 'stink'} viewBox="0 0 200 160" preserveAspectRatio={front ? 'xMidYMin' : 'xMidYMid'} aria-hidden="true">
      <defs>{TINTS.map((c, i) => <g key={i}>
        <linearGradient id={`${id}w${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c} stopOpacity="0" /><stop offset=".35" stopColor={c} stopOpacity=".75" /><stop offset=".7" stopColor={c} stopOpacity=".65" /><stop offset="1" stopColor={c} stopOpacity="0" /></linearGradient>
        <radialGradient id={`${id}h${i}`}><stop offset="0" stopColor={c} stopOpacity=".38" /><stop offset=".55" stopColor={c} stopOpacity=".16" /><stop offset="1" stopColor={c} stopOpacity="0" /></radialGradient>
      </g>)}</defs>
      {(front ? FRONT_PUFFS : PUFFS).map(([x, y, s], i) => <g key={x} transform={`translate(${x} ${y}) scale(${s})`}><ellipse className="puff" style={{ animationDelay: `${i * -1.1}s` }} rx="17" ry="13" fill={`url(#${id}h${(i + 1) % 4})`} /></g>)}
      {(front ? FRONT_WAVES : WAVES).map((d, i) => <g key={d} className="fume" style={{ animationDelay: `${i * -1.15}s` }}><path d={d} stroke={`url(#${id}w${i})`} strokeWidth="7" opacity=".3" /><path d={d} stroke={`url(#${id}w${i})`} strokeWidth="2.6" /></g>)}
      <Fly n={1} /><Fly n={2} />
    </svg>
  );
}
