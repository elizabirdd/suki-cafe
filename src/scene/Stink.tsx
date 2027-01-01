/** Cartoon stink for a pet that is due a wash: wobbling green fumes, little puffs and two flies,
 *  kept to the back and tail so the face stays clear.
 *  Fills its parent, which needs a position. With reduced motion it stays as a still drawing. */
const WAVES = ['M82 22c-8-8 8-15 0-24s7-13 1-19', 'M110 38c-10-10 10-18 0-28s10-18 0-28 5-9 1-14', 'M140 68c-10-10 10-18 0-28s10-18 0-28 8-14 1-22', 'M170 98c-9-9 9-17 0-27s9-17 0-27 8-14 2-22'];
const PUFFS = [[96, 20, 0.8], [125, 40, 0.95], [155, 70, 1], [190, 92, 0.85]];
/** For a pet that faces forward (the drawn themes, or someone's own photo): around the head and sides instead. */
const FRONT_WAVES = ['M6 132c-9-9 9-17 0-27s9-17 0-27 8-14 2-22', 'M70 18c-9-9 9-16 0-25s7-13 1-19', 'M130 18c-9-9 9-16 0-25s7-13 1-19', 'M194 132c-9-9 9-17 0-27s9-17 0-27 8-14 2-22'];
const FRONT_PUFFS = [[14, 150, 0.9], [100, 8, 0.9], [22, 46, 0.7], [180, 50, 0.8]];
const Fly = ({ n }: { n: number }) => <g className={`fly fly-${n}`}><g><ellipse className="wing" cx="-3" cy="-5" rx="3.2" ry="5" transform="rotate(-28 -3 -5)" /><ellipse className="wing" cx="3" cy="-5" rx="3.2" ry="5" transform="rotate(28 3 -5)" /><ellipse cx="0" cy="0" rx="4.6" ry="3.6" fill="#23281d" /><circle cx="4.4" cy="-.6" r="2.3" fill="#23281d" /><circle cx="5.3" cy="-1.3" r=".8" fill="#fff" /></g></g>;

export const Stink = ({ front = false }: { front?: boolean }) => (
  <svg className={front ? 'stink is-front' : 'stink'} viewBox="0 0 200 160" preserveAspectRatio={front ? 'xMidYMin' : 'xMidYMid'} aria-hidden="true">
    {(front ? FRONT_WAVES : WAVES).map((d, i) => <g key={d} className="fume" style={{ animationDelay: `${i * -0.85}s` }}><path d={d} stroke="#3f5a17" strokeWidth="9.5" /><path d={d} stroke="#a9d23c" strokeWidth="5.5" /><path d={d} stroke="#e3f59a" strokeWidth="1.5" transform="translate(-1.2 0)" /></g>)}
    {(front ? FRONT_PUFFS : PUFFS).map(([x, y, s], i) => <g key={x} transform={`translate(${x} ${y}) scale(${s})`}><path className="puff" style={{ animationDelay: `${i * -0.7}s` }} d="M-9 6a6 6 0 0 1-1-11A8 8 0 0 1 4-9a6.5 6.5 0 0 1 7 9 5 5 0 0 1-4 7z" fill="#bfe057" stroke="#3f5a17" strokeWidth="2" strokeLinejoin="round" /></g>)}
    <Fly n={1} /><Fly n={2} />
  </svg>
);
