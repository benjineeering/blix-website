// Statutory public holidays in Munich, Bavaria (Bayerisches Feiertagsgesetz).
// Includes Mariä Himmelfahrt (15 Aug, official holiday in Munich); excludes
// Augsburger Friedensfest (Augsburg only) and Buß- und Bettag (not a statutory holiday).

export type PublicHoliday = {
  /** YYYY-MM-DD */
  date: string;
  name: Record<'en' | 'de', string>;
};

const pad = (n: number) => String(n).padStart(2, '0');

const addUtcDays = (date: string, days: number): string => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Easter Sunday (YYYY-MM-DD) for a Gregorian year (Anonymous Gregorian algorithm). */
function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${pad(month)}-${pad(day)}`;
}

const cache = new Map<number, PublicHoliday[]>();

/** All statutory public holidays in Munich, Bavaria for a given year, sorted by date. */
export function bavarianHolidays(year: number): PublicHoliday[] {
  const cached = cache.get(year);
  if (cached) return cached;

  const easter = easterSunday(year);
  const holidays: PublicHoliday[] = [
    { date: `${year}-01-01`, name: { en: "New Year's Day", de: 'Neujahr' } },
    { date: `${year}-01-06`, name: { en: 'Epiphany', de: 'Heilige Drei Könige' } },
    { date: addUtcDays(easter, -2), name: { en: 'Good Friday', de: 'Karfreitag' } },
    { date: addUtcDays(easter, 1), name: { en: 'Easter Monday', de: 'Ostermontag' } },
    { date: `${year}-05-01`, name: { en: 'Labour Day', de: 'Tag der Arbeit' } },
    { date: addUtcDays(easter, 39), name: { en: 'Ascension Day', de: 'Christi Himmelfahrt' } },
    { date: addUtcDays(easter, 50), name: { en: 'Whit Monday', de: 'Pfingstmontag' } },
    { date: addUtcDays(easter, 60), name: { en: 'Corpus Christi', de: 'Fronleichnam' } },
    { date: `${year}-08-15`, name: { en: 'Assumption Day', de: 'Mariä Himmelfahrt' } },
    { date: `${year}-10-03`, name: { en: 'German Unity Day', de: 'Tag der Deutschen Einheit' } },
    { date: `${year}-11-01`, name: { en: "All Saints' Day", de: 'Allerheiligen' } },
    { date: `${year}-12-25`, name: { en: 'Christmas Day', de: '1. Weihnachtsfeiertag' } },
    { date: `${year}-12-26`, name: { en: 'Boxing Day', de: '2. Weihnachtsfeiertag' } },
  ].sort((a, b) => a.date.localeCompare(b.date));

  cache.set(year, holidays);
  return holidays;
}

/** Return the Bavarian public holiday on `date` (YYYY-MM-DD), if any. */
export function bavarianHolidayOn(date: string): PublicHoliday | undefined {
  const year = Number(date.slice(0, 4));
  if (!Number.isFinite(year)) return undefined;
  return bavarianHolidays(year).find((h) => h.date === date);
}

/** All Bavarian public holidays with `startDate <= date <= endDate`. */
export function bavarianHolidaysBetween(startDate: string, endDate: string): PublicHoliday[] {
  const startYear = Number(startDate.slice(0, 4));
  const endYear = Number(endDate.slice(0, 4));
  const result: PublicHoliday[] = [];
  for (let year = startYear; year <= endYear; year++) {
    for (const holiday of bavarianHolidays(year)) {
      if (holiday.date >= startDate && holiday.date <= endDate) result.push(holiday);
    }
  }
  return result;
}
