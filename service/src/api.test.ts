import { ADMIN_GROUP, COLUMNS, text } from "@openmrs-atlas/shared";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app.ts";
import {
  FakeBucket,
  FakeSheet,
  ID,
  NOW,
  NOW_ISO,
  OLD,
  SECRET_EMAIL,
  testPerson,
} from "./testing.ts";

let sheet: FakeSheet;
let bucket: FakeBucket;
let saved: Map<string, Buffer>;
let app: ReturnType<typeof createApp>;
let call: (
  who: string | undefined,
  method: string,
  path: string,
  body?: unknown,
) => Promise<Response>;

beforeEach(() => {
  sheet = new FakeSheet();
  bucket = new FakeBucket();
  saved = new Map();
  app = createApp({
    siteUrl: "https://atlas.example.org",
    sheet,
    snapshots: bucket,
    auth: { publishSecret: "s" },
    now: () => NOW,
    editing: {
      store: sheet,
      verifyPerson: async (token) => (token === "bad" ? undefined : testPerson(token, NOW)),
      logos: {
        publicPrefix: "https://bucket.example/",
        listLogos: async () => [],
        removeLogos: async () => {},
        async saveLogo(name, body) {
          saved.set(name, body);
          return `https://bucket.example/${name}`;
        },
      },
    },
  });
  call = (who, method, path, body) =>
    Promise.resolve(
      app.request(`/api${path}`, {
        method,
        headers: {
          ...(who ? { Authorization: `Bearer ${who}` } : {}),
          ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
    );
});

const edit = (who: string, body: Record<string, unknown>) =>
  call(who, "PATCH", `/markers/${ID}`, { version: OLD, ...body });

describe("Requests are checked by the service", () => {
  it("Scenario: Anonymous edit", async () => {
    expect((await edit("bad", { fields: { name: "X" } })).status).toBe(401);
    expect((await call(undefined, "POST", "/markers", { fields: {} })).status).toBe(401);
    expect(sheet.marker("name")).toBe("Clinic");
  });

  it("answers 503 when sign-in isn't configured", async () => {
    const app = createApp({
      siteUrl: "https://atlas.example.org",
      sheet,
      snapshots: bucket,
      auth: { publishSecret: "s" },
    });
    expect((await app.request("/api/me")).status).toBe(503);
  });

  it("marks every response as uncacheable", async () => {
    const res = await call("jdoe", "GET", "/me");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});

describe("Add a marker", () => {
  const fields = { name: "New site", latitude: 0.5, longitude: 32.5, type: "Clinical" };

  // specs/marker-editing: An added marker always has its owner
  it("Scenario: Second write fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    // The sample marker, confirmed now, can't be claimed; only a stray new marker could be.
    sheet.setMarker("confirmed_at", NOW_ISO);
    const markersBefore = sheet.tabs.markers!.length;
    const published = bucket.files.size;
    sheet.failAppendTo = "markers";
    const res = await call("newbie", "POST", "/markers", { fields });
    expect(res.status).toBe(500);
    // The private row was written first; no marker row exists, so nothing can be claimed.
    expect(sheet.tabs.markers).toHaveLength(markersBefore);
    expect(sheet.priv("owner", 2)).toBe("newbie");
    expect(bucket.files.size).toBe(published);
    const me = (await (await call("asmith", "GET", "/me")).json()) as { claimable: string[] };
    expect(me.claimable).toEqual([]);

    // And when the owner's row is the write that fails, no marker is left behind either.
    sheet.failAppendTo = "private";
    expect((await call("newbie", "POST", "/markers", { fields })).status).toBe(500);
    expect(sheet.tabs.markers).toHaveLength(markersBefore);
    error.mockRestore();
  });

  it("Scenario: Only required fields", async () => {
    const res = await call("newbie", "POST", "/markers", { fields });
    expect(res.status).toBe(201);
    const { id, marker, published } = (await res.json()) as {
      id: string;
      marker: { name: string; country: string };
      published: boolean;
    };
    expect(marker.name).toBe("New site");
    expect(published).toBe(true);
    expect(sheet.marker("id", 2)).toBe(id);
    for (const f of ["created_at", "updated_at", "confirmed_at"]) {
      expect(sheet.marker(f, 2)).toBe(NOW_ISO);
    }
    expect(sheet.marker("status", 2)).toBe("active");
    expect(sheet.priv("owner", 2)).toBe("newbie");
    expect(sheet.lastChange()).toMatchObject({ user: "newbie", marker_id: id, action: "add" });
  });

  it("Scenario: Admin adds on behalf of someone", async () => {
    const res = await call("admin:root", "POST", "/markers", { fields, owner: "ASmith" });
    expect(res.status).toBe(201);
    expect(sheet.priv("owner", 2)).toBe("asmith");
    expect(sheet.lastChange().user).toBe("root");
  });

  it("refuses naming an owner, unless an admin", async () => {
    expect((await call("jdoe", "POST", "/markers", { fields, owner: "x" })).status).toBe(403);
  });

  it("stores contact details privately", async () => {
    const contact = { contact_email: SECRET_EMAIL };
    expect((await call("jdoe", "POST", "/markers", { fields, contact })).status).toBe(201);
    expect(sheet.priv("contact_email", 2)).toBe(SECRET_EMAIL);
    expect(bucket.files.get("atlas.json")!.body).not.toContain(SECRET_EMAIL);
  });
});

describe("Edit a marker", () => {
  it("Scenario: Owner fixes a website", async () => {
    const res = await edit("jdoe", { fields: { url: "https://new.example" } });
    expect(res.status).toBe(200);
    expect(sheet.marker("url")).toBe("https://new.example");
    expect(sheet.marker("updated_at")).toBe(NOW_ISO);
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);
    expect(sheet.marker("created_at")).toBe(OLD);
    expect(sheet.lastChange()).toMatchObject({ user: "jdoe", action: "edit", fields: ["url"] });
  });

  it("Scenario: Saving with nothing changed", async () => {
    expect((await edit("jdoe", { fields: { name: "Clinic" } })).status).toBe(200);
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);
  });

  it("Scenario: Editor changes notes", async () => {
    await edit("asmith", { fields: { notes: "Open weekdays" } });
    expect(sheet.lastChange()).toMatchObject({
      user: "asmith",
      marker_id: ID,
      action: "edit",
      fields: ["notes"],
    });
  });

  it("Scenario: Invalid website", async () => {
    const res = await edit("jdoe", { fields: { url: "ftp://example.org" } });
    expect(res.status).toBe(422);
    const { errors } = (await res.json()) as { errors: { field: string }[] };
    expect(errors[0]?.field).toBe("url");
    expect(sheet.marker("url")).toBe("");
    expect(sheet.marker("updated_at")).toBe(OLD);
  });

  it("Scenario: Name too long", async () => {
    const res = await edit("jdoe", { fields: { name: "x".repeat(300) } });
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("name must be 200 characters or fewer");
  });

  // specs/marker-editing: Optional marker fields, Other values
  it("Scenario: Saving an Other value", async () => {
    expect((await edit("jdoe", { fields: { openmrs_version: "2.4.2" } })).status).toBe(200);
    expect(sheet.marker("openmrs_version")).toBe("2.4.2");
  });

  it("Scenario: Other value typed like a list entry", async () => {
    const res = await edit("jdoe", { fields: { distribution: "bahmni" } });
    expect(res.status).toBe(200);
    expect(sheet.marker("distribution")).toBe("Bahmni");
    const { marker } = (await res.json()) as { marker: { distribution: string } };
    expect(marker.distribution).toBe("Bahmni");
  });

  it("Scenario: Other left blank", async () => {
    expect((await edit("jdoe", { fields: { openmrs_version: "Other" } })).status).toBe(200);
    expect(sheet.marker("openmrs_version")).toBe("Other");
  });

  it("Scenario: Too long", async () => {
    const res = await edit("jdoe", { fields: { distribution: "x".repeat(31) } });
    expect(res.status).toBe(422);
    const { errors } = (await res.json()) as { errors: { field: string; reason: string }[] };
    expect(errors).toEqual([
      { field: "distribution", reason: "distribution must be 30 characters or fewer" },
    ]);
    expect(sheet.marker("distribution")).not.toBe("x".repeat(31));
  });

  it("adds a marker with an Other value, spelling list values as the list does", async () => {
    const fields = {
      name: "New site",
      latitude: 0.5,
      longitude: 32.5,
      type: "Clinical",
      distribution: "reference application 3.x (o3)",
      openmrs_version: "2.4.2-custom",
    };
    const res = await call("newbie", "POST", "/markers", { fields });
    expect(res.status).toBe(201);
    expect(sheet.marker("distribution", 2)).toBe("Reference Application 3.x (O3)");
    expect(sheet.marker("openmrs_version", 2)).toBe("2.4.2-custom");
  });

  // specs/marker-editing: Logo addresses come from uploads
  it("Scenario: Address from an upload", async () => {
    const url = "https://bucket.example/logos/abc.webp";
    expect((await edit("jdoe", { fields: { logo_url: url } })).status).toBe(200);
    expect(sheet.marker("logo_url")).toBe(url);
    expect((await edit("jdoe", { version: NOW_ISO, fields: { logo_url: "" } })).status).toBe(200);
  });

  it("Scenario: Address elsewhere", async () => {
    for (const url of [
      "https://tracker.example/pixel.png",
      "http://bucket.example/logos/abc.webp",
      "https://bucket.example/cards/abc.png",
    ]) {
      const res = await edit("jdoe", { fields: { logo_url: url } });
      expect(res.status).toBe(422);
      const { errors } = (await res.json()) as { errors: { field: string; reason: string }[] };
      expect(errors).toEqual([
        { field: "logo_url", reason: "logo_url must be a logo uploaded to the Atlas" },
      ]);
      expect(sheet.marker("logo_url")).toBe("");
    }
    const add = await call("newbie", "POST", "/markers", {
      fields: {
        name: "N",
        latitude: 1,
        longitude: 2,
        type: "Clinical",
        logo_url: "https://x.example/a.png",
      },
    });
    expect(add.status).toBe(422);
  });

  it("keeps a logo address an admin typed into the sheet when other fields change", async () => {
    sheet.setMarker("logo_url", "https://partner.example/logo.png");
    expect(
      (
        await edit("jdoe", {
          fields: { name: "Renamed", logo_url: "https://partner.example/logo.png" },
        })
      ).status,
    ).toBe(200);
    expect(sheet.marker("logo_url")).toBe("https://partner.example/logo.png");
  });

  it("applies limits only to values being changed", async () => {
    sheet.setMarker("notes", "x".repeat(3000));
    expect((await edit("jdoe", { fields: { name: "New" } })).status).toBe(200);
  });

  it("Scenario: Forged request", async () => {
    for (const fields of [{ confirmed_at: "2030-01-01" }, { id: "other" }, { updated_at: "x" }]) {
      expect((await edit("jdoe", { fields })).status).toBe(400);
    }
    expect((await edit("jdoe", { status: "hidden" })).status).toBe(403);
    expect((await edit("jdoe", { confirmed_at: "2030-01-01" })).status).toBe(400);
    expect(sheet.marker("updated_at")).toBe(OLD);
  });

  it("Scenario: Formula in a name", async () => {
    const name = '=IMPORTXML("http://example.org","//a")';
    await edit("jdoe", { fields: { name } });
    expect(sheet.marker("name")).toBe(name);
  });

  it("Scenario: Two people edit one marker", async () => {
    expect((await edit("jdoe", { fields: { notes: "first" } })).status).toBe(200);
    expect((await edit("asmith", { fields: { notes: "second" } })).status).toBe(409);
    expect(sheet.marker("notes")).toBe("first");
  });

  it("refuses a save after a direct sheet edit", async () => {
    sheet.setMarker("updated_at", "2026-10-01T00:00:00.000Z");
    expect((await edit("jdoe", { fields: { notes: "x" } })).status).toBe(409);
  });

  it("returns what the map needs", async () => {
    const res = await edit("jdoe", { fields: { name: "Renamed" } });
    expect(await res.json()).toMatchObject({
      version: NOW_ISO,
      status: "active",
      published: true,
      marker: { id: ID, name: "Renamed", country: "KE" },
    });
  });
});

describe("Still current", () => {
  it("Scenario: Confirming a faded marker", async () => {
    expect((await call("asmith", "POST", `/markers/${ID}/confirm`)).status).toBe(200);
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);
    expect(sheet.marker("updated_at")).toBe(NOW_ISO);
    expect(sheet.marker("name")).toBe("Clinic");
    expect(sheet.lastChange().action).toBe("confirm");
  });
});

describe("Signing in keeps recent markers current", () => {
  const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();
  const signIn = async (who: string) => {
    const res = await call(who, "POST", "/me/confirm-recent");
    expect(res.status).toBe(200);
    return (await res.json()) as { confirmed: string[]; published: boolean };
  };

  it("Scenario: Owner signs in", async () => {
    sheet.setMarker("confirmed_at", ago(150));
    expect((await signIn("jdoe")).confirmed).toEqual([ID]);
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);
    expect(sheet.marker("updated_at")).toBe(NOW_ISO);
    expect(sheet.lastChange()).toMatchObject({
      user: "jdoe",
      marker_id: ID,
      action: "confirm-on-sign-in",
      fields: ["confirmed_at"],
    });
    expect(bucket.writes).toBe(1);
  });

  it("Scenario: Editor signs in", async () => {
    sheet.setMarker("confirmed_at", ago(335));
    expect((await signIn("asmith")).confirmed).toEqual([ID]);
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);
  });

  it("Scenario: Old marker", async () => {
    sheet.setMarker("confirmed_at", ago(425));
    expect((await signIn("jdoe")).confirmed).toEqual([]);
    expect(sheet.marker("confirmed_at")).toBe(ago(425));
  });

  it("leaves a never-confirmed marker for a deliberate confirmation", async () => {
    sheet.setMarker("confirmed_at", "");
    expect((await signIn("jdoe")).confirmed).toEqual([]);
    expect(sheet.marker("confirmed_at")).toBe("");
  });

  it("Scenario: Confirmed today", async () => {
    sheet.setMarker("confirmed_at", ago(0.5));
    const changes = sheet.tabs.changes!.length;
    expect((await signIn("jdoe")).confirmed).toEqual([]);
    expect(sheet.tabs.changes!.length).toBe(changes);
    expect(bucket.writes).toBe(0);
  });

  it("Scenario: Admin", async () => {
    sheet.setMarker("confirmed_at", ago(90));
    expect((await signIn("admin:boss")).confirmed).toEqual([]);
    expect(sheet.marker("confirmed_at")).toBe(ago(90));
  });

  it("Scenario: Closed marker (and hidden or deleted ones)", async () => {
    for (const status of ["closed", "hidden", "deleted"]) {
      sheet.setMarker("status", status);
      sheet.setMarker("confirmed_at", ago(90));
      expect((await signIn("jdoe")).confirmed).toEqual([]);
      expect(sheet.marker("confirmed_at")).toBe(ago(90));
    }
  });

  it("Scenario: Many markers", async () => {
    sheet.setMarker("confirmed_at", ago(150));
    const template = sheet.tabs.markers![1]!;
    const idAt = COLUMNS.markers.indexOf("id");
    const ids = [ID];
    for (let i = 2; i <= 40; i++) {
      const id = `9f1c2a6e-0d1b-4c3e-9a51-${String(i).padStart(12, "0")}`;
      ids.push(id);
      const row = [...template];
      row[idAt] = id;
      sheet.tabs.markers!.push(row);
      sheet.tabs.private!.push([id, "jdoe", "", "", ""]);
    }
    const { confirmed } = await signIn("jdoe");
    expect(confirmed).toEqual(ids);
    expect(sheet.columnReads).toBe(1);
    const logged = sheet.tabs.changes!.filter((r) => r[3] === "confirm-on-sign-in");
    expect(logged.map((r) => r[2])).toEqual(ids);
  });

  it("Scenario: Check after writing fails", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    sheet.setMarker("confirmed_at", ago(150));
    sheet.failColumnReads = true;
    expect((await signIn("jdoe")).confirmed).toEqual([ID]);
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);
    expect(sheet.lastChange()).toMatchObject({ marker_id: ID, action: "confirm-on-sign-in" });
    expect(error).toHaveBeenCalledWith(expect.stringContaining("confirm-check-failed"));
    error.mockRestore();
  });

  it("reports a row moved between the read and the write", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    sheet.setMarker("confirmed_at", ago(150));
    const realRead = sheet.readColumn.bind(sheet);
    sheet.readColumn = async (tab, column) =>
      (await realRead(tab, column)).map((v, i) => (i === 1 ? "someone-else" : v));
    expect((await signIn("jdoe")).confirmed).toEqual([ID]);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("row-moved"));
    error.mockRestore();
  });

  it("confirms nothing for someone with no markers", async () => {
    sheet.setMarker("confirmed_at", ago(90));
    expect((await signIn("stranger")).confirmed).toEqual([]);
  });

  it("needs a signed-in person", async () => {
    expect((await call(undefined, "POST", "/me/confirm-recent")).status).toBe(401);
  });
});

describe("Activity restarts the freshness clock", () => {
  it("Scenario: Owner adds an editor", async () => {
    await call("jdoe", "POST", `/markers/${ID}/editors`, { username: "bob" });
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);
  });

  it("restarts when an editor is removed, an owner set, or a transfer offered", async () => {
    await call("jdoe", "DELETE", `/markers/${ID}/editors/asmith`);
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);

    sheet.setMarker("confirmed_at", OLD);
    await call("jdoe", "POST", `/markers/${ID}/transfer`, { username: "bob" });
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);

    sheet.setMarker("confirmed_at", OLD);
    await call("admin:root", "PATCH", `/markers/${ID}`, { version: NOW_ISO, owner: "carol" });
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);
  });

  it("Scenario: Admin reactivates a marker", async () => {
    sheet.setMarker("status", "hidden");
    await edit("admin:root", { status: "active" });
    expect(sheet.marker("status")).toBe("active");
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);
  });

  it("Scenario: Actions that do not restart the clock", async () => {
    await edit("admin:root", { status: "closed" });
    expect(sheet.marker("confirmed_at")).toBe(OLD);
    await call("admin:root", "PATCH", `/markers/${ID}`, { version: NOW_ISO, status: "hidden" });
    expect(sheet.marker("confirmed_at")).toBe(OLD);
    await call("jdoe", "DELETE", `/markers/${ID}`);
    expect(sheet.marker("confirmed_at")).toBe(OLD);
  });

  it("Scenario: Actions that do not restart the clock (offers)", async () => {
    sheet.tabs.pending!.push([ID, "jdoe", "bob", OLD, "2027-01-01T00:00:00.000Z"]);
    await call("bob", "POST", `/markers/${ID}/transfer/decline`);
    expect(sheet.marker("confirmed_at")).toBe(OLD);
    sheet.tabs.pending!.push([ID, "jdoe", "bob", OLD, "2027-01-01T00:00:00.000Z"]);
    await call("jdoe", "DELETE", `/markers/${ID}/transfer`);
    expect(sheet.marker("confirmed_at")).toBe(OLD);
  });
});

describe("Delete a marker", () => {
  it("Scenario: Owner deletes", async () => {
    const res = await call("jdoe", "DELETE", `/markers/${ID}`);
    expect(res.status).toBe(200);
    expect(sheet.marker("status")).toBe("deleted");
    expect(sheet.marker("name")).toBe("Clinic");
    expect(JSON.parse(bucket.files.get("atlas.json")!.body).markers).toEqual([]);
    expect(sheet.lastChange().action).toBe("delete");
  });

  it("Scenario: Editor tries to delete", async () => {
    expect((await call("asmith", "DELETE", `/markers/${ID}`)).status).toBe(403);
    expect(sheet.marker("status")).toBe("active");
  });

  it("hides a deleted marker from all but admins, who can restore it", async () => {
    await call("jdoe", "DELETE", `/markers/${ID}`);
    expect((await call("jdoe", "GET", `/markers/${ID}`)).status).toBe(404);
    expect((await call("admin:root", "GET", `/markers/${ID}`)).status).toBe(200);
    const res = await call("admin:root", "PATCH", `/markers/${ID}`, {
      version: NOW_ISO,
      status: "active",
    });
    expect(res.status).toBe(200);
    expect(sheet.marker("status")).toBe("active");
  });
});

describe("Marker roles and permissions", () => {
  it("Scenario: Orphaned marker", async () => {
    sheet.tabs.private![1] = [ID, "", "", "", ""];
    expect((await edit("jdoe", { fields: { notes: "x" } })).status).toBe(403);
    expect((await edit("admin:root", { fields: { notes: "x" } })).status).toBe(200);
  });

  it("refuses a stranger everything", async () => {
    const paths: [string, string, unknown?][] = [
      ["GET", `/markers/${ID}`],
      ["PATCH", `/markers/${ID}`, { version: OLD, fields: { notes: "x" } }],
      ["POST", `/markers/${ID}/confirm`],
      ["DELETE", `/markers/${ID}`],
      ["POST", `/markers/${ID}/editors`, { username: "me" }],
      ["DELETE", `/markers/${ID}/editors/asmith`],
      ["POST", `/markers/${ID}/transfer`, { username: "me" }],
      ["DELETE", `/markers/${ID}/transfer`],
    ];
    for (const [method, path, body] of paths) {
      expect((await call("stranger", method, path, body)).status).toBe(403);
    }
    expect(sheet.marker("updated_at")).toBe(OLD);
  });

  it("Scenario: Editor opens the form", async () => {
    const res = await call("asmith", "GET", `/markers/${ID}`);
    const raw = await res.text();
    expect(res.status).toBe(200);
    for (const secret of ["jdoe", '"owner"', '"editors"']) {
      expect(raw).not.toContain(secret);
    }
    // Editors see contact details and the opt-in (specs/marker-ownership, specs/contact-relay).
    expect(JSON.parse(raw).contact).toEqual({
      contact_name: "J Doe",
      contact_email: SECRET_EMAIL,
      contact: "",
    });
  });

  it("gives the owner the private fields", async () => {
    const res = await call("jdoe", "GET", `/markers/${ID}`);
    expect(await res.json()).toMatchObject({
      role: "owner",
      owner: "jdoe",
      editors: ["asmith"],
      contact: { contact_email: SECRET_EMAIL },
    });
  });

  it("takes contact details from an editor", async () => {
    const contact = { contact_email: "x@example.org" };
    expect((await edit("asmith", { contact })).status).toBe(200);
    expect(sheet.priv("contact_email")).toBe("x@example.org");
  });

  it("Scenario: Admin assigns an orphan", async () => {
    sheet.tabs.private![1] = [ID, "", "", "", ""];
    await edit("admin:root", { owner: "jdoe" });
    expect(sheet.priv("owner")).toBe("jdoe");
    expect(sheet.lastChange().fields).toContainEqual({ field: "owner", from: "", to: "jdoe" });
  });

  it("creates a private row for a marker that has none", async () => {
    sheet.tabs.private!.pop();
    await edit("admin:root", { owner: "jdoe" });
    expect(sheet.priv("id")).toBe(ID);
    expect(sheet.priv("owner")).toBe("jdoe");
  });

  it("Scenario: Username case", async () => {
    sheet.tabs.private![1]![1] = "JDoe";
    expect((await edit("jdoe", { fields: { notes: "x" } })).status).toBe(200);
  });
});

describe("Manage editors", () => {
  const add = (username: string, who = "jdoe") =>
    call(who, "POST", `/markers/${ID}/editors`, { username });

  it("Scenario: Add an editor", async () => {
    expect((await add("Bob")).status).toBe(200);
    expect(sheet.priv("editors")).toBe("asmith,bob");
    expect(sheet.lastChange().fields).toEqual([
      { field: "editors", from: "asmith", to: "asmith,bob" },
    ]);
  });

  it("Scenario: Remove an editor", async () => {
    await call("jdoe", "DELETE", `/markers/${ID}/editors/asmith`);
    expect(text(sheet.priv("editors"))).toBe("");
    expect((await call("asmith", "POST", `/markers/${ID}/confirm`)).status).toBe(403);
  });

  it("Scenario: Owner added as editor", async () => {
    const res = await add("JDoe");
    expect(res.status).toBe(422);
    expect(await res.json()).toMatchObject({ error: "That person already owns this marker." });
    expect(sheet.priv("editors")).toBe("asmith");
    expect(bucket.writes).toBe(0);
  });

  it("Scenario: Editor already listed", async () => {
    expect((await add("ASMITH")).status).toBe(200);
    expect(sheet.priv("editors")).toBe("asmith");
    expect(sheet.marker("confirmed_at")).toBe(OLD);
    expect(bucket.writes).toBe(0);
  });

  it("refuses an ID with separators", async () => {
    expect((await add("a,b")).status).toBe(422);
  });

  it("Scenario: Editor tries to share", async () => {
    expect((await add("bob", "asmith")).status).toBe(403);
  });
});

describe("Transfer ownership", () => {
  const offer = (username = "asmith", who = "jdoe") =>
    call(who, "POST", `/markers/${ID}/transfer`, { username });
  const accept = (who = "asmith") => call(who, "POST", `/markers/${ID}/transfer/accept`);

  it("Scenario: Offer made", async () => {
    expect((await offer()).status).toBe(200);
    expect(sheet.priv("owner")).toBe("jdoe");
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);
    const me = (await (await call("asmith", "GET", "/me")).json()) as {
      offers: { marker_id: string; from: string }[];
    };
    expect(me.offers).toMatchObject([{ marker_id: ID, from: "jdoe" }]);
    const form = await (await call("jdoe", "GET", `/markers/${ID}`)).json();
    expect(form).toMatchObject({ offer_to: "asmith" });
  });

  it("Scenario: Offer accepted", async () => {
    await offer();
    sheet.setMarker("confirmed_at", OLD);
    expect((await accept()).status).toBe(200);
    expect(sheet.priv("owner")).toBe("asmith");
    expect(sheet.priv("editors")).toBe("jdoe");
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);
    expect(sheet.lastChange()).toMatchObject({
      user: "asmith",
      action: "transfer",
      fields: [{ field: "owner", from: "jdoe", to: "asmith" }],
    });
    expect((await accept()).status).toBe(410);
  });

  it("Scenario: Offer declined", async () => {
    await offer();
    expect((await call("asmith", "POST", `/markers/${ID}/transfer/decline`)).status).toBe(200);
    expect(sheet.priv("owner")).toBe("jdoe");
    expect((await accept()).status).toBe(410);
  });

  it("Scenario: Offer expired or cancelled", async () => {
    sheet.tabs.pending!.push([ID, "jdoe", "asmith", OLD, "2026-11-01T00:00:00.000Z"]);
    expect((await accept()).status).toBe(410);
    expect(sheet.priv("owner")).toBe("jdoe");
    await offer();
    expect((await call("jdoe", "DELETE", `/markers/${ID}/transfer`)).status).toBe(200);
    expect((await accept()).status).toBe(410);
    expect(sheet.priv("owner")).toBe("jdoe");
  });

  it("Scenario: Someone else accepts", async () => {
    await offer();
    expect((await accept("mallory")).status).toBe(403);
    expect((await accept("jdoe")).status).toBe(403);
    expect(sheet.priv("owner")).toBe("jdoe");
  });

  it("Scenario: Ownership changes while an offer is pending", async () => {
    await offer();
    await call("admin:root", "PATCH", `/markers/${ID}`, { version: NOW_ISO, owner: "carol" });
    expect(sheet.priv("owner")).toBe("carol");
    expect((await accept()).status).toBe(410);
  });

  it("ends an offer when the owner is changed in the sheet", async () => {
    await offer();
    sheet.tabs.private![1]![1] = "carol";
    expect((await accept()).status).toBe(410);
  });

  it("allows only one offer at a time", async () => {
    await offer("bob");
    await offer("carol");
    expect((await accept("bob")).status).toBe(403);
    expect((await accept("carol")).status).toBe(200);
  });

  it("refuses offering to the owner, or a marker with no owner", async () => {
    expect((await offer("jdoe")).status).toBe(422);
    sheet.tabs.private![1] = [ID, "", "", "", ""];
    expect((await offer("bob", "admin:root")).status).toBe(409);
  });

  it("Scenario: Pending transfer not published", async () => {
    await offer("carol-the-recipient");
    for (const file of bucket.files.values()) {
      expect(file.body).not.toContain("carol-the-recipient");
    }
  });
});

describe("My markers", () => {
  type Me = {
    username: string;
    admin: boolean;
    markers: { id: string; role: string; status: string; problems?: string[] }[];
  };
  const me = async (who: string) => (await (await call(who, "GET", "/me")).json()) as Me;

  it("Scenario: Owner and editor", async () => {
    expect((await me("jdoe")).markers).toMatchObject([{ id: ID, role: "owner" }]);
    expect((await me("asmith")).markers).toMatchObject([{ id: ID, role: "editor" }]);
    expect((await me("stranger")).markers).toEqual([]);
  });

  it("lists only an admin's own markers, and says they are an admin", async () => {
    const result = await me("admin:root");
    expect(result).toMatchObject({ username: "root", admin: true, markers: [] });
  });

  it("Scenario: Dates in My markers (start date and date added)", async () => {
    expect((await me("jdoe")).markers[0]).toMatchObject({
      created_at: new Date(OLD).toISOString(),
    });
    expect((await me("jdoe")).markers[0]).not.toHaveProperty("started_at");
    sheet.setMarker("started_at", 2016);
    expect((await me("jdoe")).markers[0]).toMatchObject({ started_at: "2016" });
  });

  it("Scenario: Marker failing validation", async () => {
    sheet.setMarker("type", "Hospital");
    expect((await me("jdoe")).markers[0]?.problems).toEqual(["unknown type: Hospital"]);
    const res = await edit("jdoe", { fields: { type: "Clinical" } });
    expect(res.status).toBe(200);
    expect((await me("jdoe")).markers[0]?.problems).toBeUndefined();
  });

  it("Scenario: Closed marker", async () => {
    sheet.setMarker("status", "closed");
    expect((await me("jdoe")).markers).toMatchObject([{ status: "closed" }]);
  });

  it("Close and reopen: Scenario: Owner closes a site", async () => {
    const res = await call("jdoe", "POST", `/markers/${ID}/close`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; marker: { status: string } };
    expect(body.status).toBe("closed");
    expect(body.marker.status).toBe("closed");
    expect(sheet.marker("status")).toBe("closed");
    expect(sheet.marker("confirmed_at")).toBe(OLD);
    expect(sheet.tabs.changes!.at(-1)).toContain("close");
  });

  it("Close and reopen: Scenario: Owner reopens a site", async () => {
    sheet.setMarker("status", "closed");
    const res = await call("jdoe", "POST", `/markers/${ID}/reopen`);
    expect(res.status).toBe(200);
    expect(sheet.marker("status")).toBe("active");
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);
    expect(sheet.tabs.changes!.at(-1)).toContain("reopen");
  });

  it("Close and reopen: Scenario: Marker in another status", async () => {
    sheet.setMarker("status", "hidden");
    expect((await call("jdoe", "POST", `/markers/${ID}/close`)).status).toBe(409);
    expect((await call("jdoe", "POST", `/markers/${ID}/reopen`)).status).toBe(409);
    expect(sheet.marker("status")).toBe("hidden");
  });

  it("Scenario: Editor tries to close", async () => {
    expect((await call("asmith", "POST", `/markers/${ID}/close`)).status).toBe(403);
    sheet.setMarker("status", "closed");
    expect((await call("asmith", "POST", `/markers/${ID}/reopen`)).status).toBe(403);
    expect(sheet.marker("status")).toBe("closed");
  });

  it("Still current: Scenario: Closed site", async () => {
    sheet.setMarker("status", "closed");
    expect((await call("jdoe", "POST", `/markers/${ID}/confirm`)).status).toBe(409);
    expect(sheet.marker("confirmed_at")).toBe(OLD);
  });

  it("Scenario: Deleted marker", async () => {
    sheet.setMarker("status", "deleted");
    expect((await me("jdoe")).markers).toEqual([]);
  });

  it("never returns someone else's owner, editors or contact details", async () => {
    const raw = await (await call("asmith", "GET", "/me")).text();
    for (const secret of [SECRET_EMAIL, "J Doe", '"jdoe"']) expect(raw).not.toContain(secret);
  });
});

describe("Publish after Atlas edits", () => {
  it("Scenario: Marker saved", async () => {
    await edit("jdoe", { fields: { name: "Renamed" } });
    expect(JSON.parse(bucket.files.get("atlas.json")!.body).markers[0].name).toBe("Renamed");
  });

  it("Scenario: Publish fails after a save", async () => {
    bucket.failing = true;
    const res = await edit("jdoe", { fields: { name: "Renamed" } });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ published: false, version: NOW_ISO });
    expect(sheet.marker("name")).toBe("Renamed");
  });

  it("Scenario: Editor change", async () => {
    await call("jdoe", "POST", `/markers/${ID}/editors`, { username: "bob" });
    expect(bucket.writes).toBe(1);
  });

  it("Scenario: No public change", async () => {
    sheet.tabs.pending!.push([ID, "jdoe", "bob", OLD, "2027-01-01T00:00:00.000Z"]);
    await call("bob", "POST", `/markers/${ID}/transfer/decline`);
    expect(bucket.writes).toBe(0);
  });

  it("Scenario: Two saves at once", async () => {
    sheet.tabs.markers!.push(
      sheet.tabs.markers![1]!.map((c, i) => (i === 0 ? "00000000-0000-4000-8000-000000000002" : c)),
    );
    sheet.tabs.private!.push(["00000000-0000-4000-8000-000000000002", "jdoe", "", "", ""]);
    const [a, b] = await Promise.all([
      edit("jdoe", { fields: { name: "A" } }),
      call("jdoe", "PATCH", "/markers/00000000-0000-4000-8000-000000000002", {
        version: OLD,
        fields: { name: "B" },
      }),
    ]);
    expect([a.status, b.status]).toEqual([200, 200]);
    const names = JSON.parse(bucket.files.get("atlas.json")!.body).markers.map(
      (m: { name: string }) => m.name,
    );
    expect(names).toEqual(["A", "B"]);
  });
});

describe("Private fields stay private", () => {
  it("Scenario: Contact email not published", async () => {
    await edit("jdoe", { fields: { notes: "hello" } });
    for (const file of bucket.files.values()) {
      for (const secret of [SECRET_EMAIL, "J Doe", "asmith"]) {
        expect(file.body).not.toContain(secret);
      }
    }
  });

  it("leaks nothing private in error responses", async () => {
    const cases = [
      await edit("jdoe", { fields: { url: "bad" } }),
      await edit("asmith", { contact: { contact_name: "x" } }),
      await call("stranger", "GET", `/markers/${ID}`),
      await call("stranger", "POST", `/markers/${ID}/transfer/accept`),
    ];
    for (const res of cases) {
      const raw = await res.text();
      expect(raw).not.toContain(SECRET_EMAIL);
      expect(raw).not.toContain("J Doe");
    }
  });
});

describe("Logo upload", () => {
  async function upload(bytes: Buffer, name = "logo.png") {
    const form = new FormData();
    form.set("logo", new File([new Uint8Array(bytes)], name));
    const app = createApp({
      siteUrl: "https://atlas.example.org",
      sheet,
      snapshots: bucket,
      auth: { publishSecret: "s" },
      editing: {
        store: sheet,
        verifyPerson: async () => ({ username: "jdoe", admin: false }),
        logos: {
          publicPrefix: "https://bucket.example/",
          listLogos: async () => [],
          removeLogos: async () => {},
          async saveLogo(file, body) {
            saved.set(file, body);
            return `https://bucket.example/${file}`;
          },
        },
      },
    });
    return app.request("/api/logos", {
      method: "POST",
      headers: { Authorization: "Bearer x" },
      body: form,
    });
  }
  const picture = (width: number, height: number) =>
    sharp({ create: { width, height, channels: 3, background: "red" } });

  it("Scenario: Oversized photo", async () => {
    const res = await upload(await picture(2000, 1000).jpeg().toBuffer(), "photo.jpg");
    expect(res.status).toBe(201);
    const stored = [...saved.values()][0]!;
    const info = await sharp(stored).metadata();
    expect([info.format, info.width, info.height]).toEqual(["webp", 300, 150]);
  });

  it("leaves a small logo at its own size", async () => {
    await upload(await picture(100, 80).png().toBuffer());
    const info = await sharp([...saved.values()][0]!).metadata();
    expect([info.width, info.height]).toEqual([100, 80]);
  });

  it("Scenario: Unsupported file", async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>');
    expect((await upload(svg, "logo.svg")).status).toBe(422);
    expect((await upload(Buffer.from("not an image"), "logo.png")).status).toBe(422);
    expect((await upload(Buffer.alloc(2 * 1024 * 1024 + 1), "big.png")).status).toBe(422);
    expect(saved.size).toBe(0);
  });
});

it("uses the group name configured for admins", () => {
  expect(ADMIN_GROUP).toBe("atlas-administrators");
});

describe("Edit timings are logged", () => {
  const timingLines = (spy: { mock: { calls: unknown[][] } }, event: string) =>
    spy.mock.calls
      .map(([line]) => String(line))
      .filter((line) => line.includes(`"event":"${event}"`))
      .map((line) => JSON.parse(line) as Record<string, unknown> & { steps: object });

  it("Scenario: Username in the path", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      await call("jdoe", "DELETE", `/markers/${ID}/editors/asmith`);
      const [line] = timingLines(log, "timing");
      expect(line).toMatchObject({
        route: "DELETE /api/markers/:id/editors/:username",
        status: 200,
      });
      expect(Object.keys(line!.steps)).toEqual(
        expect.arrayContaining(["auth.verify", "sheet.readEdits", "sheet.updateCells", "publish"]),
      );
      const [publish] = timingLines(log, "publish-timing");
      expect(publish).toMatchObject({ caller: "edit", result: "published" });
      expect(Object.keys(publish!.steps)).toEqual(
        expect.arrayContaining(["sheet.read", "files.write", "sheet.writeProblems"]),
      );
      const all = log.mock.calls.map(([l]) => String(l)).filter((l) => l.includes("timing"));
      for (const l of all) expect(l).not.toMatch(/asmith|jdoe|example\.org/);
    } finally {
      log.mockRestore();
    }
  });

  it("Scenario: Refused request", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      await call("asmith", "POST", `/markers/${ID}/editors`, { username: "bob" });
      expect(timingLines(log, "timing")).toMatchObject([
        { route: "POST /api/markers/:id/editors", status: 403 },
      ]);
    } finally {
      log.mockRestore();
    }
  });
});

describe("An edit writes its cells in one call", () => {
  it("adds an editor with one read and one write, then checks and logs together", async () => {
    const events: string[] = [];
    const slow =
      <A extends unknown[], R>(name: string, f: (...a: A) => Promise<R>) =>
      async (...a: A) => {
        events.push(`${name}:start`);
        await new Promise((r) => setTimeout(r, 5));
        const out = await f(...a);
        events.push(`${name}:end`);
        return out;
      };
    sheet.readEdits = slow("readEdits", sheet.readEdits.bind(sheet));
    sheet.updateCells = slow("updateCells", sheet.updateCells.bind(sheet));
    sheet.readCell = slow("readCell", sheet.readCell.bind(sheet));
    sheet.appendRow = slow("appendRow", sheet.appendRow.bind(sheet));

    expect((await call("jdoe", "POST", `/markers/${ID}/editors`, { username: "bob" })).status).toBe(
      200,
    );
    // The publish that follows makes none of these calls.
    const edit = events;
    expect(edit.filter((e) => e.endsWith(":start"))).toEqual([
      "readEdits:start",
      "updateCells:start",
      expect.stringMatching(/^(readCell|appendRow):start$/),
      expect.stringMatching(/^(readCell|appendRow):start$/),
    ]);
    // The check and the log both start before either ends.
    expect(edit.slice(4, 6).every((e) => e.endsWith(":start"))).toBe(true);
    expect(sheet.priv("editors")).toBe("asmith,bob");
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);
    expect(sheet.lastChange().fields).toEqual([
      { field: "editors", from: "asmith", to: "asmith,bob" },
    ]);
  });
});

// specs/user-sign-in, "Weighty actions need a recent sign-in". `#<minutes>` on a test token is
// how long ago the person signed in (testing.ts, testPerson).
describe("Weighty actions need a recent sign-in", () => {
  const offer = (who: string) =>
    call(who, "POST", `/markers/${ID}/transfer`, { username: "asmith" });
  const signInAgain = { error: "Please sign in again to do this.", code: "sign-in-again" };

  it("Scenario: Offering a transfer on a long sign-in", async () => {
    const res = await offer(`jdoe#${3 * 24 * 60}`);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(signInAgain);
    const form = await (await call("jdoe", "GET", `/markers/${ID}`)).json();
    expect(form).not.toHaveProperty("offer_to");
  });

  it("Scenario: Offering a transfer just after signing in", async () => {
    expect((await offer("jdoe#5")).status).toBe(200);
  });

  it("Scenario: Admin edits someone else's marker", async () => {
    const res = await edit("admin:root#60", { fields: { notes: "admin was here" } });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(signInAgain);
    expect(sheet.marker("notes")).not.toBe("admin was here");
    // Opening the form is reading, and doesn't ask.
    expect((await call("admin:root#60", "GET", `/markers/${ID}`)).status).toBe(200);
  });

  it("Scenario: Ordinary edit on a long sign-in", async () => {
    const long = `jdoe#${3 * 24 * 60}`;
    expect((await edit(long, { fields: { notes: "still here" } })).status).toBe(200);
    expect((await call(long, "POST", `/markers/${ID}/confirm`)).status).toBe(200);
    const added = await call(long, "POST", `/markers/${ID}/editors`, { username: "bob" });
    expect(added.status).toBe(200);
  });

  it("Scenario: Admin edits their own marker", async () => {
    sheet.tabs.private![1]![COLUMNS.private.indexOf("owner")] = "root";
    expect((await edit("admin:root#60", { fields: { notes: "mine" } })).status).toBe(200);
    // Changing its owner, editors or status is admin-only, so that does ask.
    expect((await edit("admin:root#60", { owner: "jdoe" })).status).toBe(401);
    expect((await edit("admin:root#60", { status: "closed" })).status).toBe(401);
    expect(sheet.priv("owner")).toBe("root");
  });

  it("asks an admin adding a marker on someone's behalf, unless they signed in recently", async () => {
    const fields = { name: "New site", latitude: 0.5, longitude: 32.5, type: "Clinical" };
    const res = await call("admin:root#60", "POST", "/markers", { fields, owner: "jdoe" });
    expect(res.status).toBe(401);
    expect(sheet.tabs.private).toHaveLength(2);
    const recent = await call("admin:root#5", "POST", "/markers", { fields, owner: "jdoe" });
    expect(recent.status).toBe(201);
    // Adding one's own marker isn't admin-only, so a long sign-in is fine.
    expect((await call("admin:root#60", "POST", "/markers", { fields })).status).toBe(201);
  });

  it("still answers 403, not a sign-in, to someone without rights", async () => {
    expect((await edit("asmith#60", { owner: "asmith" })).status).toBe(403);
    expect((await offer("asmith#60")).status).toBe(403);
  });

  it("asks an admin sending reminders on a long sign-in", async () => {
    const res = await app.request("/reminders", {
      method: "POST",
      headers: { Authorization: "Bearer admin:root#60" },
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual(signInAgain);
  });
});

describe("Turning messages on (specs/marker-editing, specs/contact-relay)", () => {
  it("Scenario: Turning messages on", async () => {
    const res = await edit("asmith", { contact: { contact: "yes" } });
    expect(res.status).toBe(200);
    expect(sheet.marker("contact")).toBe("yes");
    expect(((await res.json()) as { marker: { contact?: boolean } }).marker.contact).toBe(true);
    expect(sheet.lastChange().fields).toContain("contact");
  });

  it("Scenario: Messages on without an address", async () => {
    const res = await edit("jdoe", { contact: { contact: "yes", contact_email: "" } });
    expect(res.status).toBe(422);
    expect(((await res.json()) as { errors: unknown[] }).errors).toContainEqual({
      field: "contact_email",
      reason: "A contact email is needed to receive messages.",
    });
    expect(sheet.marker("contact")).toBe("");
    expect(sheet.priv("contact_email")).toBe(SECRET_EMAIL);
  });

  it("Scenario: Turning messages off", async () => {
    sheet.setMarker("contact", "yes");
    const res = await edit("jdoe", { contact: { contact: "" } });
    expect(res.status).toBe(200);
    expect(sheet.marker("contact")).toBe("");
    expect(sheet.priv("contact_email")).toBe(SECRET_EMAIL);
    expect(
      ((await res.json()) as { marker: { contact?: boolean } }).marker.contact,
    ).toBeUndefined();
  });

  it("refuses to turn messages on in a sheet without the contact column", async () => {
    const at = sheet.tabs.markers![0]!.indexOf("contact");
    sheet.tabs.markers = sheet.tabs.markers!.map((row) => row.filter((_, i) => i !== at));
    const res = await edit("jdoe", { contact: { contact: "yes" } });
    expect(res.status).toBe(503);
    expect((await edit("jdoe", { fields: { notes: "still editable" } })).status).toBe(200);
  });

  it("refuses an opt-in that is neither yes nor blank", async () => {
    expect((await edit("jdoe", { contact: { contact: "maybe" } })).status).toBe(400);
  });

  it("can add a marker with messages on", async () => {
    const res = await call("jdoe", "POST", "/markers", {
      fields: { name: "New", latitude: 1, longitude: 2, type: "Clinical" },
      contact: { contact: "yes", contact_email: "new@example.org" },
    });
    expect(res.status).toBe(201);
    expect(sheet.marker("contact", 2)).toBe("yes");
  });
});

// specs/marker-editing, "Start date on the form"
describe("Start date on the form", () => {
  it("Scenario: Year and month", async () => {
    const res = await edit("jdoe", { fields: { started_at: "2019-03" } });
    expect(res.status).toBe(200);
    expect(sheet.marker("started_at")).toBe("2019-03");
    expect(((await res.json()) as { marker: { started_at?: string } }).marker.started_at).toBe(
      "2019-03",
    );
    expect(sheet.lastChange().fields).toEqual(["started_at"]);
    expect(sheet.marker("confirmed_at")).toBe(NOW_ISO);
  });

  it("Scenario: Year only", async () => {
    expect((await edit("jdoe", { fields: { started_at: " 2019 " } })).status).toBe(200);
    expect(sheet.marker("started_at")).toBe("2019");
  });

  it("Scenario: Clearing the start date", async () => {
    sheet.setMarker("started_at", "2019-03");
    expect((await edit("jdoe", { fields: { started_at: "" } })).status).toBe(200);
    expect(sheet.marker("started_at")).toBe("");
  });

  it("Scenario: Future date refused", async () => {
    const res = await edit("jdoe", { fields: { started_at: "2099-01" } });
    expect(res.status).toBe(422);
    expect(((await res.json()) as { errors: unknown[] }).errors).toContainEqual({
      field: "started_at",
      reason: "started_at must be a year from 2004, or a year and month, not in the future",
    });
    expect(sheet.marker("started_at")).toBe("");
    expect(sheet.marker("updated_at")).toBe(OLD);
  });

  it("Scenario: Editing a marker with a start date", async () => {
    // Typed into the sheet before the column was text: Sheets stored the number 2019.
    sheet.setMarker("started_at", 2019);
    const res = await call("jdoe", "GET", `/markers/${ID}`);
    expect(((await res.json()) as { fields: { started_at: string } }).fields.started_at).toBe(
      "2019",
    );
  });

  it("can add a marker with a start date", async () => {
    const res = await call("jdoe", "POST", "/markers", {
      fields: { name: "New", latitude: 1, longitude: 2, type: "Clinical", started_at: "2016" },
    });
    expect(res.status).toBe(201);
    expect(sheet.marker("started_at", 2)).toBe("2016");
  });

  it("refuses a start date in a sheet without the started_at column", async () => {
    const at = sheet.tabs.markers![0]!.indexOf("started_at");
    sheet.tabs.markers = sheet.tabs.markers!.map((row) => row.filter((_, i) => i !== at));
    expect((await edit("jdoe", { fields: { started_at: "2019" } })).status).toBe(503);
    expect((await edit("jdoe", { fields: { notes: "x", started_at: "" } })).status).toBe(200);
    const added = await call("jdoe", "POST", "/markers", {
      fields: { name: "New", latitude: 1, longitude: 2, type: "Clinical", started_at: "" },
    });
    expect(added.status).toBe(201);
  });
});

// specs/ownership-review, "Ownership of every marker for admins"
describe("Ownership of every marker for admins", () => {
  interface Entry {
    id: string;
    name: string;
    country: string;
    status: string;
    owner: string;
    editors: string[];
    transfer?: { to: string; expires_at: string };
    claims: { username: string; created_at: string }[];
  }
  const row = (cells: Record<string, string | number>) =>
    COLUMNS.markers.map((c) => cells[c] ?? "");

  beforeEach(() => {
    const extra = { latitude: 0.33, longitude: 32.58, type: "Clinical", updated_at: OLD };
    sheet.tabs.markers!.push(
      row({ ...extra, id: "m-hidden", name: "Hidden site", status: "hidden" }),
      row({ ...extra, id: "m-closed", name: "Closed site", status: "closed" }),
      row({ ...extra, id: "m-gone", name: "Gone site", status: "deleted" }),
    );
    sheet.tabs.private!.push(["m-closed", "bkim", "", "", ""], ["m-gone", "bkim", "", "", ""]);
    sheet.tabs.claims!.push(
      ["c1", "m-hidden", "cdoe", "I run it", OLD, "pending", "", "", ""],
      ["c2", "m-hidden", "dlee", "Me too", NOW_ISO, "pending", "", "", ""],
      ["c3", "m-hidden", "elin", "Old", OLD, "declined", "", "", ""],
    );
  });

  const ownership = async (who: string) => {
    const res = await call(who, "GET", "/ownership");
    return {
      res,
      body: res.status === 200 ? ((await res.json()) as { markers: Entry[] }) : undefined,
    };
  };

  it("Scenario: An admin gets every marker's ownership", async () => {
    expect(
      (await call("jdoe", "POST", `/markers/${ID}/transfer`, { username: "bkim" })).status,
    ).toBe(200);
    const { res, body } = await ownership("admin:root");
    expect(res.status).toBe(200);
    const byId = new Map(body!.markers.map((m) => [m.id, m]));
    expect([...byId.keys()].sort()).toEqual([ID, "m-closed", "m-hidden"].sort());
    expect(byId.get(ID)).toMatchObject({
      name: "Clinic",
      country: "KE",
      status: "active",
      owner: "jdoe",
      editors: ["asmith"],
      transfer: { to: "bkim" },
      claims: [],
    });
    expect(byId.get(ID)!.transfer!.expires_at).toBeTruthy();
    expect(byId.get("m-closed")).toMatchObject({ status: "closed", owner: "bkim", editors: [] });
    expect(byId.get("m-hidden")).toMatchObject({
      status: "hidden",
      owner: "",
      country: "UG",
      claims: [
        { username: "cdoe", created_at: OLD },
        { username: "dlee", created_at: NOW_ISO },
      ],
    });
    expect(byId.get("m-hidden")!.transfer).toBeUndefined();
  });

  it("Scenario: Someone who isn't an admin is refused", async () => {
    const { res } = await ownership("jdoe");
    expect(res.status).toBe(403);
    expect(JSON.stringify(await res.json())).not.toContain("asmith");
  });

  it("Scenario: A visitor is refused", async () => {
    expect((await call(undefined, "GET", "/ownership")).status).toBe(401);
    expect((await call("bad", "GET", "/ownership")).status).toBe(401);
  });

  it("Scenario: No private details beyond ownership", async () => {
    const res = await call("admin:root", "GET", "/ownership");
    const raw = await res.text();
    expect(raw).not.toContain(SECRET_EMAIL);
    expect(raw).not.toContain("J Doe");
    expect(raw).not.toContain("I run it");
    expect(raw).not.toContain("email");
  });

  it("Scenario: An older sign-in is enough", async () => {
    expect((await ownership("admin:root#60")).res.status).toBe(200);
  });
});
