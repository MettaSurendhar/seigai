import { useState } from "react";
import type { UsageCount } from "@signstage/shared";
import { num } from "./labels";

/**
 * Small, dependency-free charts for /usage. One series each, so one plum (--p9, checked
 * against both surfaces) and no legend; the heading says what is plotted. Every chart
 * has a table view, and every mark has a hover/focus tooltip.
 */

type Day = { day: string; devices: number; events: number };

const niceMax = (max: number) => {
  if (max <= 4) return 4;
  const step = 10 ** Math.floor(Math.log10(max));
  const m = Math.ceil(max / step);
  return (m <= 2 ? 2 : m <= 5 ? 5 : 10) * step;
};
const dayLabel = (iso: string, long = false) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString([], { month: "short", day: "numeric", timeZone: "UTC", ...(long ? { weekday: "short" } : {}) });

export function TableToggle({ table, onChange }: { table: boolean; onChange: (t: boolean) => void }) {
  return (
    <button type="button" className="btn btn-sm btn-ghost" aria-pressed={table} onClick={() => onChange(!table)}>
      {table ? "Show chart" : "Show table"}
    </button>
  );
}

/** Active devices per day, as columns. */
export function DailyColumns({ days }: { days: Day[] }) {
  const [hover, setHover] = useState<number>();
  const [table, setTable] = useState(false);
  const max = niceMax(Math.max(0, ...days.map((d) => d.devices)));
  const ticks = [0, max / 2, max];
  const H = 180;
  const every = Math.max(1, Math.ceil(days.length / 8)); // at most about 8 date labels
  const shown = hover === undefined ? undefined : days[hover];

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="daily-title">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id="daily-title" className="text-lg font-bold">Active devices per day</h2>
          <p className="text-sm text-muted">Each browser counts once a day. Days are in UTC.</p>
        </div>
        <TableToggle table={table} onChange={setTable} />
      </div>
      {table ? (
        <div className="max-h-[320px] overflow-auto">
          <table className="w-full text-left text-[15px]">
            <thead className="sticky top-0 bg-surface text-sm text-muted"><tr><th className="py-1.5 font-semibold">Day</th><th className="font-semibold text-right">Devices</th><th className="font-semibold text-right">Events</th></tr></thead>
            <tbody>{[...days].reverse().map((d) => <tr key={d.day} className="border-t border-line"><td className="py-1.5">{dayLabel(d.day, true)}</td><td className="text-right tabular-nums">{num(d.devices)}</td><td className="text-right tabular-nums">{num(d.events)}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-[auto_1fr] gap-x-2">
          <div className="relative text-right text-xs text-muted tabular-nums" style={{ height: H }} aria-hidden="true">
            {ticks.map((t) => <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: H - (t / max) * H }}>{num(t)}</span>)}
          </div>
          <div className="relative" style={{ height: H }} onMouseLeave={() => setHover(undefined)}>
            {ticks.map((t) => <div key={t} aria-hidden="true" className="absolute inset-x-0 border-t border-line" style={{ top: H - (t / max) * H }} />)}
            <ol className="absolute inset-0 flex items-end" aria-label="Active devices per day">
              {days.map((d, i) => (
                <li key={d.day} className="flex h-full min-w-0 flex-1 justify-center">
                  <button
                    type="button"
                    className="group flex h-full w-full items-end justify-center px-px focus-visible:outline-offset-[-2px]"
                    aria-label={`${dayLabel(d.day, true)}: ${d.devices} devices, ${d.events} events`}
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(undefined)}
                  >
                    <span
                      className={`block w-full max-w-6 rounded-t-[4px] bg-plum-9 transition-opacity ${hover !== undefined && hover !== i ? "opacity-45" : ""}`}
                      style={{ height: d.devices ? Math.max(3, (d.devices / max) * H) : 0 }}
                    />
                  </button>
                </li>
              ))}
            </ol>
            {shown && hover !== undefined && (
              <div
                role="status"
                className="pointer-events-none absolute z-10 rounded-[10px] border border-line bg-surface px-3 py-2 text-sm shadow-lg"
                style={{ left: `${((hover + 0.5) / days.length) * 100}%`, top: 0, transform: `translateX(${hover > days.length / 2 ? "-105%" : "5%"})` }}
              >
                <b className="block text-heading">{dayLabel(shown.day, true)}</b>
                <span className="block tabular-nums">{num(shown.devices)} {shown.devices === 1 ? "device" : "devices"}</span>
                <span className="block text-muted tabular-nums">{num(shown.events)} events</span>
              </div>
            )}
          </div>
          <span />
          <div className="relative mt-1.5 flex text-xs text-muted" aria-hidden="true">
            {days.map((d, i) => <span key={d.day} className="min-w-0 flex-1 text-center whitespace-nowrap">{i % every === 0 && <span className={(i / every) % 2 ? "max-sm:hidden" : ""}>{dayLabel(d.day)}</span>}</span>)}
          </div>
        </div>
      )}
    </section>
  );
}

type BarProps = {
  title: string;
  hint?: string;
  rows: UsageCount[];
  /** Which number the bar shows; the other goes in the tooltip and the table. */
  measure: "events" | "devices";
  label?: (name: string) => string;
  limit?: number;
};

/** Ranked horizontal bars with the value at the tip. */
export function BarList({ title, hint, rows, measure, label = (n) => n, limit = 12 }: BarProps) {
  const [table, setTable] = useState(false);
  const [hover, setHover] = useState<string>();
  const sorted = [...rows].sort((a, b) => b[measure] - a[measure]);
  const top = sorted.slice(0, limit);
  const rest = sorted.slice(limit);
  const list = rest.length
    ? [...top, { name: "Other", events: rest.reduce((s, r) => s + r.events, 0), devices: rest.reduce((s, r) => s + r.devices, 0) }]
    : top;
  const max = Math.max(1, ...list.map((r) => r[measure]));
  const unit = measure === "events" ? "uses" : "devices";
  const other = measure === "events" ? "devices" : "uses";
  const otherOf = (r: UsageCount) => (measure === "events" ? r.devices : r.events);
  const id = title.toLowerCase().replace(/\W+/g, "-");

  return (
    <section className="card p-5 sm:p-6" aria-labelledby={id}>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 id={id} className="text-lg font-bold">{title}</h2>
          {hint && <p className="text-sm text-muted">{hint}</p>}
        </div>
        {list.length > 0 && <TableToggle table={table} onChange={setTable} />}
      </div>
      {list.length === 0 ? (
        <p className="text-muted">Nothing recorded in this period.</p>
      ) : table ? (
        <table className="w-full text-left text-[15px]">
          <thead className="text-sm text-muted"><tr><th className="py-1.5 font-semibold">Name</th><th className="text-right font-semibold">Uses</th><th className="text-right font-semibold">Devices</th></tr></thead>
          <tbody>{list.map((r) => <tr key={r.name} className="border-t border-line"><td className="py-1.5">{r.name === "Other" ? "Other" : label(r.name)}</td><td className="text-right tabular-nums">{num(r.events)}</td><td className="text-right tabular-nums">{num(r.devices)}</td></tr>)}</tbody>
        </table>
      ) : (
        <ul className="grid gap-1" onMouseLeave={() => setHover(undefined)}>
          {list.map((r) => {
            const name = r.name === "Other" ? "Other" : label(r.name);
            const active = hover === r.name;
            return (
              <li
                key={r.name}
                tabIndex={0}
                className="relative grid gap-1 rounded-[8px] px-2 py-1.5 outline-offset-2 hover:bg-plum-2 focus-visible:bg-plum-2"
                aria-label={`${name}: ${r[measure]} ${unit}, ${otherOf(r)} ${other}`}
                onMouseEnter={() => setHover(r.name)}
                onFocus={() => setHover(r.name)}
                onBlur={() => setHover(undefined)}
              >
                <span className="truncate text-[15px]">{name}</span>
                <span className="flex items-center gap-2">
                  <span className="block h-3 rounded-r-[4px] bg-plum-9" style={{ width: `${Math.max(1, (r[measure] / max) * 88)}%` }} aria-hidden="true" />
                  <span className="text-sm font-semibold tabular-nums">{num(r[measure])}</span>
                </span>
                {active && (
                  <span role="status" className="pointer-events-none absolute top-0 right-2 z-10 rounded-[10px] border border-line bg-surface px-3 py-1.5 text-sm shadow-lg">
                    {num(r.events)} {r.events === 1 ? "use" : "uses"}, {num(r.devices)} {r.devices === 1 ? "device" : "devices"}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
