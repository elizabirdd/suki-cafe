# Make your own theme

1. In the app, open Settings → Theme → **Make my own** and press **Copy prompt**.
2. Paste it into Claude with one or more pictures of the look you want: a photo of a place, a film still, a mood board, a picture of your pet.
3. Claude gives you a `theme.json`. Choose it in the same place in the app.

If the app finds a problem in the file, it lists what to fix. Send that list back to Claude.

The prompt lives in [`src/themes/prompt.ts`](../src/themes/prompt.ts), and the checks an uploaded theme has to pass are in [`src/lib/theme.ts`](../src/lib/theme.ts). Both built-in themes use the same format, drawn in [`src/themes/cafe.ts`](../src/themes/cafe.ts).
