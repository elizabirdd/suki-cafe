# Semester Café

A personal semester planner: React + TypeScript + Vite, Supabase, one Vercel function. See README.md for what it does.

## If someone asks you to set this up for them

Do the steps yourself wherever you have the tools, and ask only for what you can't do. Explain in plain words: they may not be a developer.

1. **Run it.** `npm install`, `npm test`, `npm run dev`. With no `.env.local` it saves to the browser, so they can look around first. Ask whether they want one café shared by laptop and phone. If not, skip to step 4.
2. **Database.** They need a Supabase project (the free plan is enough).
   - Run `supabase/migrations/20261231000000_cafe.sql` on it, once. Every table starts with `cafe_`, so an existing project can be shared.
   - Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` (the publishable key, never the secret or service role key).
   - In Supabase, under Authentication → URL Configuration, set the Site URL to where the app will live, so the confirmation email leads back to it.
   - Leave the `VITE_DOJO_*` lines empty unless they run their own Module Dojo. The keepsake on the shelf then opens any learning app they link in Settings.
3. **Claim it.** The first account to sign in owns the café, so have them open the app, choose Sign in → First time here, right after it goes online.
4. **Put it online.** Push to their own GitHub repository, import it in Vercel, and add the same variables there. Vite reads them while building, so redeploy after changing one.
5. **Their pet on the counter.** The dog in the 3D café belongs to the person who made this app, so offer to swap it for theirs. Ask for two photos of the whole animal: one happy, one glum. Never use a photo's other people or surroundings.
   - Cut each one out on this computer as `clean.png` and `dirty.png` with see-through backgrounds (for example with `rembg`), paint a little mud on the second, and make a greyscale depth picture of each, `clean_z.png` and `dirty_z.png`, white for near (any depth model, or plain grey).
   - Follow the steps in `tools/cafe3d/README.md`. Only the two pet layers and the view through the window need rendering again.
6. **First launch.** The app asks for a theme, the term dates, the pet and clubs. For their own look, point them to Settings → Theme → Make my own.

Never ask for a password, and never commit `.env.local`.

## Working on the code

- `npm run build` type-checks and builds. `npm test` runs the tests.
- Dates: `term_start` and grooming days are plain `YYYY-MM-DD` in the person's own time zone. Use `fromDay`/`toDay` from `src/lib/dates.ts`, not `new Date('YYYY-MM-DD')`, which is UTC.
- A new field needs three edits: `src/lib/types.ts`, a new migration, and the sample data in `src/lib/sample.ts`.
- The 3D café: `tools/cafe3d/build.py` is the model, `pack.py` turns renders into `src/scene/cafe/`. Don't edit files in `src/scene/cafe/` by hand.
- The tracker file: `src/lib/tracker.ts` holds both the prompt and the checks on what comes back. Change them together. Its name on screen is the `TRACKER` constant.
- Theme format: if you change `src/lib/theme.ts`, change the prompt in `src/themes/prompt.ts` to match. A test checks the built-in themes against the same rules as uploaded ones.
- The tablet's overview is `src/panels/Overview.tsx`. It has its own look and its own colours, in `src/panels/overview.css`.
- Colours come from theme variables (`--paper`, `--ink`, `--accent` …). Don't hard-code one in `src/styles.css`.
