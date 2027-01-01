// Renders the café's printed cloth and signs from prints.html. Usage: node prints.mjs <out folder> (needs Chrome)
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';
const out = process.argv[2];
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 1300, height: 900 } });
await p.goto(`file://${fileURLToPath(new URL('prints.html', import.meta.url))}`);
await p.evaluate(() => document.fonts.ready);
for (const id of ['n0', 'n1', 'n2', 'n3', 's0', 's1', 's2', 'aboard']) await p.locator(`#${id}`).screenshot({ path: `${out}/${id}.png`, omitBackground: true });
await b.close();
