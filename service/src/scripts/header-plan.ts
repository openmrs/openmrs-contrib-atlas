/**
 * What sheet setup does to one tab's header row (specs/marker-data, "Sheet setup adds missing
 * columns in place").
 *
 * When the existing columns appear in the Atlas's order with only some missing, each missing
 * column goes at its place. A missing column with existing columns after it is inserted as a new
 * sheet column, so existing values move with their headers; one after the last existing column
 * just needs its header written. A tab with unknown, repeated, blank or out-of-order columns is a
 * "mismatch" and is left alone, as rewriting its header would mislabel its data.
 */
export interface HeaderPlan {
  /** Every missing column, in the Atlas's order. */
  added: string[];
  /** Sheet columns to insert, left to right; each index is the column's final 0-based place. */
  inserts: { column: string; index: number }[];
}

export function headerPlan(
  existing: readonly string[],
  wanted: readonly string[],
): HeaderPlan | "mismatch" {
  // Trailing blank header cells are just the unused part of the grid.
  let length = existing.length;
  while (length > 0 && existing[length - 1] === "") length--;
  const present = existing.slice(0, length);

  // Each existing column must be wanted, and come after the one before it.
  let last = -1;
  for (const column of present) {
    const at = wanted.indexOf(column);
    if (at <= last) return "mismatch";
    last = at;
  }

  const added = wanted.filter((column) => !present.includes(column));
  const inserts = wanted
    .map((column, index) => ({ column, index }))
    .filter(({ column, index }) => !present.includes(column) && index < last);
  return { added, inserts };
}

/** The Sheets API requests that insert a plan's columns into one tab, left to right. */
export function insertRequests(sheetId: number, plan: HeaderPlan): object[] {
  return plan.inserts.map(({ index }) => ({
    insertDimension: {
      range: { sheetId, dimension: "COLUMNS", startIndex: index, endIndex: index + 1 },
      inheritFromBefore: false,
    },
  }));
}
