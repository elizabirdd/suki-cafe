import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { calendarResponse } from './server/ics.ts';

/** Gives `npm run dev` the same /api/calendar that Vercel serves. */
const localApi: Plugin = {
  name: 'local-api',
  configureServer(server) {
    server.middlewares.use('/api/calendar', async (req, res) => {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      let json: unknown = null;
      try { json = JSON.parse(raw); } catch { /* answered as a bad request below */ }
      const { status, body } = await calendarResponse(json);
      res.statusCode = status;
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(body));
    });
  },
};

export default defineConfig({ plugins: [react(), localApi], build: { chunkSizeWarningLimit: 900 } });
