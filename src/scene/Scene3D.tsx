import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { SPOTS, type Spot } from '../lib/theme';
import viewsJson from './cafe/views.json';
import { matrix, Painter, point, project, type Cam, type Layer, type View } from './gl';
import type { Fill, StageProps } from './Stage';

const VIEWS = viewsJson as unknown as Record<string, View>;
const FILES = import.meta.glob<string>('./cafe/*.webp', { eager: true, query: '?url', import: 'default' });
const file = (name: string) => FILES[`./cafe/${name}.webp`];
/** Cut from the same renders, for the tablet's overview. */
export const wallPicture = file('inside-wide-room'), sitesPicture = file('inside-tall-room');
export const petPicture = (dirty: boolean) => file(dirty ? 'pet-dirty' : 'pet-clean');
/** How far the camera may wander, and the point it keeps looking at, in metres. */
const ROAM = { outside: { x: 0.85, y: 0.26, pivot: 7 }, inside: { x: 0.24, y: 0.1, pivot: 3.3 } };
const ENTER_MS = 1900;
type Place = 'outside' | 'inside';
type Ready = { key: string; view: View; layers: Layer[]; quads: Map<string, { canvas: HTMLCanvasElement; layer: Layer }> };
const smooth = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };

/** Chalk on the board, ink on the menu and in the notebook: always what is really in the app. */
function write(name: string, c: HTMLCanvasElement, fill: Fill, tall: boolean) {
  const g = c.getContext('2d')!, { width: w, height: h } = c, hand = "'Klee One', cursive"; g.clearRect(0, 0, w, h); g.textBaseline = 'alphabetic';
  const fit = (text: string, size: number, room: number, weight = 600) => { do g.font = `${weight} ${size}px ${hand}`; while (g.measureText(text).width > room && (size -= 2) > 10); };
  if (name === 'board') {
    const s = tall ? 1.25 : 1; g.fillStyle = 'rgba(247,242,228,.94)'; fit('Coming up', 66 * s, w); g.fillText('Coming up', 24, 78 * s); g.strokeStyle = 'rgba(247,242,228,.55)'; g.lineWidth = 3; g.beginPath(); g.moveTo(24, 102 * s); g.quadraticCurveTo(w / 2, 94 * s, w - 24, 101 * s); g.stroke();
    const top = 120 * s, step = (h - top) / 3;
    for (let i = 1; i <= 3; i++) {
      const y = top + step * (i - 1) + step * 0.52, what = fill[`next${i}`], when = fill[`when${i}`]; if (!what) continue;
      g.fillStyle = 'rgba(250,246,234,.95)'; fit(what, 54 * s, tall ? w - 48 : w * 0.6); g.fillText(what, 24, y);
      if (when) { g.fillStyle = 'rgba(244,203,132,.95)'; fit(when, 38 * s, tall ? w - 48 : w * 0.34); g.textAlign = tall ? 'left' : 'right'; g.fillText(when, tall ? 24 : w - 24, tall ? y + 46 * s : y); g.textAlign = 'left'; }
    }
  } else if (name === 'menu') {
    g.fillStyle = '#2f2a24'; g.textAlign = 'center'; fit('Modules', 74, w * 0.8); g.fillText('Modules', w / 2, 120); g.fillRect(w * 0.3, 148, w * 0.4, 3);
    for (let i = 1; i <= 4; i++) { const t = fill[`mod${i}`]; if (t) { fit(t, 64, w * 0.84, 400); g.fillText(t, w / 2, 150 + i * 98); } }
    g.textAlign = 'left';
  } else if (name === 'tablet') order(g, w, h);
  else if (name === 'notepad') {
    g.strokeStyle = 'rgba(80,110,140,.35)'; g.lineWidth = 2; for (let y = 90; y < h; y += 62) { g.beginPath(); g.moveTo(20, y); g.lineTo(w - 20, y); g.stroke(); }
    g.fillStyle = '#37414d'; for (let i = 1; i <= 5; i++) { const t = fill[`jot${i}`]; if (t) { g.font = `600 40px ${hand}`; g.fillText(t, 26, 82 + (i - 1) * 62, w - 46); } }
  }
}

/** What the tablet shows while nobody is using it: the café's till, ready to take an order. */
function order(g: CanvasRenderingContext2D, w: number, h: number) {
  const sans = "'Hanken Grotesk Variable', system-ui, sans-serif", u = w / 1000, box = (x: number, y: number, bw: number, bh: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.roundRect(x * u, y * u, bw * u, bh * u, r * u); g.fill(); };
  const text = (t: string, x: number, y: number, size: number, c: string, weight = 600, align: CanvasTextAlign = 'left') => { g.fillStyle = c; g.textAlign = align; g.font = `${weight} ${size * u}px ${sans}`; g.fillText(t, x * u, y * u); };
  g.fillStyle = '#eceff0'; g.fillRect(0, 0, w, h); text('New order', 34, 66, 42, '#15191b', 700);
  ['Drinks', 'Food', 'Sweets'].forEach((t, i) => { box(290 + i * 124, 28, 114, 48, 24, i ? '#dbe0e2' : '#15191b'); text(t, 347 + i * 124, 60, 24, i ? '#3c4447' : '#fff', 600, 'center'); });
  const H = h / u, gh = (H - 104 - 28) / 3;
  [['Flat white', '5.50', '#c8b6a4'], ['Matcha', '6.50', '#a9c08a'], ['Hojicha', '6.00', '#b59a86'], ['Cold brew', '6.00', '#8f8a86'], ['Yuzu soda', '5.00', '#d9d58c'], ['Earl grey', '4.50', '#a7b6c4'], ['Milk tea', '5.00', '#cdb9a8'], ['Cocoa', '5.50', '#a58577'], ['Oat latte', '6.50', '#d3cabb']].forEach(([t, p, c], i) => {
    const x = 34 + (i % 3) * 208, y = 104 + Math.floor(i / 3) * gh; box(x, y, 196, gh - 12, 18, '#fff'); box(x + 10, y + 10, 176, gh - 88, 12, c);
    g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.arc((x + 98) * u, (y + 10 + (gh - 88) / 2) * u, Math.min(38, (gh - 100) / 2) * u, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc((x + 98) * u, (y + 10 + (gh - 88) / 2) * u, Math.min(28, (gh - 120) / 2) * u, 0, 7); g.fill();
    text(t, x + 14, y + gh - 48, 24, '#15191b'); text(p, x + 14, y + gh - 23, 20, '#667074', 500);
  });
  box(668, 0, 332, H, 0, '#fff'); text('Table 4', 696, 66, 34, '#15191b', 700); [['1  Flat white', '5.50'], ['1  Matcha', '6.50'], ['2  Dog biscuit', '4.00']].forEach(([a, p], i) => { text(a, 696, 136 + i * 56, 25, '#2b3235', 500); text(p, 972, 136 + i * 56, 25, '#2b3235', 500, 'right'); });
  g.strokeStyle = '#d5dadc'; g.lineWidth = 2 * u; g.beginPath(); g.moveTo(696 * u, (H - 158) * u); g.lineTo(972 * u, (H - 158) * u); g.stroke(); text('Total', 696, H - 114, 28, '#15191b', 700); text('16.00', 972, H - 114, 28, '#15191b', 700, 'right'); box(696, H - 88, 276, 62, 31, '#2f6f68'); text('Send order', 834, H - 48, 27, '#fff', 700, 'center'); g.textAlign = 'left';
}

const load = async (url: string) => { const img = new Image(); img.decoding = 'async'; img.src = url; await img.decode(); return img; };

export function Scene3D({ theme, place, vars, fill, pet, tags, onDoor, onSpot, quiet }: StageProps) {
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [tall, setTall] = useState(innerWidth / innerHeight < 0.8);
  const [flat, setFlat] = useState(false); // no WebGL here: show the same pictures without the movement
  const [shown, setShown] = useState<Place | null>(null);
  const [entering, setEntering] = useState(false);
  const live = useRef({ place, fill, pet, quiet, tall, tilt: [0, 0], at: [0, 0], entered: 0, arrived: 0, kick: () => {} });
  Object.assign(live.current, { place, fill, pet, quiet, tall });
  const calm = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  const key = `${place}-${tall ? 'tall' : 'wide'}`, view = VIEWS[key];

  useEffect(() => {
    const el = root.current!, cv = canvas.current!, now = live.current;
    let painter: Painter;
    try { const gl = cv.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true }); if (!gl) throw 0; painter = new Painter(gl); } catch { setFlat(true); return; }
    const sets = new Map<string, Ready | Promise<Ready>>();
    let frame = 0, stop = false, last = 0, drag: [number, number] | null = null;
    const mark: Partial<Record<Place, boolean>> = {};

    const prepare = (k: string) => {
      const had = sets.get(k); if (had) return had;
      const v = VIEWS[k];
      const job = Promise.all(v.layers.map((l) => load(file(`${k}-${l.name}`)))).then(async (images) => {
        await Promise.all([document.fonts?.load("600 40px 'Klee One'"), document.fonts?.load("600 40px 'Hanken Grotesk Variable'")]).catch(() => {});
        const layers: Layer[] = [];
        for (const [i, l] of v.layers.entries()) { if (stop) break; layers.push(painter.layer(v, l, images[i])); await new Promise((r) => setTimeout(r)); } // one at a time, so the page stays responsive
        const quads = new Map(Object.entries(v.quads).map(([n, q]) => {
          const c = document.createElement('canvas'), len = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); c.width = n === 'board' ? (k.endsWith('tall') ? 900 : 1300) : n === 'tablet' ? 1000 : 480; c.height = Math.round((c.width * len(q[0], q[2])) / len(q[0], q[1]));
          return [n, { canvas: c, layer: painter.quad(n, q, c) }] as const;
        }));
        const ready = { key: k, view: v, layers, quads }; sets.set(k, ready); text(ready); return ready;
      });
      sets.set(k, job); job.catch(() => { if (!stop) setFlat(true); }); return job;
    };
    const text = (r: Ready) => { const { gl } = painter; for (const [n, q] of r.quads) { write(n, q.canvas, now.fill, r.key.endsWith('tall')); gl.bindTexture(gl.TEXTURE_2D, q.layer.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, q.canvas); gl.generateMipmap(gl.TEXTURE_2D); } };
    now.kick = () => { for (const r of sets.values()) if (!(r instanceof Promise)) text(r); ask(); };

    const ask = () => { if (!frame && !stop) frame = requestAnimationFrame(tick); };
    function tick(t: number) {
      frame = 0; const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t;
      const where = now.place, k = `${where}-${now.tall ? 'tall' : 'wide'}`, r = sets.get(k);
      const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
      if (!r || r instanceof Promise) { void prepare(k); (r ?? sets.get(k) as Promise<Ready>)?.then(ask, () => {}); return; }
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
      if (!mark[where]) { mark[where] = true; setShown(where); void prepare(`${where === 'outside' ? 'inside' : 'outside'}-${now.tall ? 'tall' : 'wide'}`); if (where === 'inside' && !now.arrived) now.arrived = t; }
      const roam = ROAM[where], drift = calm || now.quiet ? 0 : 1, s = t / 1000;
      const aim = [now.tilt[0] + drift * 0.16 * Math.sin(s * 0.35), now.tilt[1] + drift * 0.14 * Math.sin(s * 0.27 + 1)];
      const ease = calm ? 1 : 1 - Math.exp(-dt * 4.5); now.at = now.at.map((a, i) => a + (aim[i] - a) * ease);
      const cam: Cam = { x: now.at[0] * roam.x, y: now.at[1] * roam.y, z: 0, pivot: roam.pivot, zoom: 1.05 };
      let alpha = 1, slide = 0;
      if (where === 'outside' && now.entered) {
        const e = (t - now.entered) / ENTER_MS, go = smooth((e - 0.2) / 0.8), door = r.view.spots.door!, [dx] = point(r.view, (door.box[0] + door.box[2]) / 2, 0.5, door.z);
        slide = smooth(e / 0.42) * 1.24; cam.x += (dx - cam.x) * smooth((e - 0.1) / 0.6); cam.y *= 1 - go; cam.z = -go * (door.z - 0.15); cam.pivot += 60 * smooth((e - 0.05) / 0.4); alpha = 1 - smooth((e - 0.66) / 0.3);
      }
      if (where === 'inside' && now.arrived) { const a = calm ? 1 : Math.min(1, (t - now.arrived) / 1300), left = (1 - a) ** 3; cam.zoom = 1.05 * (1 + left * 0.1); alpha = smooth(a / 0.35); }
      const m = matrix(r.view, cam, w, h); painter.begin(cv.width, cv.height);
      for (const l of r.layers) {
        if ((l.name === 'dirty') !== (now.pet === 'dirty') && (l.name === 'dirty' || l.name === 'clean')) continue;
        painter.draw(l, m, alpha, l.name === 'door' ? [slide, 0, 0] : undefined);
        for (const [n, q] of r.quads) if ((n === 'board' ? 'room' : n === 'tablet' ? n : 'things') === l.name) painter.draw(q.layer, m, alpha);
      }
      for (const b of el.querySelectorAll<HTMLElement>('.spot')) {
        const spot = r.view.spots[b.dataset.spot as Spot]; if (!spot) continue; const [u0, v0, u1, v1] = spot.box, a = project(m, point(r.view, u0, v0, spot.z)), z = project(m, point(r.view, u1, v1, spot.z));
        b.style.transform = `translate(${(a[0] * w).toFixed(1)}px, ${(a[1] * h).toFixed(1)}px)`; b.style.width = `${((z[0] - a[0]) * w).toFixed(1)}px`; b.style.height = `${((z[1] - a[1]) * h).toFixed(1)}px`;
        const tag = b.lastElementChild as HTMLElement; if (tag) { const mid = a[0] * w + tag.offsetLeft, half = tag.offsetWidth / 2 + 8; tag.style.translate = `calc(-50% + ${Math.max(0, half - mid) - Math.max(0, mid + half - w)}px) 0`; }
      }
      const moving = Math.abs(aim[0] - now.at[0]) + Math.abs(aim[1] - now.at[1]) > 0.002;
      if (!document.hidden && (drift || moving || alpha < 1 || (now.entered && where === 'outside'))) ask();
    }

    const turn = (x: number, y: number) => { now.tilt = [Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y))]; ask(); };
    const move = (e: PointerEvent) => {
      if (now.quiet) return;
      if (e.pointerType === 'mouse') turn((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      else if (drag) { turn(now.tilt[0] - ((e.clientX - drag[0]) / innerWidth) * 2.6, now.tilt[1] + ((e.clientY - drag[1]) / innerHeight) * 2.6); drag = [e.clientX, e.clientY]; }
    };
    const down = (e: PointerEvent) => { if (e.pointerType !== 'mouse') drag = [e.clientX, e.clientY]; }, up = () => { drag = null; };
    const lost = (e: Event) => { e.preventDefault(); stop = true; setFlat(true); };
    const size = new ResizeObserver(() => { setTall(el.clientWidth / el.clientHeight < 0.8); ask(); }); size.observe(el);
    addEventListener('pointermove', move); el.addEventListener('pointerdown', down); addEventListener('pointerup', up); addEventListener('pointercancel', up); document.addEventListener('visibilitychange', ask); cv.addEventListener('webglcontextlost', lost);
    ask();
    return () => { stop = true; cancelAnimationFrame(frame); size.disconnect(); removeEventListener('pointermove', move); el.removeEventListener('pointerdown', down); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); document.removeEventListener('visibilitychange', ask); cv.removeEventListener('webglcontextlost', lost); };
  }, [calm]);

  useEffect(() => { live.current.kick(); }, [fill, pet, place, quiet, tall]);
  useLayoutEffect(() => { if (place === 'outside') { live.current.entered = 0; live.current.arrived = 0; } else live.current.arrived ||= shown ? performance.now() : 0; }, [place, shown]);

  function enter() {
    if (entering) return;
    if (calm || flat) { onDoor(); return; }
    setEntering(true); live.current.entered = performance.now(); live.current.kick();
    setTimeout(() => { setEntering(false); onDoor(); }, ENTER_MS);
  }

  const still = flat ? flatStyle(view, root.current) : null;
  const spotStyle = (s: Spot | 'door' | 'tablet'): CSSProperties | undefined => {
    const b = view.spots[s]?.box; if (!still || !b) return undefined;
    return { left: still.x + b[0] * still.w, top: still.y + b[1] * still.h, width: (b[2] - b[0]) * still.w, height: (b[3] - b[1]) * still.h };
  };
  const waiting = !flat && !shown;
  return (
    <div ref={root} className={`stage real pet-is-${pet} ${entering ? 'is-entering' : ''} ${waiting ? 'is-waiting' : ''}`} style={vars as CSSProperties} inert={quiet}>
      <canvas ref={canvas} hidden={flat} aria-hidden="true" />
      {still && view.layers.filter((l) => l.name !== (pet === 'dirty' ? 'clean' : 'dirty')).map((l) => <img key={l.name} alt="" src={file(`${key}-${l.name}`)} style={{ left: still.x + l.box[0] * still.w, top: still.y + l.box[1] * still.h, width: (l.box[2] - l.box[0]) * still.w }} />)}
      {waiting && <p className="soon" role="status">Opening the café…</p>}
      {place === 'outside' ? <button key="door" data-spot="door" className="spot door" style={spotStyle('door')} onClick={enter} autoFocus><span className="tag">{theme.words.door}</span></button> : ([...SPOTS, 'tablet'] as const).map((s) => {
        if (s === 'tablet') return <button key={s} data-spot={s} className="spot tablet-spot" style={spotStyle(s)} onClick={() => onSpot(s)}><span className="tag">Overview</span></button>;
        const tag = tags[s];
        return <button key={s} data-spot={s} className={`spot ${s}`} style={spotStyle(s)} onClick={() => onSpot(s)}>{s === 'pet' && pet === 'clean' && <Sparkles />}<span className="tag">{theme.words[s]}{tag && <em className={tag.alert ? 'is-alert' : ''}>{tag.text}</em>}</span></button>;
      })}
    </div>
  );
}

const Sparkles = () => <span className="sparkles" aria-hidden="true">{[[6, 10, 20, 0], [44, -6, 15, 0.7], [72, 20, 22, 1.3], [94, 48, 14, 1.9], [-3, 54, 13, 2.3]].map(([x, y, s, d]) => <svg key={d} viewBox="-10 -10 20 20" style={{ left: `${x}%`, top: `${y}%`, width: s, animationDelay: `${d}s` }}><path d="M0-10C1-2 2-1 10 0 2 1 1 2 0 10-1 2-2 1-10 0-2-1-1-2 0-10Z" fill="#fffbe6" /></svg>)}</span>;

function flatStyle(view: View, el: HTMLElement | null) {
  const W = el?.clientWidth ?? innerWidth, H = el?.clientHeight ?? innerHeight, w = Math.max(W, H * view.aspect), h = w / view.aspect;
  return { w, h, x: (W - w) / 2, y: (H - h) / 2 };
}
