import foodSheet from './food.webp';
import type { Fill } from './Stage';

/** The two printed things on the counter that carry food photos: the A-frame menu and the till's screen. */
const FOOD = ['latte', 'matcha', 'hojicha', 'strawberry', 'coldbrew', 'yuzu', 'croissant', 'pudding', 'dango', 'onigiri'] as const;
type Food = (typeof FOOD)[number];
let sheet: HTMLImageElement | undefined;
export async function loadFood() {
  if (sheet) return;
  const img = new Image(); img.src = foodSheet; await img.decode(); sheet = img;
}
const photo = (g: CanvasRenderingContext2D, name: Food, x: number, y: number, size: number) => { const i = FOOD.indexOf(name), c = (sheet?.width ?? 0) / 5; if (sheet) g.drawImage(sheet, (i % 5) * c, Math.floor(i / 5) * c, c, c, x, y, size, size); };
const MONO = "'DM Mono', ui-monospace, monospace", SANS = "'Hanken Grotesk Variable', system-ui, sans-serif";

/** The modules, set like a café's poster: photos and module cells take turns in a grid. */
export function poster(g: CanvasRenderingContext2D, w: number, h: number, fill: Fill) {
  const ink = '#131312', m = w * 0.05, mods = Array.from({ length: 7 }, (_, i) => [fill[`mod${i + 1}`], fill[`modname${i + 1}`], fill[`modwhen${i + 1}`]]).filter((x) => x[0]) as string[][];
  const put = (t: string, x: number, y: number, size: number, room: number, weight = 400, align: CanvasTextAlign = 'left') => { do g.font = `${weight} ${size}px ${MONO}`; while (g.measureText(t).width > room && (size -= 1) > 8); g.textAlign = align; g.fillText(t, x, y); return size; };
  g.fillStyle = '#f7f6f1'; g.fillRect(0, 0, w, h); g.fillStyle = ink;
  const head = w * 0.122; put('MENU', m, m + head * 0.84, head, w * 0.4); put('MODULES', w - m, m + head * 0.84, head, w * 0.58, 400, 'right'); g.textAlign = 'left';
  const cols = mods.length > 4 ? 3 : 2, rows = mods.length > 6 ? 5 : 4, top = m + head * 1.22, foot = h - m * 1.9, cw = (w - m * 2) / cols, ch = (foot - top) / rows, pics: Food[] = ['matcha', 'croissant', 'latte', 'strawberry', 'dango', 'coldbrew', 'pudding', 'onigiri'];
  let text = 0, pic = 0; g.strokeStyle = 'rgba(19,19,18,.55)'; g.lineWidth = Math.max(1.5, w / 480);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x = m + c * cw, y = top + r * ch; g.strokeRect(x, y, cw, ch);
    if ((r + c) % 2 === 0) { g.fillStyle = '#0c0c0b'; g.fillRect(x, y, cw, ch); const s = Math.min(cw, ch) * 0.98; photo(g, pics[pic++ % pics.length], x + (cw - s) / 2, y + (ch - s) / 2, s); continue; }
    const mod = mods[text++]; if (!mod) continue; const p = cw * 0.055, size = cols === 2 ? cw * 0.225 : cw * 0.24; g.fillStyle = ink;
    const got = put(mod[0].toUpperCase(), x + p, y + p + size * 0.8, size, cw - p * 2, 500); let ty = y + p + got * 0.8 + size * 0.62; const small = size * 0.4;
    g.font = `400 ${small}px ${MONO}`; const room = cw - p * 2, step = small * 1.2, most = Math.max(1, Math.floor((y + ch - p * 1.3 - step * (mod[2] ? 1.1 : 0) - ty) / step) + 1), lines: string[] = [];
    for (const word of (mod[1] ?? '').split(' ')) { const last = lines.at(-1); if (last !== undefined && g.measureText(`${last} ${word}`).width <= room) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word); }
    if (lines.length > most) { lines.length = most; let end = lines[most - 1]; while (g.measureText(`${end}…`).width > room) end = end.slice(0, -1); lines[most - 1] = `${end}…`; }
    for (const line of lines) { g.fillText(line, x + p, ty, room); ty += step; }
    if (mod[2]) put(mod[2], x + p, y + ch - p * 1.3, small, cw - p * 2);
  }
  g.fillStyle = ink; put('@SEMESTER_CAFE', m, h - m * 0.75, w * 0.034, w * 0.6);
  // a paw, where a café would put its mark
  const px = w - m * 1.5, py = h - m * 0.95, s = w * 0.013; g.beginPath(); g.ellipse(px, py + s * 0.9, s * 1.5, s * 1.2, 0, 0, 7); for (const [a, b] of [[-1.9, -0.3], [-0.7, -1.4], [0.7, -1.4], [1.9, -0.3]]) { g.moveTo(px + a * s, py + b * s); g.ellipse(px + a * s, py + b * s, s * 0.55, s * 0.75, 0, 0, 7); } g.fill();
}

/** What the tablet shows while nobody is using it: the café's till, halfway through an order. */
export function till(g: CanvasRenderingContext2D, w: number, h: number) {
  const u = w / 1400, H = h / u; g.save(); g.scale(u, u); g.beginPath(); g.roundRect(0, 0, 1400, H, 42); g.clip();
  const box = (x: number, y: number, bw: number, bh: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, bw, bh, r); g.fill(); };
  const text = (t: string, x: number, y: number, size: number, c: string, weight = 600, align: CanvasTextAlign = 'left') => { g.fillStyle = c; g.textAlign = align; g.font = `${weight} ${size}px ${SANS}`; g.fillText(t, x, y); };
  const green = '#24483b', ink = '#1b201d', soft = '#767d78'; g.fillStyle = '#f3f2ee'; g.fillRect(0, 0, 1400, H);
  // side rail
  g.fillStyle = green; g.fillRect(0, 0, 112, H); box(18, 148, 76, 76, 22, 'rgba(255,255,255,.18)'); g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = g.lineJoin = 'round';
  const icon = (y: number, d: string) => { g.save(); g.translate(34, y); g.stroke(new Path2D(d)); g.restore(); };
  icon(34, 'M4 14H34V26C34 36 28 42 19 42S4 36 4 26ZM34 18C46 16 46 32 33 31M12 6V2M20 6V0M28 6V2'); icon(164, 'M4 4H18V18H4ZM28 4H42V18H28ZM4 28H18V42H4ZM28 28H42V42H28Z'); g.globalAlpha = 0.65; icon(268, 'M8 2H36V42L29 37L22 42L15 37L8 42ZM15 13H29M15 23H29'); icon(368, 'M4 42V24M17 42V8M30 42V18M43 42V2'); icon(H - 84, 'M22 14A8 8 0 1 0 22 30A8 8 0 1 0 22 14M22 2V7M22 37V42M2 22H7M37 22H42M8 8L11 11M33 33L36 36M36 8L33 11M11 33L8 36'); g.globalAlpha = 1;
  // shelves of things to order
  text('New order', 150, 82, 50, ink, 700); ['Popular', 'Coffee', 'Matcha', 'Sweets'].reduce((x, t, i) => { g.font = `600 27px ${SANS}`; const bw = g.measureText(t).width + 46; box(x, 114, bw, 54, 27, i ? '#e3e2dc' : ink); text(t, x + 23, 150, 27, i ? '#4a514d' : '#fff'); return x + bw + 12; }, 150);
  const items: [Food, string, string, number?][] = [['latte', 'Flat white', '5.50'], ['matcha', 'Iced matcha latte', '6.50', 1], ['hojicha', 'Hojicha latte', '6.00'], ['strawberry', 'Berry matcha', '7.00'], ['coldbrew', 'Cold brew', '5.50'], ['croissant', 'Butter croissant', '4.50', 1], ['pudding', 'Purin', '5.00', 2], ['dango', 'Dango', '4.00'], ['onigiri', 'Onigiri', '4.50']];
  const gap = 18, cw = (1400 - 112 - 420 - 38 * 2 - gap * 2) / 3, top = 196, ch = (H - top - 32 - gap * 2) / 3;
  items.forEach(([food, name, price, n], i) => {
    const x = 150 + (i % 3) * (cw + gap), y = top + Math.floor(i / 3) * (ch + gap); box(x, y, cw, ch, 24, '#fff'); box(x + 8, y + 8, cw - 16, ch - 84, 18, ['#ece7df', '#e4ebdc', '#eee3da', '#f3e2e2', '#e6e1dc', '#f2e8d8', '#f4ead2', '#efe4e6', '#e2e9e0'][i]);
    const s = Math.min(cw - 16, ch - 76) * 1.04; photo(g, food, x + (cw - s) / 2, y + 8 + (ch - 84 - s) / 2, s); text(name, x + 18, y + ch - 42, 25, ink, 650); text(`$${price}`, x + 18, y + ch - 14, 23, soft, 500);
    if (n) { g.strokeStyle = green; g.lineWidth = 5; g.beginPath(); g.roundRect(x, y, cw, ch, 24); g.stroke(); box(x + cw - 62, y + 16, 46, 46, 23, green); text(String(n), x + cw - 39, y + 49, 28, '#fff', 700, 'center'); }
  });
  // the order so far
  const X = 980; g.fillStyle = '#fff'; g.fillRect(X, 0, 420, H); text('Table 4', X + 34, 82, 42, ink, 700); box(X + 252, 44, 134, 50, 25, '#e4ebe4'); text('Dine in', X + 319, 78, 25, green, 600, 'center');
  ([['matcha', 'Iced matcha latte', 'Oat milk', '6.50'], ['croissant', 'Butter croissant', 'Warmed', '4.50'], ['pudding', 'Purin', 'x 2', '10.00']] as [Food, string, string, string][]).forEach(([food, name, note, price], i) => { const y = 130 + i * 122; box(X + 34, y, 96, 96, 20, '#f0eee8'); photo(g, food, X + 37, y + 3, 90); text(name, X + 146, y + 40, 24, ink, 650); text(note, X + 146, y + 74, 23, soft, 500); text(price, X + 386, y + 74, 25, ink, 650, 'right'); });
  const B = H - 300; g.strokeStyle = '#dddcd6'; g.lineWidth = 3; g.setLineDash([10, 9]); g.beginPath(); g.moveTo(X + 34, B); g.lineTo(X + 386, B); g.stroke(); g.setLineDash([]);
  text('Subtotal', X + 34, B + 52, 26, soft, 500); text('21.00', X + 386, B + 52, 26, soft, 500, 'right'); text('Total', X + 34, B + 112, 38, ink, 700); text('$21.00', X + 386, B + 112, 42, ink, 700, 'right'); box(X + 34, H - 146, 352, 108, 30, green); text('Charge $21.00', X + 210, H - 79, 38, '#fff', 700, 'center');
  // light from the window on the glass
  const shine = g.createLinearGradient(0, 0, 1400, H); shine.addColorStop(0, 'rgba(255,255,255,.20)'); shine.addColorStop(0.34, 'rgba(255,255,255,.05)'); shine.addColorStop(0.345, 'rgba(255,255,255,0)'); shine.addColorStop(1, 'rgba(20,30,40,.06)'); g.fillStyle = shine; g.fillRect(0, 0, 1400, H); g.restore(); g.textAlign = 'left';
}
