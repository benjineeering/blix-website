// Opening hours, address and links for other tools: /site.json
import type { APIRoute } from 'astro';
import site from '../data/site.json';
import { upcomingExceptions } from '../lib/time';

export const GET: APIRoute = () => {
  const { contact_form_key, ...publicInfo } = site;
  const hours_exceptions = upcomingExceptions(site.hours_exceptions, 'en', { holidayWithinDays: 365 }).map((ex) => ({
    date: ex.start,
    ...(ex.end !== ex.start ? { end_date: ex.end } : {}),
    closed: ex.closed,
    ...(ex.special ? { open: ex.special.open, close: ex.special.close } : {}),
    ...(ex.note ? { note: ex.note } : {}),
  }));
  return new Response(JSON.stringify({ ...publicInfo, hours_exceptions, timezone: 'Europe/Berlin' }, null, 2), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
