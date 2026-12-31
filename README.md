# Semester Café

A semester planner that looks like a quiet Japanese café. Slide the door open, and everything you need for the term is on the counter.

| On the counter | What it opens |
| --- | --- |
| Menu | This week's timetable, and a page per module: 14 weeks of work, marks, exam or presentation day, people and links |
| Wooden signboard | Every deadline and event, nearest first, with your Apple Calendar mixed in. The next three are written on the board itself |
| Shiba | Last grooming and last bath. Three weeks without either, and the shiba gets grubby |
| Notepad | One tab per club. Dump a messy paragraph and it becomes a checklist, dates included |
| Name plates | The sites you open every week, grouped by module |
| Daruma | Progress from [Module Dojo](https://module-dojo.vercel.app), if you use it |

It works on a laptop and a phone, and can be added to a phone's home screen.

## Get your own

Download this repository, open it in Claude Code, and say:

> Set this up for me.

Claude follows [`CLAUDE.md`](CLAUDE.md) and asks for what it needs. The first time you open your café you choose a theme, or [make one from your own pictures](docs/THEME_PROMPT.md).

To try it without any accounts:

```sh
npm install
npm run dev
```

It then saves to your browser. Adding a free Supabase project makes your laptop and phone share one café.

## How it is built

React and TypeScript with Vite, plain CSS, Supabase for sign-in and storage, and one Vercel function.

- **Scenes** are flat SVG. A theme is one JSON file with two backdrops, a door and six objects, each placed separately for wide and tall screens (`src/lib/theme.ts`). Uploaded artwork is stripped down to drawing tags before it is shown.
- **Storage** has one interface with two homes, the browser or Supabase (`src/lib/store.tsx`). Row rules limit every row to the owner, and visitors only ever see invented sample data.
- **Calendar** sync goes through `api/calendar.ts`, because browsers can't read iCloud directly. It only fetches from known calendar hosts, and handles repeats, moved events and time zones.
- **The info dump** is parsed in the browser with rules, not a language model (`src/lib/dump.ts`). Nothing you type is sent anywhere for that.

`npm test` covers the week maths, the dump parser, the wash rule, the signboard order, calendar parsing and theme checks.
