/**
 * Festivals clients use as deadlines. They are never firm dates: the review shows the next
 * occurrence only as a suggestion and asks for the exact date.
 *
 * Dates that follow the lunar calendar are listed only for years checked against published
 * calendars; for any other year no date is suggested.
 */
interface Holiday {
  name: string;
  re: RegExp;
  /** ISO dates in order, or a rule for holidays with a fixed or computable date. */
  dates: string[] | ((year: number) => string);
}

/** The day after the fourth Thursday of November. */
function blackFriday(year: number): string {
  const first = new Date(Date.UTC(year, 10, 1)).getUTCDay();
  const day = 1 + ((4 - first + 7) % 7) + 21 + 1;
  return `${year}-11-${String(day).padStart(2, "0")}`;
}

/** Easter Sunday in the Gregorian calendar (the anonymous algorithm). */
const easter = (y: number) => {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const g = Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return `${y}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
};

const HOLIDAYS: Holiday[] = [
  { name: "Diwali", re: /\b(?:diwali|deepavali|deepawali)\b|दिवाली|दीपावली/gi, dates: ["2027-10-29", "2028-10-17"] },
  { name: "Christmas", re: /\b(christmas|xmas)\b/gi, dates: (y) => `${y}-12-25` },
  { name: "New Year", re: /\bnew year('?s( day| eve)?)?\b/gi, dates: (y) => `${y}-01-01` },
  { name: "Eid", re: /\beid(?:[ -]?(?:al|ul)[ -]?\w+)?\b/gi, dates: ["2027-03-10", "2028-02-26"] },
  { name: "Holi", re: /\bholi\b|होली/gi, dates: ["2027-03-22"] },
  { name: "Easter", re: /\beaster(?: (?:weekend|sunday|monday))?\b/gi, dates: easter },
  { name: "Republic Day", re: /\brepublic day\b/gi, dates: (y) => `${y}-01-26` },
  { name: "Independence Day", re: /\bindependence day\b/gi, dates: (y) => `${y}-08-15` },
  { name: "Valentine's Day", re: /\bvalentine['’]?s?(?: day)?\b/gi, dates: (y) => `${y}-02-14` },
  { name: "Dussehra", re: /\b(?:dussehra|dasara|dasehra)\b/gi, dates: [] },
  { name: "Navratri", re: /\bnavratri\b/gi, dates: [] },
  { name: "Raksha Bandhan", re: /\b(?:raksha ?bandhan|rakhi)(?= se\b| tak\b|\W*$)/gi, dates: [] },
  { name: "Black Friday", re: /\bblack friday\b/gi, dates: blackFriday },
];

export interface HolidayHit {
  name: string;
  text: string;
  start: number;
  /** The next occurrence, when known. A suggestion only. */
  iso?: string;
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

export function extractHolidays(text: string, reference: Date): HolidayHit[] {
  const today = isoDay(reference);
  const hits: HolidayHit[] = [];
  for (const h of HOLIDAYS) {
    for (const m of text.matchAll(h.re)) {
      // "Happy Diwali!" and "Merry Christmas" are greetings, not deadlines.
      if (/\b(happy|merry|eid mubarak|season'?s)\s*$/i.test(text.slice(Math.max(0, m.index - 12), m.index))) continue;
      const year = reference.getUTCFullYear();
      const next = Array.isArray(h.dates) ? h.dates.find((d) => d >= today) : [h.dates(year), h.dates(year + 1)].find((d) => d >= today);
      hits.push({ name: h.name, text: m[0], start: m.index, iso: next });
    }
  }
  return hits.sort((a, b) => a.start - b.start);
}
