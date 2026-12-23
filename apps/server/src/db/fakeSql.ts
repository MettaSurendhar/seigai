import { SQL, type Sql } from "./postgres";

/** In-memory stand-in for the app's few SQL statements (tests only). */
export type FakeSql = Sql & { presentations: Map<string, unknown>; events: unknown[]; calls: string[]; failNext?: boolean };

export function fakeSql(): FakeSql {
  const presentations = new Map<string, unknown>();
  const events: { t: number; data: unknown }[] = [];
  const calls: string[] = [];
  const sql = (async (text: string, params: unknown[] = []) => {
    calls.push(text);
    if (sql.failNext) {
      sql.failNext = false;
      throw new Error("connection lost");
    }
    switch (text) {
      case SQL.schema:
        return { rows: [] };
      case SQL.listPresentations:
        return { rows: [...presentations.values()].map((data) => ({ data: structuredClone(data) })) };
      case SQL.upsertPresentation:
        presentations.set(String(params[0]), JSON.parse(String(params[1])));
        return { rows: [] };
      case SQL.deletePresentation:
        presentations.delete(String(params[0]));
        return { rows: [] };
      case SQL.insertEvent:
        events.push({ t: Number(params[0]), data: JSON.parse(String(params[1])) });
        return { rows: [] };
      case SQL.readEvents:
        return { rows: events.filter((e) => e.t >= Number(params[0])).sort((a, b) => a.t - b.t).map((e) => ({ data: e.data })) };
      default:
        throw new Error(`fakeSql: unknown statement ${text.slice(0, 40)}`);
    }
  }) as unknown as FakeSql;
  sql.presentations = presentations;
  sql.events = events;
  sql.calls = calls;
  return sql;
}
