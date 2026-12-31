/** viewBox 0 0 300 360. Parts marked pet-dirty / pet-clean are shown to match the last wash. */
const star = (x: number, y: number, r: number, delay: number) =>
  `<g transform="translate(${x} ${y})"><path class="twinkle" style="animation-delay:${delay}s" d="M0 ${-r}C${r * 0.12} ${-r * 0.3} ${r * 0.3} ${-r * 0.12} ${r} 0C${r * 0.3} ${r * 0.12} ${r * 0.12} ${r * 0.3} 0 ${r}C${-r * 0.12} ${r * 0.3} ${-r * 0.3} ${r * 0.12} ${-r} 0C${-r * 0.3} ${-r * 0.12} ${-r * 0.12} ${-r * 0.3} 0 ${-r}Z" fill="#fff3c9" stroke="#e2b64f" stroke-width="2.5" stroke-linejoin="round"/></g>`;

export const shiba = `<svg viewBox="0 0 300 360">
<ellipse cx="150" cy="349" rx="112" ry="9" fill="#000" opacity=".16"/>
<g class="wag"><path d="M214 292C262 296 288 262 280 226C273 196 238 190 226 212C217 230 232 246 246 238" fill="none" stroke="var(--coat,#cb8447)" stroke-width="34" stroke-linecap="round"/><path d="M226 285C258 284 272 256 266 232" fill="none" stroke="var(--cream,#fbefdc)" stroke-width="11" stroke-linecap="round" opacity=".9"/></g>
<path d="M150 140C100 140 78 196 68 262C60 316 66 348 104 350H196C234 348 240 316 232 262C222 196 200 140 150 140Z" fill="var(--coat,#cb8447)"/>
<path d="M70 300C70 272 100 268 108 300C114 326 108 346 96 350C74 350 68 332 70 300Z" fill="var(--coat2,#b87239)"/>
<path d="M230 300C230 272 200 268 192 300C186 326 192 346 204 350C226 350 232 332 230 300Z" fill="var(--coat2,#b87239)"/>
<path d="M150 158C118 162 106 206 112 254C118 292 134 306 150 306C166 306 182 292 188 254C194 206 182 162 150 158Z" fill="var(--cream,#fbefdc)"/>
<path d="M112 250C110 290 112 320 112 344H146V262Z" fill="var(--coat,#cb8447)"/><path d="M188 250C190 290 188 320 188 344H154V262Z" fill="var(--coat,#cb8447)"/>
<path d="M111 306H147V338C147 354 108 354 108 338Z" fill="var(--cream,#fbefdc)"/><path d="M189 306H153V338C153 354 192 354 192 338Z" fill="var(--cream,#fbefdc)"/>
<path d="M121 340V348M133 340V348M167 340V348M179 340V348" stroke="#7a5638" stroke-width="2.4" stroke-linecap="round" opacity=".6"/>
<path d="M92 172C120 196 180 196 208 172L212 188C200 200 178 206 166 210L150 240L134 210C122 206 100 200 88 188Z" fill="var(--scarf,#34506e)"/>
<path d="M134 210L150 240L166 210C156 213 144 213 134 210Z" fill="#000" opacity=".12"/>
<g fill="#fff" opacity=".85"><circle cx="112" cy="194" r="2.6"/><circle cx="130" cy="199" r="2.6"/><circle cx="150" cy="201" r="2.6"/><circle cx="170" cy="199" r="2.6"/><circle cx="188" cy="194" r="2.6"/><circle cx="150" cy="218" r="2.6"/></g>
<g class="nod">
<path d="M66 98C58 58 64 24 78 14C96 18 124 38 134 58Z" fill="var(--coat,#cb8447)"/><path d="M234 98C242 58 236 24 222 14C204 18 176 38 166 58Z" fill="var(--coat,#cb8447)"/>
<path d="M78 80C74 56 76 40 82 32C93 37 106 48 113 58Z" fill="#f0c9ab"/><path d="M222 80C226 56 224 40 218 32C207 37 194 48 187 58Z" fill="#f0c9ab"/>
<path d="M150 40C106 40 76 62 66 98C58 130 72 160 104 174C120 181 136 184 150 184C164 184 180 181 196 174C228 160 242 130 234 98C224 62 194 40 150 40Z" fill="var(--coat,#cb8447)"/>
<path d="M150 124C142 106 116 104 94 118C78 128 66 126 65 122C66 148 82 166 104 174C120 181 136 184 150 184C164 184 180 181 196 174C218 166 234 148 235 122C234 126 222 128 206 118C184 104 158 106 150 124Z" fill="var(--cream,#fbefdc)"/>
<ellipse cx="117" cy="84" rx="10" ry="6.5" transform="rotate(-14 117 84)" fill="var(--cream,#fbefdc)"/><ellipse cx="183" cy="84" rx="10" ry="6.5" transform="rotate(14 183 84)" fill="var(--cream,#fbefdc)"/>
<g class="blink"><ellipse cx="112" cy="111" rx="7.5" ry="8.5" fill="#2b211c"/><ellipse cx="188" cy="111" rx="7.5" ry="8.5" fill="#2b211c"/><circle cx="114.5" cy="108" r="2.4" fill="#fff"/><circle cx="190.5" cy="108" r="2.4" fill="#fff"/></g>
<ellipse cx="90" cy="140" rx="12" ry="7" fill="#f0a98c" opacity=".55"/><ellipse cx="210" cy="140" rx="12" ry="7" fill="#f0a98c" opacity=".55"/>
<path d="M139 127C139 121 161 121 161 127C161 135 154 139 150 139C146 139 139 135 139 127Z" fill="#2b211c"/>
<path d="M150 139V147M150 147C146 156 132 157 127 149M150 147C154 156 168 157 173 149" fill="none" stroke="#2b211c" stroke-width="3.4" stroke-linecap="round"/>
<path class="pet-clean" d="M141 154C142 167 158 167 159 154C155 157 152 154 150 150C148 154 145 157 141 154Z" fill="#e88c82"/>
</g>
<g class="pet-dirty">
<g fill="#6b4c33" opacity=".5"><path d="M84 146C92 140 106 146 104 156C100 166 84 164 82 156C78 154 80 148 84 146Z"/><path d="M196 62C206 58 216 66 212 74C206 82 192 78 190 70C190 66 192 63 196 62Z"/><path d="M80 230C92 222 104 232 100 246C96 258 78 256 76 244C72 240 74 233 80 230Z"/><path d="M200 246C214 240 226 252 220 266C212 276 196 270 196 258C194 252 196 248 200 246Z"/><path d="M134 262C146 256 160 262 158 274C152 284 134 282 132 272C130 268 131 264 134 262Z"/><path d="M110 326C120 320 134 324 146 322V340C146 354 109 354 108 339Z"/><path d="M155 332C166 326 180 332 191 328V340C190 354 154 353 154 340Z"/></g>
<g fill="none" stroke="var(--coat2,#b87239)" stroke-width="5" stroke-linecap="round"><path d="M140 42C136 32 138 26 144 22"/><path d="M150 40C150 28 154 22 162 20"/><path d="M160 42C164 34 170 32 176 34"/><path d="M68 236C58 236 54 230 52 224"/><path d="M66 252C56 254 50 250 46 246"/></g>
<g transform="translate(126 34) rotate(-24)"><path d="M0 0C10 -16 30 -16 38 -4C28 8 10 10 0 0Z" fill="#8a9a5b"/><path d="M0 0C12 -4 24 -5 36 -4" stroke="#5f6d3c" stroke-width="2" fill="none"/></g>
<g fill="none" stroke="#8a6d52" stroke-width="4" stroke-linecap="round" opacity=".7" class="waft"><path d="M34 176C26 166 42 158 34 146"/><path d="M18 192C10 182 26 174 18 162"/><path d="M262 172C254 162 270 154 262 142"/></g>
</g>
<g class="pet-clean">${star(40, 92, 17, 0)}${star(262, 60, 13, 0.7)}${star(270, 150, 9, 1.3)}${star(28, 214, 10, 1.7)}${star(56, 34, 8, 1)}</g>
</svg>`;

export const COATS: Record<string, { name: string; vars: Record<string, string> }> = {
  red: { name: 'Red', vars: { '--coat': '#cb8447', '--coat2': '#b87239', '--cream': '#fbefdc' } },
  sesame: { name: 'Sesame', vars: { '--coat': '#94714f', '--coat2': '#6f543c', '--cream': '#f3e6d2' } },
  black: { name: 'Black and tan', vars: { '--coat': '#3a332f', '--coat2': '#2a2421', '--cream': '#ecd0a8' } },
  cream: { name: 'Cream', vars: { '--coat': '#ecd6b0', '--coat2': '#dcc297', '--cream': '#fffaf0' } },
};
