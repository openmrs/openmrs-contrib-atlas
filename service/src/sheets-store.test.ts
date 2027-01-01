import { COLUMNS, FEED_SOURCE_ROWS, type Cell } from "@openmrs-atlas/shared";
import type { sheets_v4 } from "@googleapis/sheets";
import { describe, expect, it } from "vitest";
import { googleSheetStore, shouldRetrySheets, tailStart } from "./sheets.ts";

/** A Sheets client that answers from a `changes` tab of `rowCount` rows, and records ranges. */
function fakeClient(rowCount: number, changeRow: (row: number) => Cell[]) {
  const asked: string[][] = [];
  const valuesOf = (range: string): Cell[][] => {
    if (range === "changes!1:1") return [[...COLUMNS.changes]];
    const m = /^changes!(\d+):(\d+)$/.exec(range);
    if (!m) return range.startsWith("changes") ? [[...COLUMNS.changes]] : [];
    const rows: Cell[][] = [];
    for (let r = Number(m[1]); r <= Math.min(Number(m[2]), rowCount); r++) rows.push(changeRow(r));
    return rows;
  };
  const client = {
    spreadsheets: {
      get: async () => ({
        data: {
          sheets: [
            { properties: { title: "markers", gridProperties: { rowCount: 500 } } },
            { properties: { title: "changes", gridProperties: { rowCount } } },
          ],
        },
      }),
      values: {
        batchGet: async ({ ranges }: { ranges: string[] }) => {
          asked.push(ranges);
          return { data: { valueRanges: ranges.map((r) => ({ values: valuesOf(r) })) } };
        },
      },
    },
  };
  return { client: client as unknown as sheets_v4.Sheets, asked };
}

const change = (row: number): Cell[] => [`2026-01-01T00:00:${row}Z`, "jdoe", "m1", "edit", "[]"];

describe("reading only the recent changes at publish", () => {
  it("finds where the last rows start, after the header", () => {
    expect(tailStart(300_000, FEED_SOURCE_ROWS)).toBe(295_001);
    expect(tailStart(10, FEED_SOURCE_ROWS)).toBe(2);
  });

  it("reads the header and the last 5,000 rows of a long changes tab", async () => {
    const { client, asked } = fakeClient(300_000, change);
    const { changes } = await googleSheetStore("id", client).read();
    expect(asked).toHaveLength(1);
    expect(asked[0]).toContain("changes!1:1");
    expect(asked[0]).toContain("changes!295001:300000");
    // Never the whole tab.
    expect(asked.flat().some((r) => r === "changes" || r === "changes!A:E")).toBe(false);
    expect(changes[0]).toEqual([...COLUMNS.changes]);
    expect(changes).toHaveLength(1 + FEED_SOURCE_ROWS);
    expect(changes.at(-1)).toEqual(change(300_000));
  });

  it("reads all of a short one", async () => {
    const { client, asked } = fakeClient(40, change);
    const { changes } = await googleSheetStore("id", client).read();
    expect(asked[0]).toContain("changes!2:40");
    expect(changes).toHaveLength(40);
  });

  it("reads further back past blank rows at the bottom of the grid", async () => {
    // 20,000 rows of grid, the last 9,000 blank.
    const { client, asked } = fakeClient(20_000, (r) => (r <= 11_000 ? change(r) : []));
    const { changes } = await googleSheetStore("id", client).read();
    expect(asked.map((ranges) => ranges.at(-1))).toEqual([
      "changes!15001:20000",
      "changes!10001:20000",
      "changes!2:20000",
    ]);
    // Every filled row from row 2 on; the feed keeps the last 5,000 of them.
    expect(changes.length - 1).toBe(11_000 - 1);
  });
});

describe("retrying rate-limited Sheets requests", () => {
  const err = (status: number | undefined, method: string, attempt = 0) => ({
    ...(status ? { response: { status } } : {}),
    config: { method, retryConfig: { currentRetryAttempt: attempt, retry: 5 } },
  });

  it("retries any request Google rate-limited, appends included", () => {
    for (const method of ["GET", "PUT", "POST"])
      expect(shouldRetrySheets(err(429, method))).toBe(true);
  });

  it("retries server errors and lost connections only where a retry can't add a row twice", () => {
    expect(shouldRetrySheets(err(503, "GET"))).toBe(true);
    expect(shouldRetrySheets(err(500, "PUT"))).toBe(true);
    expect(shouldRetrySheets(err(undefined, "GET"))).toBe(true);
    expect(shouldRetrySheets(err(503, "POST"))).toBe(false);
    expect(shouldRetrySheets(err(undefined, "POST"))).toBe(false);
  });

  it("never retries a request Google refused for cause, or past the last attempt", () => {
    expect(shouldRetrySheets(err(400, "GET"))).toBe(false);
    expect(shouldRetrySheets(err(403, "POST"))).toBe(false);
    expect(shouldRetrySheets(err(429, "POST", 5))).toBe(false);
  });
});
