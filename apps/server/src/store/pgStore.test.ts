import { describe, expect, it } from "vitest";
import { PgEventLog } from "../analytics/pgEventLog";
import { databaseHost, SQL } from "../db/postgres";
import { fakeSql } from "../db/fakeSql";
import { PgStore } from "./pgStore";
import { seedDemo } from "./seed";
import { samplePresentation } from "./testing";

describe("PgStore", () => {
  it("saves, lists, updates and deletes, reading the table only once", async () => {
    const sql = fakeSql();
    const store = new PgStore(sql);
    await store.save(samplePresentation({ id: "a", title: "First" }));
    await store.save(samplePresentation({ id: "b", title: "Second" }));
    expect((await store.list()).map((p) => p.title).sort()).toEqual(["First", "Second"]);
    const updated = await store.update("a", (p) => ({ ...p, title: "Renamed" }));
    expect(updated?.title).toBe("Renamed");
    expect((sql.presentations.get("a") as { title: string }).title).toBe("Renamed");
    expect(await store.delete("b")).toBe(true);
    expect(await store.delete("b")).toBe(false);
    expect(await store.get("b")).toBeUndefined();
    expect(sql.calls.filter((c) => c === SQL.listPresentations)).toHaveLength(1);
  });

  it("survives a restart: a new store reads what the old one wrote", async () => {
    const sql = fakeSql();
    await seedDemo(new PgStore(sql));
    const again = new PgStore(sql);
    expect((await again.get("demo-talk"))?.title).toBe("Demo talk");
  });

  it("keeps every one of many concurrent updates", async () => {
    const store = new PgStore(fakeSql());
    await store.save(samplePresentation({ id: "c", glossary: [] }));
    await Promise.all(["A", "B", "C", "D"].map((term) => store.update("c", (p) => ({ ...p, glossary: [...p.glossary, term] }))));
    expect((await store.get("c"))?.glossary.sort()).toEqual(["A", "B", "C", "D"]);
  });

  it("skips rows that no longer match the schema, and retries a failed first load", async () => {
    const sql = fakeSql();
    sql.presentations.set("bad", { id: "bad" });
    sql.presentations.set("ok", samplePresentation({ id: "ok" }));
    const store = new PgStore(sql);
    sql.failNext = true;
    await expect(store.list()).rejects.toThrow("connection lost");
    expect((await store.list()).map((p) => p.id)).toEqual(["ok"]);
  });

  it("does not change memory when the database write fails", async () => {
    const sql = fakeSql();
    const store = new PgStore(sql);
    await store.save(samplePresentation({ id: "d", title: "Before" }));
    sql.failNext = true;
    await expect(store.update("d", (p) => ({ ...p, title: "After" }))).rejects.toThrow();
    expect((await store.get("d"))?.title).toBe("Before");
  });
});

describe("PgEventLog", () => {
  it("records events and reads them back by time", async () => {
    let now = 1000;
    const log = new PgEventLog(fakeSql(), () => now);
    log.record({ type: "page_view", v: "a" });
    now = 5000;
    log.record({ type: "live_start", v: "a" });
    expect((await log.read()).map((e) => e.type)).toEqual(["page_view", "live_start"]);
    expect((await log.read(2000)).map((e) => e.type)).toEqual(["live_start"]);
  });

  it("keeps going when a write fails", async () => {
    const sql = fakeSql();
    const log = new PgEventLog(sql);
    sql.failNext = true;
    log.record({ type: "page_view", v: "a" });
    log.record({ type: "hold", v: "a" });
    expect((await log.read()).map((e) => e.type)).toEqual(["hold"]);
  });
});

describe("databaseHost", () => {
  it("shows only the host, never the password", () => {
    expect(databaseHost("postgresql://user:secret@ep-cool-1.us-east-2.aws.neon.tech/neondb?sslmode=require")).toBe("ep-cool-1.us-east-2.aws.neon.tech");
  });
});
