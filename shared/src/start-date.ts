/**
 * A marker's start date: when the site began using OpenMRS, as a year (`2019`) or a year and
 * month (`2019-03`). See openspec specs/marker-data, "Start date field".
 *
 * Kept free of other imports so the web can load it cheaply.
 */

/** OpenMRS began in 2004; no site started before then. */
export const FIRST_START_YEAR = 2004;

export const START_DATE_REASON =
  "started_at must be a year from 2004, or a year and month, not in the future";

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** Days between the spreadsheet epoch (1899-12-30) and the Unix epoch. */
const SHEETS_EPOCH_OFFSET_DAYS = 25569;
const MS_PER_DAY = 86_400_000;

/**
 * A start date read from a cell, as `YYYY` or `YYYY-MM`; `""` when blank; undefined when it is
 * not a valid start date. Accepts what Sheets makes of typed values in a column not yet
 * formatted as text: the number 2019 for "2019", and a date serial for "2019-03".
 */
export function parseStartDate(
  cell: string | number | boolean | null | undefined,
  now: Date = new Date(),
): string | undefined {
  if (cell === null || cell === undefined) return "";
  let year: number;
  let month: number | undefined;
  if (typeof cell === "number") {
    if (!Number.isFinite(cell)) return undefined;
    if (Number.isInteger(cell) && cell >= 1000 && cell <= 9999) {
      year = cell;
    } else {
      const date = new Date((cell - SHEETS_EPOCH_OFFSET_DAYS) * MS_PER_DAY);
      if (Number.isNaN(date.getTime())) return undefined;
      year = date.getUTCFullYear();
      month = date.getUTCMonth() + 1;
    }
  } else if (typeof cell === "string") {
    const value = cell.trim();
    if (value === "") return "";
    const match = /^(\d{4})(?:-(\d{2}))?$/.exec(value);
    if (!match) return undefined;
    year = Number(match[1]);
    month = match[2] === undefined ? undefined : Number(match[2]);
  } else {
    return undefined;
  }
  if (month !== undefined && (month < 1 || month > 12)) return undefined;
  if (year < FIRST_START_YEAR) return undefined;
  const thisYear = now.getUTCFullYear();
  const thisMonth = now.getUTCMonth() + 1;
  if (year > thisYear) return undefined;
  if (month !== undefined && year === thisYear && month > thisMonth) return undefined;
  return month === undefined ? String(year) : `${year}-${String(month).padStart(2, "0")}`;
}

/** "March 2019" (long) or "Mar 2019" (short); "2019" for a year alone. */
export function formatStartDate(value: string, style: "long" | "short" = "long"): string {
  const [year, month] = value.split("-");
  if (!month) return year ?? "";
  const name = MONTH_NAMES[Number(month) - 1] ?? "";
  return `${style === "short" ? name.slice(0, 3) : name} ${year}`;
}

/** A comparable `YYYY-MM` key: a year alone counts as its January. */
export function startDateKey(value: string): string {
  return value.length === 4 ? `${value}-01` : value;
}
