import type { CollectionEntry } from 'astro:content';
import site from '../data/site.json';
import type { Lang } from '../i18n/config';
import { bavarianHolidaysBetween } from './holidays';

export const TIME_ZONE = 'Europe/Berlin';

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const WEEK_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

const NAMES = {
  en: {
    days: { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' },
    shortDays: { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' },
    months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  },
  de: {
    days: { mon: 'Montag', tue: 'Dienstag', wed: 'Mittwoch', thu: 'Donnerstag', fri: 'Freitag', sat: 'Samstag', sun: 'Sonntag' },
    shortDays: { mon: 'Mo', tue: 'Di', wed: 'Mi', thu: 'Do', fri: 'Fr', sat: 'Sa', sun: 'So' },
    months: ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'],
  },
} satisfies Record<Lang, unknown>;

/** Short weekday names, e.g. for the "opens Wed 16:00" badge. */
export const shortDayNames = (lang: Lang): Record<string, string> => NAMES[lang].shortDays;

/** Offset of a time zone from UTC in minutes at the given instant. */
function zoneOffset(timestamp: number, timeZone = TIME_ZONE): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(timestamp));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUtc - timestamp) / 60000);
}

/** Convert a Munich wall-clock date + time ("2026-09-26", "14:00") to an absolute Date. */
export function munichTime(date: string, time = '00:00'): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let ts = guess - zoneOffset(guess) * 60000;
  const corrected = guess - zoneOffset(ts) * 60000;
  if (corrected !== ts) ts = corrected;
  return new Date(ts);
}

/** An instant as Munich local time with offset, e.g. "2026-09-26T14:00:00+02:00" (for schema.org). */
export function munichIso(instant: Date): string {
  const offset = zoneOffset(instant.getTime());
  const local = new Date(instant.getTime() + offset * 60000).toISOString().slice(0, 19);
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0');
  const minutes = String(Math.abs(offset) % 60).padStart(2, '0');
  return `${local}${offset < 0 ? '-' : '+'}${hours}:${minutes}`;
}

/** Today's date in Munich as YYYY-MM-DD. */
export function todayInMunich(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(now);
}

export const shortTime = (time?: string) => (time ? time.slice(0, 5).padStart(5, '0') : undefined);

export function dateParts(date: string, lang: Lang = 'en') {
  const d = new Date(`${date}T12:00:00Z`);
  return {
    day: String(d.getUTCDate()).padStart(2, '0'),
    month: NAMES[lang].months[d.getUTCMonth()],
    year: String(d.getUTCFullYear()),
    weekday: NAMES[lang].shortDays[DAY_KEYS[d.getUTCDay()]],
  };
}

/** "Sat, 26 Sep 2026" / "Sa, 26. Sep 2026" — pass { weekday: false } or { year: false } to leave parts out. */
export function formatDate(date: string, { weekday = true, year = true, lang = 'en' as Lang } = {}): string {
  const p = dateParts(date, lang);
  const day = lang === 'de' ? `${Number(p.day)}.` : String(Number(p.day));
  return `${weekday ? `${p.weekday}, ` : ''}${day} ${p.month}${year ? ` ${p.year}` : ''}`;
}

// ---------------------------------------------------------------- events

type Event = CollectionEntry<'events'>;

export function eventTimes(event: Event) {
  const { date, start_time, end_time, end_date } = event.data;
  const allDay = !start_time;
  const start = munichTime(date, shortTime(start_time) ?? '00:00');
  const end = allDay
    ? munichTime(end_date ?? date, '23:59')
    : munichTime(end_date ?? date, shortTime(end_time) ?? shortTime(start_time)!);
  // Events that run past midnight (e.g. 16:00 – 00:30) end on the next day.
  if (!allDay && !end_date && end <= start) end.setTime(end.getTime() + 24 * 3600 * 1000);
  return { start, end, allDay };
}

/** Upcoming = has not finished yet (an event stays "upcoming" for the whole day it ends on). */
export function isUpcoming(event: Event, now = new Date()): boolean {
  return (event.data.end_date ?? event.data.date) >= todayInMunich(now);
}

export function timeRange(event: Event): string | undefined {
  const start = shortTime(event.data.start_time);
  const end = shortTime(event.data.end_time);
  if (!start) return undefined;
  return end ? `${start} – ${end}` : start;
}

export function dateLabel(event: Event, lang: Lang = 'en'): string {
  const { date, end_date } = event.data;
  if (end_date && end_date !== date) return `${formatDate(date, { year: false, lang })} – ${formatDate(end_date, { lang })}`;
  return formatDate(date, { lang });
}

export function sortEvents<T extends Event>(events: T[]) {
  const sorted = [...events].sort((a, b) => eventTimes(a).start.getTime() - eventTimes(b).start.getTime());
  return {
    upcoming: sorted.filter((e) => isUpcoming(e)),
    past: sorted.filter((e) => !isUpcoming(e)).reverse(),
  };
}

// ---------------------------------------------------------------- opening hours

export type Hours = { days: string[]; open: string; close: string };

/** "Wed – Fri" / "Saturday" / "Mon, Wed" */
export function formatDays(days: string[], long = false, lang: Lang = 'en'): string {
  const names: Record<string, string> = long ? NAMES[lang].days : NAMES[lang].shortDays;
  const name = (key: string) => names[key] ?? key;
  const sorted = [...days].sort((a, b) => WEEK_ORDER.indexOf(a) - WEEK_ORDER.indexOf(b));
  const consecutive = sorted.every((d, i) => i === 0 || WEEK_ORDER.indexOf(d) === WEEK_ORDER.indexOf(sorted[i - 1]) + 1);
  if (sorted.length === 1) return name(sorted[0]);
  if (consecutive && sorted.length > 2) return `${name(sorted[0])} – ${name(sorted.at(-1)!)}`;
  return sorted.map(name).join(', ');
}

export const openingHours = (lang: Lang = 'en') =>
  (site.hours as Hours[]).map((h) => ({
    ...h,
    label: formatDays(h.days, false, lang),
    longLabel: formatDays(h.days, true, lang),
    time: `${h.open} – ${h.close}`,
  }));

// ---------------------------------------------------------------- exceptions (holidays, sick days, special hours)

export type HoursException = {
  date: string;
  end_date?: string;
  closed?: boolean;
  open?: string;
  close?: string;
  note?: string;
};

/** YAML/JSON dates may arrive as Date objects or with a time part; keep YYYY-MM-DD. */
const isoDay = (value: unknown) =>
  value instanceof Date ? value.toISOString().slice(0, 10) : typeof value === 'string' ? value.slice(0, 10) : '';

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

const weekdayKey = (date: string) => DAY_KEYS[new Date(`${date}T12:00:00Z`).getUTCDay()];
const regularOpenDays = () => new Set((site.hours as Hours[]).flatMap((h) => h.days));

/**
 * Exceptions that haven't ended yet, sorted by date, with display labels.
 * Bavarian public holidays (Munich) falling on regular opening days are closed
 * by default unless covered by a manual exception.
 * `withinDays` limits all exceptions to those starting in the next N days.
 * `holidayWithinDays` limits automatic public holidays (default: 30 days).
 */
export function upcomingExceptions(
  exceptions: unknown,
  lang: Lang,
  {
    today = todayInMunich(),
    withinDays,
    includeHolidays = true,
    holidayWithinDays = 30,
  }: { today?: string; withinDays?: number; includeHolidays?: boolean; holidayWithinDays?: number } = {},
) {
  const list = (Array.isArray(exceptions) ? exceptions : []) as HoursException[];
  const manual = list
    .map((ex) => {
      const start = isoDay(ex.date);
      const end = isoDay(ex.end_date) || start;
      const special = !ex.closed && ex.open && ex.close ? { open: shortTime(ex.open)!, close: shortTime(ex.close)! } : undefined;
      const dates =
        end !== start
          ? `${formatDate(start, { lang, year: false })} – ${formatDate(end, { lang, year: false })}`
          : formatDate(start, { lang, year: false });
      return { start, end, closed: !special, special, note: ex.note?.trim() || undefined, dates };
    })
    .filter((ex) => ex.start && ex.end >= today);

  const holidayHorizon = withinDays !== undefined ? Math.min(withinDays, holidayWithinDays) : holidayWithinDays;
  const openDays = regularOpenDays();
  const holidays = includeHolidays
    ? bavarianHolidaysBetween(today, addDays(today, holidayHorizon))
        .filter((h) => openDays.has(weekdayKey(h.date)))
        .filter((h) => !manual.some((m) => m.start <= h.date && h.date <= m.end))
        .map((h) => ({
          start: h.date,
          end: h.date,
          closed: true,
          special: undefined,
          note: h.name[lang],
          dates: formatDate(h.date, { lang, year: false }),
        }))
    : [];

  return [...manual, ...holidays]
    .filter((ex) => withinDays === undefined || ex.start <= addDays(today, withinDays))
    .sort((a, b) => a.start.localeCompare(b.start));
}

export { DAY_KEYS };
