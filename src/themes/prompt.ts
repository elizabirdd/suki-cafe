/** Copied by people who want their own theme. Kept in one place so the app and docs/THEME_PROMPT.md always match. */
export const THEME_PROMPT = `I use an app called Semester Café. It shows two illustrated scenes, an outside with a door and an inside with six objects to click, and it can load a custom theme from one JSON file.

I've attached one or more pictures of the look I want. Please make me that theme file.

First, look closely at my pictures: the place, the light, the materials, the colours, the line style, how busy or calm it is. Then draw both scenes yourself as flat vector art (SVG) in that spirit. Don't trace or embed the pictures. If they show a person, leave them out. If my pictures show a pet, draw that pet.

WHAT TO GIVE BACK
One downloadable file called theme.json, holding a single JSON object in exactly this shape:

{
  "format": "semester-cafe-theme-1",
  "name": "short name",
  "blurb": "one sentence about the place",
  "dark": false,
  "colors": {
    "paper": "#rrggbb",     panels
    "paper2": "#rrggbb",    a second panel tone, close to paper
    "ink": "#rrggbb",       main text
    "soft": "#rrggbb",      quieter text
    "line": "#rrggbb",      thin dividers
    "accent": "#rrggbb",    buttons
    "accentInk": "#rrggbb", text on accent
    "wood": "#rrggbb",      background of the deadlines board
    "wood2": "#rrggbb",     a darker tone of wood
    "woodInk": "#rrggbb",   text on wood
    "good": "#rrggbb",      done
    "alert": "#rrggbb"      late
  },
  "fonts": { "display": "mincho", "body": "maru", "hand": "klee" },
  "words": { "door": "", "pet": "", "menu": "", "board": "", "notepad": "", "links": "", "learn": "" },
  "outside": {
    "wide": "<svg viewBox='0 0 1600 1000'>…</svg>",
    "tall": "<svg viewBox='0 0 900 1600'>…</svg>",
    "door": { "art": "<svg viewBox='…'>…</svg>", "wide": [x, y, width, height], "tall": [x, y, width, height] }
  },
  "inside": {
    "wide": "<svg viewBox='0 0 1600 1000'>…</svg>",
    "tall": "<svg viewBox='0 0 900 1600'>…</svg>",
    "objects": {
      "pet":     { "art": "<svg viewBox='…'>…</svg>", "wide": [x, y, width, height], "tall": [x, y, width, height] },
      "menu":    { same shape },
      "board":   { same shape },
      "notepad": { same shape },
      "links":   { same shape },
      "learn":   { same shape }
    }
  }
}

(The notes beside the colours are for you. JSON has no comments, so leave them out.)

THE SCENES
- "wide" is for laptops and "tall" is for phones. Compose each one properly; don't just crop.
- The wide and tall drawings are backdrops only: walls, sky, furniture, the surface things stand on. Don't draw the door or the six objects there, because the app places those on top using the [x, y, width, height] boxes, measured in the backdrop's own units.
- The edges get cropped on some screens. Keep every box inside x 150 to 1450, y 80 to 900 in wide, and x 60 to 840, y 230 to 1370 in tall.
- Objects must stand on something, must not overlap, and need about 45 units of free space underneath for a name tag. Make each at least 130 wide in tall.

THE DOOR AND THE SIX OBJECTS
You choose what each one looks like, as long as it suits the place.
- door: how you go in. Parts inside <g data-slide="left"> and <g data-slide="right"> slide apart when it is clicked.
- pet: the pet. Put extra marks for "needs a wash" in <g class="pet-dirty"> (a few smudges, a leaf) and marks for "freshly washed" in <g class="pet-clean"> (sparkles). The app shows one or the other.
- menu: opens my modules. Something like a menu, book or timetable.
- board: opens my deadlines. Something with a flat face to write on.
- notepad: opens my club to-do list.
- links: opens my websites. Something like name plates, keys or postcards.
- learn: opens my study progress. A small keepsake. Parts with class "learn-started" appear once I have begun studying, and "learn-done" once I finish.

LIVE TEXT
Add empty <text> elements with these attributes and the app fills them in. Leave room for about 24 characters:
- on board: data-fill="next1", "when1", "next2", "when2", "next3", "when3" (what is due and when)
- on menu: data-fill="mod1" to "mod4" (module codes, about 8 characters)
- on links: data-fill="link1" to "link5" (site names, about 8 characters)

MOVEMENT (optional, keep it gentle)
Add class="sway", "twinkle", "steam", "nod", "wag" or "rain" to a group and the app animates it.

RULES
- Every <svg> needs a viewBox. Use only shapes, paths, text and gradients. No <image>, <style>, <script>, <a>, <foreignObject>, <animate> or links to other sites: the app removes them.
- Inside the JSON, use single quotes in the SVG so nothing needs escaping, and put each SVG on one line.
- Keep each drawing under 200 KB.
- Text must be easy to read: at least 4.5 to 1 contrast for ink on paper, ink on paper2, soft on paper, accentInk on accent, and woodInk on wood.
- Fonts can be mincho (Japanese serif), maru (soft rounded), klee (handwritten), system, serif or mono.
- "words" are the name tags, up to 24 characters each. For door, write what clicking it does.

Before you finish, check that the JSON parses, that all seven boxes are inside the limits in both layouts, and that the colours meet the contrast rule. If you can, render both scenes with the objects in place, look at them, and fix what looks off.

About my pictures and what I'd like: (write anything here, or delete this line)`;
