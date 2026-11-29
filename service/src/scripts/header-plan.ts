/**
 * How to bring a tab's header row up to the Atlas's columns without mislabelling data: the
 * columns to add after the existing ones, or "mismatch" when the existing columns aren't the
 * start of the Atlas's list (reordered, renamed or extra columns), so only a person should
 * change it. An empty tab gets every column.
 */
export function headerPlan(
  existing: readonly string[],
  wanted: readonly string[],
): string[] | "mismatch" {
  if (existing.length > wanted.length) return "mismatch";
  if (existing.some((column, i) => column !== wanted[i])) return "mismatch";
  return wanted.slice(existing.length);
}
