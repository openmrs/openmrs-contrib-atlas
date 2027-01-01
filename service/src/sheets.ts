import { auth, sheets as sheetsApi, type sheets_v4 } from "@googleapis/sheets";
import { FEED_SOURCE_ROWS, TABS, type Cell, type Problem } from "@openmrs-atlas/shared";
import type { CellUpdate, EditStore, EditValues } from "./edits/index.ts";
import type { SheetStore, SheetValues } from "./publish.ts";

/** The parts of a service account's JSON key the Sheets client needs. */
export interface ServiceAccountKey {
  client_email: string;
  private_key: string;
  [field: string]: unknown;
}

/**
 * A service account key from settings: the JSON key file's contents, as is or base64-encoded.
 * Errors never include the value, which is a secret.
 */
export function parseServiceAccountKey(value: string): ServiceAccountKey {
  const text = value.trim();
  let key: unknown;
  try {
    key = JSON.parse(text.startsWith("{") ? text : Buffer.from(text, "base64").toString("utf8"));
  } catch {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY is not a JSON key, or base64 of one");
  }
  const { client_email, private_key } = (key ?? {}) as Partial<ServiceAccountKey>;
  if (typeof client_email !== "string" || typeof private_key !== "string") {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_KEY has no client_email or private_key");
  }
  return key as ServiceAccountKey;
}

/**
 * The Sheets API, as the service account whose key is in `GOOGLE_SERVICE_ACCOUNT_KEY`. Without
 * one, Application Default Credentials: `gcloud auth application-default login` when run locally.
 */
export function sheetsClient(
  keySetting: string | undefined = process.env.GOOGLE_SERVICE_ACCOUNT_KEY,
): sheets_v4.Sheets {
  const credentials = keySetting?.trim() ? parseServiceAccountKey(keySetting) : undefined;
  return sheetsApi({
    version: "v4",
    auth: new auth.GoogleAuth({
      credentials,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    }),
    retryConfig: SHEETS_RETRY,
  });
}

/** What the retry decision needs of a failed request. */
export interface RetryableError {
  response?: { status?: number };
  config?: {
    method?: string;
    retryConfig?: { currentRetryAttempt?: number; retry?: number };
  };
}

/** Methods that are safe to send again whatever happened to the first try. */
const IDEMPOTENT = new Set(["GET", "HEAD", "PUT", "OPTIONS", "DELETE"]);

/**
 * Whether to send a failed Sheets request again. Every request the Atlas makes goes as one
 * service account, so a burst of sign-ins can meet Google's per-minute quota (429). A 429 means
 * Google did nothing, so any request, appends included, is safe to send again. Server errors and
 * lost connections are retried only for methods that can't add a row twice.
 */
export function shouldRetrySheets(err: RetryableError): boolean {
  const retry = err.config?.retryConfig;
  if ((retry?.currentRetryAttempt ?? 0) >= (retry?.retry ?? 0)) return false;
  const status = err.response?.status;
  if (status === 429) return true;
  const idempotent = IDEMPOTENT.has((err.config?.method ?? "GET").toUpperCase());
  return idempotent && (status === undefined || status === 408 || status >= 500);
}

/** Up to 5 retries, waiting about 0.1, 0.5, 1.5, 3.5 and 7.5 s, and never past 30 s in all. */
const SHEETS_RETRY = {
  retry: 5,
  noResponseRetries: 5,
  retryDelayMultiplier: 2,
  maxRetryDelay: 10_000,
  totalTimeout: 30_000,
  httpMethodsToRetry: ["GET", "HEAD", "PUT", "OPTIONS", "DELETE", "POST"],
  shouldRetry: (err: unknown) => shouldRetrySheets(err as RetryableError),
  onRetryAttempt: (err: unknown) => {
    const e = err as RetryableError;
    // The method and status only: never the request's data.
    console.error(
      JSON.stringify({
        event: "sheets-retry",
        method: e.config?.method ?? "",
        status: e.response?.status ?? 0,
        attempt: e.config?.retryConfig?.currentRetryAttempt ?? 0,
      }),
    );
  },
};

/**
 * The first data row to read from a tab of `rowCount` rows, to get its last `wanted` rows.
 * Row 1 is the header.
 */
export function tailStart(rowCount: number, wanted: number): number {
  return Math.max(2, rowCount - wanted + 1);
}

const READ_TABS = [TABS.markers, TABS.types, TABS.distributions, TABS.versions] as const;
const EDIT_TABS = [
  TABS.private,
  TABS.pending,
  TABS.claims,
  TABS.reminders,
  TABS.unsubscribed,
] as const;

/** A1 column letters from a 0-based index. */
function columnLetter(index: number): string {
  const rest = Math.floor(index / 26);
  return (rest > 0 ? columnLetter(rest - 1) : "") + String.fromCharCode(65 + (index % 26));
}

/** The Atlas sheet, read in one call. Dates come back as serial numbers, text as typed. */
export function googleSheetStore(
  spreadsheetId: string,
  client: sheets_v4.Sheets = sheetsClient(),
): SheetStore & EditStore {
  async function batchRead(ranges: readonly string[]): Promise<Cell[][][]> {
    const { data } = await client.spreadsheets.values.batchGet({
      spreadsheetId,
      ranges: [...ranges],
      valueRenderOption: "UNFORMATTED_VALUE",
      dateTimeRenderOption: "SERIAL_NUMBER",
    });
    return ranges.map((_, i) => (data.valueRanges?.[i]?.values ?? []) as Cell[][]);
  }

  return {
    async read(): Promise<SheetValues> {
      // The feed uses only the last rows of `changes`, which grows for ever; reading just those
      // keeps a publish as quick in ten years as today.
      const { data } = await client.spreadsheets.get({
        spreadsheetId,
        fields: "sheets.properties(title,gridProperties.rowCount)",
      });
      const rowCount =
        data.sheets?.find((s) => s.properties?.title === TABS.changes)?.properties?.gridProperties
          ?.rowCount ?? 0;
      let wanted = FEED_SOURCE_ROWS;
      let start = tailStart(rowCount, wanted);
      const [markers, types, distributions, versions, header, tail] = await batchRead([
        ...READ_TABS,
        `${TABS.changes}!1:1`,
        `${TABS.changes}!${start}:${Math.max(start, rowCount)}`,
      ]);
      let rows = tail!;
      // Blank rows at the bottom of the grid (added by hand) leave fewer rows than the feed
      // wants: read further back until there are enough, or none are left.
      const filled = (r: Cell[][]) => r.filter((row) => row.some((c) => c !== "" && c != null));
      while (filled(rows).length < FEED_SOURCE_ROWS && start > 2) {
        wanted *= 2;
        start = tailStart(rowCount, wanted);
        rows = (await batchRead([`${TABS.changes}!${start}:${rowCount}`]))[0] ?? [];
      }
      return {
        markers: markers!,
        types: types!,
        distributions: distributions!,
        versions: versions!,
        changes: [...header!, ...filled(rows)],
      };
    },

    async readEdits(): Promise<EditValues> {
      const [
        markers,
        types,
        distributions,
        versions,
        priv,
        pending,
        claims,
        reminders,
        unsubscribed,
      ] = await batchRead([...READ_TABS, ...EDIT_TABS]);
      return {
        markers: markers!,
        types: types!,
        distributions: distributions!,
        versions: versions!,
        private: priv!,
        pending: pending!,
        claims: claims!,
        reminders: reminders!,
        unsubscribed: unsubscribed!,
      };
    },

    // RAW throughout: text from a form is stored as typed, and "=1+1" never becomes a formula.
    async appendRow(tab, cells) {
      await client.spreadsheets.values.append({
        spreadsheetId,
        range: `${TABS[tab]}!A:A`,
        valueInputOption: "RAW",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values: [cells] },
      });
    },

    async appendRows(tab, rows) {
      if (rows.length === 0) return;
      await client.spreadsheets.values.append({
        spreadsheetId,
        range: `${TABS[tab]}!A:A`,
        valueInputOption: "RAW",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values: rows },
      });
    },

    async updateCells(updates: CellUpdate[]) {
      await client.spreadsheets.values.batchUpdate({
        spreadsheetId,
        requestBody: {
          valueInputOption: "RAW",
          data: updates.map((u) => ({
            range: `${TABS[u.tab]}!${columnLetter(u.column)}${u.row}`,
            values: [[u.value]],
          })),
        },
      });
    },

    async clearRow(tab, row) {
      await client.spreadsheets.values.clear({
        spreadsheetId,
        range: `${TABS[tab]}!${row}:${row}`,
      });
    },

    async readCell(tab, row, column) {
      const { data } = await client.spreadsheets.values.get({
        spreadsheetId,
        range: `${TABS[tab]}!${columnLetter(column)}${row}`,
        valueRenderOption: "UNFORMATTED_VALUE",
      });
      return data.values?.[0]?.[0] as Cell;
    },

    async readColumn(tab, column) {
      const letter = columnLetter(column);
      const { data } = await client.spreadsheets.values.get({
        spreadsheetId,
        range: `${TABS[tab]}!${letter}:${letter}`,
        valueRenderOption: "UNFORMATTED_VALUE",
        majorDimension: "COLUMNS",
      });
      return (data.values?.[0] ?? []) as Cell[];
    },

    async writeProblems(problems: Problem[]) {
      await client.spreadsheets.values.clear({ spreadsheetId, range: `${TABS.problems}!A2:C` });
      if (problems.length === 0) return;
      await client.spreadsheets.values.update({
        spreadsheetId,
        range: `${TABS.problems}!A2`,
        valueInputOption: "RAW",
        requestBody: {
          values: problems.map((p) => [p.markerId ?? "", p.row || "", p.reasons.join("; ")]),
        },
      });
    },
  };
}
