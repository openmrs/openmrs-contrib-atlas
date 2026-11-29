import { COLUMNS, TABS, type AtlasSnapshot, type Cell, type Problem } from "@openmrs-atlas/shared";
import { SEED_LOOKUPS } from "@openmrs-atlas/shared/seed";
import type { CardManifest, CardStore } from "./cards/refresh.ts";
import type { CellUpdate, EditStore, EditValues } from "./edits/index.ts";
import type { LogoStore, StoredLogo } from "./logos.ts";
import type { PublicFile, SheetStore, SheetValues, SnapshotStore } from "./publish.ts";

/** In-memory stand-ins for the sheet and bucket, shared by the service tests. */

export const ID = "00000000-0000-4000-8000-000000000001";
export const OLD = "2022-01-01T00:00:00.000Z";
export const NOW = new Date("2026-11-02T12:00:00.000Z");
export const NOW_ISO = NOW.toISOString();
export const SECRET_EMAIL = "secret-contact@example.org";

/**
 * The person a fake token stands for: `jdoe`, or `admin:boss` for an admin. They signed in at
 * `now`, unless the token ends `#<minutes>`, such as `jdoe#60` for an hour ago
 * (specs/user-sign-in, "Weighty actions need a recent sign-in").
 */
export function testPerson(token: string, now: Date) {
  const [who = "", minutes] = token.split("#");
  return {
    username: who.replace("admin:", ""),
    admin: who.startsWith("admin:"),
    signedInAt: now.getTime() - Number(minutes ?? 0) * 60_000,
  };
}

type Tab = keyof typeof TABS;

/** The sheet in memory, behaving as Sheets does: blank rows stay, cleared rows are blank. */
export class FakeSheet implements SheetStore, EditStore {
  tabs: Record<string, Cell[][]>;
  problems: Problem[] = [];
  constructor() {
    this.tabs = {
      markers: [
        [...COLUMNS.markers],
        COLUMNS.markers.map(
          (c) =>
            (
              ({
                id: ID,
                name: "Clinic",
                latitude: -1.29,
                longitude: 36.82,
                type: "Clinical",
                created_at: OLD,
                updated_at: OLD,
                confirmed_at: OLD,
                status: "active",
              }) as Record<string, Cell>
            )[c] ?? "",
        ),
      ],
      private: [[...COLUMNS.private], [ID, "jdoe", "asmith", "J Doe", SECRET_EMAIL]],
      pending: [[...COLUMNS.pending]],
      claims: [[...COLUMNS.claims]],
      changes: [[...COLUMNS.changes]],
      reminders: [[...COLUMNS.reminders]],
      unsubscribed: [[...COLUMNS.unsubscribed]],
      messages: [[...COLUMNS.messages]],
    };
  }
  async read(): Promise<SheetValues> {
    return {
      markers: this.tabs.markers!,
      types: [[...COLUMNS.types], ...SEED_LOOKUPS.types],
      distributions: [[...COLUMNS.distributions], ...SEED_LOOKUPS.distributions],
      versions: [[...COLUMNS.versions], ...SEED_LOOKUPS.versions],
      changes: this.tabs.changes!,
    };
  }
  async readEdits(): Promise<EditValues> {
    return {
      ...(await this.read()),
      private: this.tabs.private!,
      pending: this.tabs.pending!,
      claims: this.tabs.claims!,
      reminders: this.tabs.reminders!,
      unsubscribed: this.tabs.unsubscribed!,
    };
  }
  async writeProblems(problems: Problem[]) {
    this.problems = problems;
  }
  /** A tab whose next append fails, as a Sheets error would. */
  failAppendTo?: Tab;
  async appendRow(tab: Tab, cells: Cell[]) {
    if (this.failAppendTo === tab) {
      this.failAppendTo = undefined;
      throw new Error("sheets quota exceeded");
    }
    this.tabs[tab]!.push(cells);
  }
  async appendRows(tab: Tab, rows: Cell[][]) {
    this.tabs[tab]!.push(...rows);
  }
  async updateCells(updates: CellUpdate[]) {
    for (const u of updates) this.tabs[u.tab]![u.row - 1]![u.column] = u.value;
  }
  async clearRow(tab: Tab, row: number) {
    this.tabs[tab]![row - 1] = [];
  }
  async readCell(tab: Tab, row: number, column: number) {
    return this.tabs[tab]![row - 1]![column];
  }
  /** Calls to readColumn, so tests can count reads. */
  columnReads = 0;
  failColumnReads = false;
  async readColumn(tab: Tab, column: number) {
    this.columnReads++;
    if (this.failColumnReads) throw new Error("sheets quota exceeded");
    return this.tabs[tab]!.map((row) => row[column]);
  }

  marker(field: string, row = 1): Cell {
    return this.tabs.markers![row]![COLUMNS.markers.indexOf(field as never)];
  }
  setMarker(field: string, value: Cell) {
    this.tabs.markers![1]![COLUMNS.markers.indexOf(field as never)] = value;
  }
  priv(field: string, row = 1): Cell {
    return this.tabs.private![row]![COLUMNS.private.indexOf(field as never)];
  }
  lastChange() {
    const [timestamp, user, marker_id, action, fields] = this.tabs.changes!.at(-1)!;
    return { timestamp, user, marker_id, action, fields: JSON.parse(String(fields)) };
  }
}

export class FakeBucket implements SnapshotStore {
  files = new Map<string, PublicFile>();
  writes = 0;
  failing = false;
  async currentCount() {
    return undefined;
  }
  async write(files: PublicFile[]) {
    if (this.failing) throw new Error("storage down");
    this.writes++;
    for (const f of files) this.files.set(f.name, f);
  }
}

/** Cards and the published snapshot, in memory. `failFor` makes drawing that marker's card fail. */
export class FakeCards implements CardStore {
  snapshot: AtlasSnapshot | undefined;
  manifest: CardManifest | undefined;
  files = new Map<string, Buffer>();
  reads = 0;
  failFor = new Set<string>();
  async readSnapshot() {
    this.reads++;
    return this.snapshot;
  }
  async readManifest() {
    return this.manifest;
  }
  async writeManifest(manifest: CardManifest) {
    this.manifest = structuredClone(manifest);
  }
  async writeCard(name: string, png: Buffer) {
    if ([...this.failFor].some((id) => name.includes(id))) throw new Error("render failed");
    this.files.set(name, png);
  }
  async writeWorld(png: Buffer) {
    this.files.set("cards/world.png", png);
  }
  async list(prefix: string) {
    return [...this.files.keys()].filter((n) => n.startsWith(prefix));
  }
  async remove(names: string[]) {
    for (const n of names) this.files.delete(n);
  }
  publicUrl(name: string) {
    return `https://storage.example.org/bucket/${name}`;
  }
}

/** Logos in a public bucket, in memory. Files can be added with any creation time. */
export class FakeLogos implements LogoStore {
  publicPrefix = "https://bucket.example/";
  files = new Map<string, { body: Buffer; created: Date }>();
  failing = false;
  private now: () => Date;
  constructor(now: () => Date = () => NOW) {
    this.now = now;
  }
  async saveLogo(name: string, body: Buffer) {
    this.files.set(name, { body, created: this.now() });
    return `${this.publicPrefix}${name}`;
  }
  add(name: string, created: Date) {
    this.files.set(name, { body: Buffer.alloc(0), created });
  }
  async listLogos(): Promise<StoredLogo[]> {
    if (this.failing) throw new Error("storage down");
    return [...this.files].map(([name, f]) => ({ name, created: f.created }));
  }
  async removeLogos(names: string[]) {
    for (const name of names) this.files.delete(name);
  }
}
