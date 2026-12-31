import type { Theme } from '../lib/theme';
import { shiba } from './shiba';

type Paint = {
  id: string; name: string; blurb: string; dark: boolean; colors: Theme['colors'];
  sky: string; plaster: string; plaster2: string; burnt: string; burnt2: string; timber: string; timber2: string; cedar: string; cedar2: string; cedar3: string;
  glow: string; glow2: string; ground: string; ground2: string; noren: string; leaf: string; leaf2: string; trunk: string; pot: string; garden: string; cup: string; rain: boolean;
};

const seq = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
const rect = (x: number, y: number, w: number, h: number, fill: string, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
/** Repeatable "random" so the drawing never changes between builds. */
const wob = (i: number) => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;

const wall = (p: Paint, x: number, y: number, w: number, h: number, step = 34) =>
  rect(x, y, w, h, p.burnt) + seq(Math.ceil(w / step), (i) => rect(x + i * step, y, 3, h, p.burnt2) + (wob(i) > 0.55 ? rect(x + i * step + 9, y + wob(i + 9) * h * 0.6, 2, h * 0.3, p.burnt2, 'opacity=".5"') : ''));

const lamp = (p: Paint, x: number, drop: number, r = 44) =>
  `<g class="sway" style="transform-origin:${x}px 0px">${rect(x - 1.5, 0, 3, drop, p.burnt2)}<circle cx="${x}" cy="${drop + r}" r="${r * 2.5}" fill="${p.glow}" opacity="${p.dark ? 0.13 : 0.16}"/><ellipse cx="${x}" cy="${drop + r}" rx="${r}" ry="${r * 0.9}" fill="${p.glow2}"/>${seq(5, (i) => `<path d="M${x - r * [0.6, 0.88, 1, 0.88, 0.6][i]} ${drop + r * (0.34 + i * 0.33)}H${x + r * [0.6, 0.88, 1, 0.88, 0.6][i]}" stroke="${p.glow}" stroke-width="2.5"/>`)}${rect(x - r * 0.36, drop + r * 0.04, r * 0.72, 7, p.burnt2, 'rx="2"')}${rect(x - r * 0.36, drop + r * 1.86, r * 0.72, 7, p.burnt2, 'rx="2"')}</g>`;

/** A slim maple in a pot; base at (x, y). */
const tree = (p: Paint, x: number, y: number, s: number) => `<g transform="translate(${x} ${y}) scale(${s})">
<path d="M-4 -60C-10 -170 8 -230 -14 -330M-6 -190C20 -240 44 -260 60 -310M-8 -240C-40 -280 -58 -300 -70 -350" fill="none" stroke="${p.trunk}" stroke-width="10" stroke-linecap="round"/>
<g class="sway" style="transform-origin:0px -60px">${[[-70, -372, 52], [-20, -410, 60], [48, -372, 56], [82, -318, 40], [-104, -324, 38], [-36, -336, 50], [30, -316, 42]].map(([cx, cy, r], i) => `<ellipse cx="${cx}" cy="${cy}" rx="${r}" ry="${r * 0.72}" fill="${i % 2 ? p.leaf2 : p.leaf}"/>`).join('')}${seq(16, (i) => `<ellipse cx="${-120 + wob(i) * 230}" cy="${-430 + wob(i + 30) * 140}" rx="11" ry="6" transform="rotate(${wob(i + 60) * 180} ${-120 + wob(i) * 230} ${-430 + wob(i + 30) * 140})" fill="${i % 3 ? p.leaf : p.leaf2}"/>`)}</g>
<path d="M-46 -64H46L36 0H-36Z" fill="${p.pot}"/><path d="M-50 -74H50V-58H-50Z" fill="${p.pot}"/><path d="M-50 -58H50V-54H-50Z" fill="#000" opacity=".15"/></g>`;

const cup = (p: Paint, x: number, y: number, s = 1, fill = p.cup) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-22 -34H22C22 -12 16 0 0 0C-16 0 -22 -12 -22 -34Z" fill="${fill}"/><path d="M-22 -34H22V-27H-22Z" fill="#000" opacity=".1"/></g>`;
const jar = (p: Paint, x: number, y: number, fill: string, h = 62) => `<g transform="translate(${x} ${y})">${rect(-22, -h, 44, h, p.glow2, `rx="8" opacity="${p.dark ? 0.35 : 0.9}"`)}${rect(-19, -h * 0.62, 38, h * 0.62 - 3, fill, 'rx="6"')}${rect(-20, -h - 10, 40, 13, p.cedar3, 'rx="4"')}</g>`;
const kettle = (x: number, y: number, fill: string) => `<g transform="translate(${x} ${y})"><path d="M-34 0C-42 -30 -28 -52 0 -52C28 -52 42 -30 34 0Z" fill="${fill}"/><path d="M34 -22C54 -26 50 -52 70 -58" fill="none" stroke="${fill}" stroke-width="7" stroke-linecap="round"/><path d="M-30 -36C-66 -48 -66 -2 -34 -10" fill="none" stroke="${fill}" stroke-width="7"/><circle cy="-57" r="6" fill="${fill}"/></g>`;

const rainFall = (p: Paint, w: number, h: number) => p.rain ? `<g class="rain" stroke="#b9c8da" stroke-width="2.4" stroke-linecap="round" opacity=".35">${seq(70, (i) => { const x = wob(i) * w, y = wob(i + 100) * h; return `<path d="M${x.toFixed(0)} ${y.toFixed(0)}l-5 34"/>`; })}</g>` : '';

function shopWindow(p: Paint, x: number, y: number, w: number, h: number) {
  const shelf = y + h * 0.4, bar = y + h * 0.8, m = x + w / 2;
  return rect(x - 16, y - 16, w + 32, h + 32, p.cedar2) + rect(x, y, w, h, p.glow2) + rect(x, y, w, h, p.glow, 'opacity=".45"')
    + rect(x + 26, shelf, w - 52, 8, p.cedar2, 'opacity=".75"')
    + `<g opacity=".8">${cup(p, x + w * 0.16, shelf, 0.9, p.cedar)}${cup(p, x + w * 0.28, shelf, 0.9, p.cedar2)}${jar(p, x + w * 0.72, shelf, p.cedar2, 54)}${jar(p, x + w * 0.84, shelf, p.leaf, 54)}</g>`
    + `<g><path d="M${m - 60} ${y}V${y + 38}" stroke="${p.burnt2}" stroke-width="3"/><path d="M${m - 92} ${y + 66}C${m - 88} ${y + 28} ${m - 32} ${y + 28} ${m - 28} ${y + 66}Z" fill="${p.burnt}"/></g>`
    // A pair of ears over the counter: someone is already in.
    + `<g transform="translate(${m - 47} ${bar - 92}) scale(.62)"><path d="M10 78C4 46 8 20 18 10C34 16 54 30 60 44Z M140 78C146 46 142 20 132 10C116 16 96 30 90 44Z M75 34C36 34 10 56 8 92C6 130 20 150 34 160H116C130 150 144 130 142 92C140 56 114 34 75 34Z" fill="var(--coat,#cb8447)"/><path d="M75 100C68 88 46 88 30 98C18 106 8 104 8 100C10 134 24 152 34 160H116C126 152 140 134 142 100C142 104 132 106 120 98C104 88 82 88 75 100Z" fill="var(--cream,#fbefdc)"/><circle cx="46" cy="92" r="6" fill="#2b211c"/><circle cx="104" cy="92" r="6" fill="#2b211c"/><ellipse cx="75" cy="107" rx="9" ry="6.5" fill="#2b211c"/></g>`
    + rect(x, bar, w, h * 0.2, p.cedar) + rect(x, bar, w, 8, p.cedar3, 'opacity=".6"')
    + seq(2, (i) => rect(x + (w / 3) * (i + 1) - 5, y, 10, h, p.cedar2)) + rect(x, y + h * 0.24, w, 8, p.cedar2)
    + `<path d="M${x + 14} ${y + h * 0.7}L${x + w * 0.24} ${y + h * 0.3}" stroke="#fff" stroke-width="10" opacity=".16" stroke-linecap="round"/>`;
}

const awning = (p: Paint, x: number, y: number, w: number) =>
  `<path d="M${x} ${y + 60}L${x + 46} ${y}H${x + w - 46}L${x + w} ${y + 60}Z" fill="${p.burnt2}"/>${seq(Math.floor((w - 100) / 38), (i) => `<path d="M${x + 60 + i * 38} ${y + 4}L${x + 46 + i * 38 * ((w - 40) / (w - 80))} ${y + 58}" stroke="${p.burnt}" stroke-width="4"/>`)}${rect(x, y + 60, w, 14, p.cedar2)}${rect(x, y + 74, w, 16, '#000', 'opacity=".18"')}`;

const sign = (p: Paint, x: number, y: number, r: number) =>
  `<g><path d="M${x - r - 26} ${y - r - 14}H${x + 8}M${x} ${y - r - 14}V${y - r}" stroke="${p.burnt2}" stroke-width="6" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="${r}" fill="${p.glow2}"/><circle cx="${x}" cy="${y}" r="${r - 7}" fill="none" stroke="${p.cedar2}" stroke-width="2.5"/><g transform="translate(${x} ${y + r * 0.34}) scale(${r / 48})">${cup(p, 0, 0, 0.9, p.noren)}<path class="steam" d="M-8 -42c-6 -8 6 -12 0 -20M8 -42c-6 -8 6 -12 0 -20" fill="none" stroke="${p.noren}" stroke-width="4" stroke-linecap="round"/></g></g>`;

const paving = (p: Paint, w: number, y: number, h: number) =>
  rect(0, y, w, h, p.ground) + rect(0, y, w, 10, '#000', 'opacity=".14"') + seq(26, (i) => { const row = i % 4, s = 0.6 + row * 0.35; return `<ellipse cx="${(i * 97 + wob(i) * 60) % (w + 80) - 30}" cy="${y + 34 + row * (h / 4.4)}" rx="${46 * s + wob(i + 5) * 26}" ry="${9 * s + 3}" fill="${p.ground2}"/>`; });

const bench = (p: Paint, x: number, y: number, w: number) => rect(x, y - 62, w, 16, p.cedar, 'rx="3"') + rect(x, y - 50, w, 5, '#000', 'opacity=".18"') + rect(x + 18, y - 46, 14, 46, p.cedar2) + rect(x + w - 32, y - 46, 14, 46, p.cedar2) + `<g transform="translate(${x + w * 0.7} ${y - 62})"><path d="M-38 0C-42 -14 -30 -18 0 -18C30 -18 42 -14 38 0Z" fill="${p.noren}"/></g>`;

const outsideWide = (p: Paint) => `<svg viewBox="0 0 1600 1000">${rect(0, 0, 1600, 1000, p.sky)}
${rect(0, 150, 1600, 690, p.plaster)}${wall(p, 930, 150, 670, 690)}
${rect(0, 150, 1600, 26, '#000', 'opacity=".12"')}
<path d="M-20 96H1620V150H-20Z" fill="${p.burnt2}"/>${seq(42, (i) => `<path d="M${i * 40 - 10} 150V112a20 16 0 0 1 40 0V150Z" fill="${p.burnt}"/>`)}
${shopWindow(p, 170, 360, 400, 330)}${rect(150, 712, 440, 18, p.cedar3)}
${rect(0, 790, 930, 50, p.plaster2)}
${awning(p, 610, 262, 380)}
${sign(p, 1086, 366, 50)}
${rect(1180, 330, 270, 210, p.cedar2)}${rect(1192, 342, 246, 186, p.glow2)}${rect(1192, 342, 246, 186, p.glow, 'opacity=".4"')}${seq(9, (i) => rect(1192 + i * 28, 342, 9, 186, p.cedar))}
${paving(p, 1600, 840, 160)}
${bench(p, 1110, 862, 230)}${tree(p, 1440, 886, 1.06)}
<g transform="translate(118 872)"><path d="M-30 -52H30L23 0H-23Z" fill="${p.pot}"/><path d="M0 -52C-40 -76 -44 -100 -28 -112C-20 -92 -8 -76 0 -52C2 -96 12 -116 26 -124C32 -100 16 -72 0 -52C20 -70 38 -76 52 -70C42 -56 20 -50 0 -52Z" fill="${p.leaf}"/></g>
${rainFall(p, 1600, 1000)}</svg>`;

const outsideTall = (p: Paint) => `<svg viewBox="0 0 900 1600">${rect(0, 0, 900, 1600, p.sky)}
${rect(0, 300, 900, 1020, p.plaster)}${wall(p, 596, 300, 304, 1020)}
<path d="M-20 238H920V300H-20Z" fill="${p.burnt2}"/>${seq(24, (i) => `<path d="M${i * 40 - 10} 300V256a20 16 0 0 1 40 0V300Z" fill="${p.burnt}"/>`)}${rect(0, 300, 900, 26, '#000', 'opacity=".12"')}
${shopWindow(p, -40, 420, 350, 330)}${rect(-60, 772, 392, 18, p.cedar3)}
${sign(p, 700, 520, 58)}
${awning(p, 180, 620, 540).replace('<path', '<g transform="translate(0 60)"><path')}</g>
${rect(0, 1266, 596, 54, p.plaster2)}
${paving(p, 900, 1320, 280)}
${tree(p, 780, 1372, 1.18)}
<g transform="translate(110 1360) scale(1.3)"><path d="M-30 -52H30L23 0H-23Z" fill="${p.pot}"/><path d="M0 -52C-40 -76 -44 -100 -28 -112C-20 -92 -8 -76 0 -52C2 -96 12 -116 26 -124C32 -100 16 -72 0 -52C20 -70 38 -76 52 -70C42 -56 20 -50 0 -52Z" fill="${p.leaf}"/></g>
${rainFall(p, 900, 1600)}</svg>`;

/** 340 × 500, bottom edge on the ground. */
const door = (p: Paint) => {
  const leaf = (x: number, side: string) => `<g data-slide="${side}">${rect(x, 30, 155, 456, p.cedar)}${rect(x + 12, 44, 131, 330, p.glow2)}${rect(x + 12, 44, 131, 330, p.glow, 'opacity=".5"')}${seq(3, (i) => rect(x + 12, 124 + i * 80, 131, 6, p.cedar))}${rect(x + 74, 44, 6, 330, p.cedar)}${rect(x + 12, 392, 131, 82, p.cedar2)}${rect(side === 'left' ? x + 132 : x + 14, 250, 9, 60, p.burnt2, 'rx="4"')}</g>`;
  return `<svg viewBox="0 0 340 500">${rect(0, 10, 340, 490, p.cedar2)}${rect(15, 30, 310, 456, p.glow)}${rect(15, 380, 310, 106, p.cedar, 'opacity=".55"')}${leaf(15, 'left')}${leaf(170, 'right')}
${rect(4, 26, 332, 9, p.burnt2, 'rx="4"')}<g class="noren">${seq(4, (i) => `<path d="M${18 + i * 77} 32H${93 + i * 77}V${146 + (i % 2) * 3}C${76 + i * 77} 152 ${40 + i * 77} 142 ${18 + i * 77} 149Z" fill="${p.noren}"/>`)}<g fill="none" stroke="${p.dark ? '#e8dcc0' : '#f4f1e4'}" stroke-width="5" stroke-linecap="round"><circle cx="170" cy="88" r="30"/><path d="M154 86H186C186 100 180 106 170 106C160 106 154 100 154 86ZM170 78c-4 -5 4 -8 0 -13" stroke-width="4" stroke-linejoin="round"/></g></g>
${rect(-10, 484, 360, 16, p.ground2)}</svg>`;
};

const gardenWindow = (p: Paint, x: number, y: number, w: number, h: number) =>
  rect(x - 14, y - 14, w + 28, h + 28, p.cedar2) + rect(x, y, w, h, p.garden)
  + `<g opacity=".9"><circle cx="${x + w * 0.76}" cy="${y + h * 0.24}" r="${h * 0.1}" fill="${p.glow2}" opacity="${p.dark ? 0.8 : 0.6}"/><path d="M${x} ${y + h}V${y + h * 0.74}C${x + w * 0.2} ${y + h * 0.6} ${x + w * 0.36} ${y + h * 0.66} ${x + w * 0.5} ${y + h * 0.76}C${x + w * 0.7} ${y + h * 0.64} ${x + w * 0.86} ${y + h * 0.68} ${x + w} ${y + h * 0.78}V${y + h}Z" fill="${p.leaf2}"/>${[0.14, 0.26, 0.42].map((f, i) => `<path d="M${x + w * f} ${y + h}V${y + 4}" stroke="${p.leaf}" stroke-width="${9 - i}"/><path d="M${x + w * f} ${y + h * (0.22 + i * 0.1)}c26 -18 46 -14 58 0c-20 8 -40 8 -58 0M${x + w * f} ${y + h * (0.42 + i * 0.06)}c-24 -14 -40 -10 -50 4c18 6 34 6 50 -4" fill="${p.leaf}"/>`).join('')}</g>`
  + rect(x + w / 2 - 5, y, 10, h, p.cedar2) + rect(x, y + h * 0.5 - 4, w, 8, p.cedar2);

const shelf = (p: Paint, x: number, y: number, w: number) => rect(x, y, w, 14, p.cedar) + rect(x, y + 14, w, 9, '#000', 'opacity=".12"') + rect(x + 34, y + 14, 8, 26, p.cedar2) + rect(x + w - 42, y + 14, 8, 26, p.cedar2);

const books = (p: Paint, x: number, y: number) => [[p.noren, 74], [p.cedar3, 62], [p.leaf, 80], [p.plaster2, 68], [p.colors.alert, 58]].map(([c, h], i) => rect(x + i * 19, y - Number(h), 17, Number(h), String(c), 'rx="2"')).join('');

const counter = (p: Paint, w: number, y: number, top: number, h: number) =>
  rect(0, y, w, top, p.cedar3) + seq(7, (i) => `<path d="M0 ${y + 6 + i * (top / 7)}C${w * 0.3} ${y + wob(i) * 10 + i * (top / 7)} ${w * 0.6} ${y + 8 + i * (top / 7)} ${w} ${y + wob(i + 4) * 8 + i * (top / 7)}" stroke="${p.cedar}" stroke-width="1.6" fill="none" opacity=".4"/>`)
  + rect(0, y + top, w, 20, p.cedar) + rect(0, y + top + 20, w, h, p.timber) + rect(0, y + top + 20, w, 18, '#000', 'opacity=".2"') + seq(Math.ceil(w / 44), (i) => rect(i * 44, y + top + 20, 4, h, p.timber2));

const insideWide = (p: Paint) => `<svg viewBox="0 0 1600 1000">${rect(0, 0, 1600, 720, p.plaster)}${rect(0, 520, 1600, 200, p.plaster2)}${rect(0, 512, 1600, 10, p.cedar)}
${gardenWindow(p, 150, 170, 300, 270)}
${shelf(p, 560, 306, 440)}${cup(p, 604, 306)}${cup(p, 660, 306, 1, p.noren)}${cup(p, 716, 306)}${jar(p, 790, 306, p.timber)}${jar(p, 846, 306, p.leaf)}${kettle(932, 306, p.burnt)}
${shelf(p, 1130, 250, 330)}${books(p, 1172, 250)}${cup(p, 1318, 250, 1, p.pot)}<g transform="translate(1398 250)">${rect(-20, -34, 40, 34, p.cup, 'rx="6"')}<path d="M0 -34C-20 -60 -26 -74 -18 -86C-8 -74 -2 -56 0 -34C2 -64 10 -82 24 -90C26 -72 14 -50 0 -34Z" fill="${p.leaf}"/></g>
${lamp(p, 520, 60, 42)}${lamp(p, 1064, 84, 42)}
${counter(p, 1600, 690, 92, 230)}</svg>`;

const insideTall = (p: Paint) => `<svg viewBox="0 0 900 1600">${rect(0, 0, 900, 1000, p.plaster)}${rect(0, 730, 900, 260, p.plaster2)}${rect(0, 722, 900, 10, p.cedar)}
${gardenWindow(p, 96, 250, 280, 300)}
${shelf(p, 440, 330, 390)}${cup(p, 640, 330)}${cup(p, 694, 330, 1, p.noren)}${jar(p, 758, 330, p.leaf)}
${lamp(p, 408, 50, 40)}
${counter(p, 900, 980, 370, 300)}</svg>`;

/** Folded menu card, 190 × 240. */
const menu = (p: Paint) => `<svg viewBox="0 0 190 240"><ellipse cx="95" cy="232" rx="88" ry="7" fill="#000" opacity=".16"/><path d="M150 26L182 40V228L150 232Z" fill="${p.cedar2}"/><path d="M12 14H152V232H12Z" fill="${p.noren}"/><path d="M24 26H140V220H24Z" fill="${p.colors.paper}"/><text x="82" y="62" text-anchor="middle" font-size="25" font-weight="700" font-family="'Shippori Mincho',serif" fill="${p.colors.ink}">Menu</text><path d="M58 74H106" stroke="${p.colors.accent}" stroke-width="3"/><g font-size="17" font-family="'Zen Maru Gothic',sans-serif" font-weight="700" fill="${p.colors.ink}"><text x="36" y="104" data-fill="mod1"></text><text x="36" y="130" data-fill="mod2"></text><text x="36" y="156" data-fill="mod3"></text><text x="36" y="182" data-fill="mod4"></text></g><path d="M36 200H128" stroke="${p.colors.line}" stroke-width="2" stroke-dasharray="2 5" stroke-linecap="round"/></svg>`;

/** Standing wooden board, 330 × 300, with the next three notices on it. */
const board = (p: Paint) => `<svg viewBox="0 0 330 300"><ellipse cx="165" cy="292" rx="150" ry="7" fill="#000" opacity=".16"/><path d="M46 250L30 292H52L66 250ZM284 250L300 292H278L264 250Z" fill="${p.timber}"/>${rect(8, 14, 314, 240, p.colors.wood, 'rx="6"')}${seq(3, (i) => rect(8, 72 + i * 60, 314, 3, '#000', 'opacity=".16"'))}${rect(8, 14, 314, 8, '#fff', 'opacity=".14" rx="4"')}<g fill="${p.timber}"><circle cx="24" cy="30" r="4"/><circle cx="306" cy="30" r="4"/><circle cx="24" cy="238" r="4"/><circle cx="306" cy="238" r="4"/></g><text x="165" y="56" text-anchor="middle" font-size="25" font-weight="700" font-family="'Shippori Mincho',serif" fill="${p.colors.woodInk}">Coming up</text><g font-family="'Klee One',cursive" font-weight="600" fill="${p.colors.woodInk}">${[1, 2, 3].map((n) => `<text x="26" y="${36 + n * 60}" font-size="21" data-fill="next${n}"></text><text x="26" y="${55 + n * 60}" font-size="16.5" opacity=".9" data-fill="when${n}"></text>`).join('')}</g></svg>`;

const notepad = (p: Paint) => `<svg viewBox="0 0 220 150"><path d="M14 146L48 36H210L200 146Z" fill="#000" opacity=".14"/><path d="M8 138L42 30H206L196 138Z" fill="${p.colors.paper2}"/><path d="M10 130L43 24H206L197 130Z" fill="${p.colors.paper}"/><g stroke="${p.colors.line}" stroke-width="2.5"><path d="M38 58H198M32 76H196M27 94H194M21 112H192"/></g><g fill="none" stroke="${p.colors.soft}" stroke-width="3.4" stroke-linecap="round"><path d="M62 54c10 -6 14 4 24 -2s16 2 28 -1M56 72c14 -5 20 4 34 -1s26 2 44 -2M52 90c12 -6 22 3 34 -1"/></g><path d="M43 24H206L205 34H40Z" fill="${p.noren}"/><g stroke="${p.burnt2}" stroke-width="4" stroke-linecap="round">${seq(8, (i) => `<path d="M${56 + i * 20} 16V34"/>`)}</g><g transform="translate(150 128) rotate(-34)"><path d="M0 -6H74V6H0Z" fill="${p.colors.accent}"/><path d="M0 -6L-18 0L0 6Z" fill="${p.glow2}"/><path d="M-12 -2L-18 0L-12 2Z" fill="${p.burnt2}"/><path d="M74 -6H84V6H74Z" fill="${p.cedar2}"/></g></svg>`;

/** Wooden name plates on a rail, one per site. */
const plates = (p: Paint) => `<svg viewBox="0 0 330 190">${rect(0, 12, 330, 12, p.cedar2, 'rx="5"')}${seq(5, (i) => { const x = 14 + i * 63, h = 128 + (i % 2) * 12; return `<g class="sway" style="transform-origin:${x + 25}px 18px;animation-delay:${-i * 0.9}s"><path d="M${x + 25} 14V36" stroke="${p.burnt2}" stroke-width="3"/>${rect(x, 34, 50, h, i % 2 ? p.colors.wood : p.cedar3, 'rx="4"')}${rect(x, 34 + h - 5, 50, 5, '#000', 'opacity=".14" rx="3"')}<circle cx="${x + 25}" cy="44" r="4" fill="${p.burnt2}"/><text transform="translate(${x + 25} ${40 + h / 2 + 8}) rotate(90)" text-anchor="middle" dominant-baseline="central" font-size="17" font-weight="600" font-family="'Klee One',cursive" fill="${i % 2 ? p.colors.woodInk : p.burnt2}" data-fill="link${i + 1}"></text></g>`; })}</svg>`;

/** Daruma: one eye is painted in when studying starts, the other when every lesson is done. */
const daruma = (p: Paint) => `<svg viewBox="0 0 150 160"><ellipse cx="75" cy="152" rx="58" ry="6" fill="#000" opacity=".18"/><g class="nod"><path d="M75 6C30 6 8 44 8 86C8 126 32 152 75 152C118 152 142 126 142 86C142 44 118 6 75 6Z" fill="${p.colors.alert}"/><path d="M75 30C42 30 28 50 30 72C32 92 50 100 75 100C100 100 118 92 120 72C122 50 108 30 75 30Z" fill="#f8ead6"/><path d="M34 54C44 38 60 40 70 52M116 54C106 38 90 40 80 52" fill="none" stroke="#2b211c" stroke-width="8" stroke-linecap="round"/><circle cx="55" cy="70" r="11" fill="#fff" stroke="#2b211c" stroke-width="2.5"/><circle cx="95" cy="70" r="11" fill="#fff" stroke="#2b211c" stroke-width="2.5"/><circle class="learn-started" cx="55" cy="70" r="6.5" fill="#2b211c"/><circle class="learn-done" cx="95" cy="70" r="6.5" fill="#2b211c"/><path d="M66 88C72 92 78 92 84 88" fill="none" stroke="#2b211c" stroke-width="3" stroke-linecap="round"/><g fill="none" stroke="#e7bd5c" stroke-width="5" stroke-linecap="round"><path d="M75 112V142M58 116C54 126 56 136 62 142M92 116C96 126 94 136 88 142M34 108C32 118 36 128 42 134M116 108C118 118 114 128 108 134"/></g></g></svg>`;

function build(p: Paint): Theme {
  return {
    format: 'semester-cafe-theme-1', id: p.id, name: p.name, blurb: p.blurb, dark: p.dark, colors: p.colors,
    fonts: { display: 'mincho', body: 'maru', hand: 'klee' },
    words: { door: 'Slide the door open', pet: 'Grooming', menu: 'Modules', board: 'Deadlines', notepad: 'Extracurriculars', links: 'My sites', learn: 'Study progress' },
    outside: { wide: outsideWide(p), tall: outsideTall(p), door: { art: door(p), wide: [630, 352, 340, 500], tall: [220, 754, 460, 580] } },
    inside: {
      wide: insideWide(p), tall: insideTall(p),
      objects: {
        links: { art: plates(p), wide: [1130, 300, 330, 190], tall: [460, 398, 330, 190] },
        board: { art: board(p), wide: [200, 462, 330, 300], tall: [76, 682, 384, 349] },
        learn: { art: daruma(p), wide: [548, 622, 128, 138], tall: [478, 200, 124, 132] },
        pet: { art: shiba, wide: [690, 400, 300, 360], tall: [496, 664, 316, 379] },
        menu: { art: menu(p), wide: [1026, 532, 184, 232], tall: [124, 1098, 180, 227] },
        notepad: { art: notepad(p), wide: [1240, 632, 214, 146], tall: [452, 1132, 270, 184] },
      },
    },
  };
}

export const kissaten = build({
  id: 'kissaten', name: 'Morning kissaten', blurb: 'Pale plaster, cedar and an indigo noren, just after opening.', dark: false,
  colors: { paper: '#f7f6ef', paper2: '#e9e9df', ink: '#26302f', soft: '#5a6562', line: '#cfd2c6', accent: '#34506e', accentInk: '#f7f6ef', wood: '#8f5a35', wood2: '#754627', woodInk: '#fffaf0', good: '#4f6b3f', alert: '#b8402f' },
  sky: '#cfdcd9', plaster: '#e8e8de', plaster2: '#d6d8cc', burnt: '#3a3835', burnt2: '#282624', timber: '#6e4a30', timber2: '#5a3b26', cedar: '#a8744a', cedar2: '#7d5233', cedar3: '#cfa177',
  glow: '#f3c97e', glow2: '#fdf0d0', ground: '#b9bcb2', ground2: '#a6aaa0', noren: '#34506e', leaf: '#6f8a55', leaf2: '#8fa66f', trunk: '#5c4433', pot: '#8c8f86', garden: '#dbe8df', cup: '#fbfaf3', rain: false,
});

export const rainyNight = build({
  id: 'rainy-night', name: 'Rainy evening', blurb: 'The same café after dark, lamps on and rain against the eaves.', dark: true,
  colors: { paper: '#232c36', paper2: '#2d3843', ink: '#f1ebdd', soft: '#b6bdc0', line: '#46535f', accent: '#e3b062', accentInk: '#1d242c', wood: '#6d4630', wood2: '#57371f', woodInk: '#fbf0dc', good: '#a5bd84', alert: '#e2745c' },
  sky: '#141b25', plaster: '#3b4650', plaster2: '#323c46', burnt: '#1f2226', burnt2: '#121417', timber: '#40291b', timber2: '#321f14', cedar: '#7a4f32', cedar2: '#523321', cedar3: '#9a6a45',
  glow: '#f0b45c', glow2: '#fbdc9f', ground: '#26303a', ground2: '#35424e', noren: '#7c2f2a', leaf: '#4d6848', leaf2: '#3b5440', trunk: '#33261d', pot: '#55606a', garden: '#1b2733', cup: '#d9d2c0', rain: true,
});
