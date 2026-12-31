import { calendarResponse } from '../server/ics.js';

/** POST { url } → { items }. A browser can't read iCloud directly, so this fetches the public calendar for it. */
export async function POST(request: Request): Promise<Response> {
  const { status, body } = await calendarResponse(await request.json().catch(() => null));
  return Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
}
