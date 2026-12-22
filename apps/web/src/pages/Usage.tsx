import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { UsageEvent, UsageReport } from "@signstage/shared";
import { AppBar } from "../components/ui/AppBar";
import { SessionBadges } from "../components/ui/Badges";
import { Icon } from "../components/ui/Icon";
import { BarList, DailyColumns } from "../components/usage/UsageCharts";
import { DEVICE_LABELS, featureLabel, num } from "../components/usage/labels";
import { ApiError, downloadUsageCsv, getMe, getUsageReport, passcode, signInWithPasscode, type UsagePeriod } from "../lib/api";
import { useTitle } from "../lib/useTitle";

const PERIODS: { id: UsagePeriod; label: string }[] = [
  { id: "7", label: "7 days" },
  { id: "30", label: "30 days" },
  { id: "all", label: "All time" },
];

/** Admin only: how many people used SignStage, which features, and on what devices. */
export function Usage() {
  useTitle("Usage");
  const [admin, setAdmin] = useState<boolean>();

  useEffect(() => {
    getMe().then((me) => setAdmin(me.role === "admin"), () => setAdmin(false));
  }, []);

  return (
    <div className="page-glow min-h-dvh">
      <AppBar crumbs={<span className="font-semibold text-heading">Usage</span>}>
        <SessionBadges />
        <Link to="/" className="btn btn-ghost">Talks</Link>
      </AppBar>
      <main id="main" className="mx-auto max-w-[1120px] px-4 py-8 sm:px-6 sm:py-10">
        {admin === undefined ? <p role="status" className="text-muted">Loading…</p> : admin ? <Report /> : <AdminSignIn onDone={() => setAdmin(true)} />}
      </main>
    </div>
  );
}

function AdminSignIn({ onDone }: { onDone: () => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setChecking(true);
    setError("");
    try {
      const me = await signInWithPasscode(value);
      if (me.role === "admin") onDone();
      else {
        passcode.clear();
        setError("That passcode can't open usage. Use the admin passcode.");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Try again.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <form onSubmit={submit} className="card mx-auto max-w-[440px] p-6 sm:p-8">
      <h1 className="text-[26px] font-bold">Usage</h1>
      <p className="mt-1 mb-6 text-muted">Only the SignStage team can see usage. Enter the admin passcode.</p>
      <label htmlFor="admin-passcode" className="lbl">Admin passcode</label>
      <div className="relative">
        <Icon name="lock" className="absolute top-[15px] left-3.5 text-muted" />
        <input id="admin-passcode" type="password" autoComplete="current-password" required autoFocus value={value}
          onChange={(e) => setValue(e.target.value)} aria-invalid={error !== ""} aria-describedby={error ? "admin-error" : undefined} className="input pl-11" />
      </div>
      {error && <p id="admin-error" role="alert" className="mt-2 flex items-center gap-2 font-semibold text-danger"><Icon name="alert" />{error}</p>}
      <button type="submit" disabled={checking} className="btn btn-primary btn-lg mt-4 w-full">{checking ? "Checking…" : "Open usage"}</button>
    </form>
  );
}

function Report() {
  const [period, setPeriod] = useState<UsagePeriod>("30");
  const [report, setReport] = useState<UsageReport>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let current = true;
    getUsageReport(period).then(
      (r) => current && setReport(r),
      (e: unknown) => current && setError(e instanceof ApiError ? e.message : "Usage could not be loaded. Try again."),
    );
    return () => {
      current = false;
    };
  }, [period, attempt]);

  async function saveCsv() {
    setSaving(true);
    try {
      const url = URL.createObjectURL(await downloadUsageCsv(period));
      Object.assign(document.createElement("a"), { href: url, download: `signstage-usage-${period === "all" ? "all" : `${period}d`}.csv` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "The file was not made. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const t = report?.totals;
  const tiles: [string, number | undefined, string][] = [
    ["Devices", t?.devices, "Browsers that opened SignStage"],
    ["Presenters", t?.presenters, "Devices that rehearsed or went live"],
    ["Audience", t?.audience, "Devices that joined a talk"],
    ["Live sessions", t?.liveSessions, "Sign-Speak sessions for presenting"],
    ["Lines spoken", t?.linesVoiced, "Signed lines voiced to a room"],
    ["Questions", t?.questions, "Audience questions captioned"],
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-bold">Usage</h1>
          <p className="mt-1 text-muted">Anonymous counts. No names, IP addresses, transcripts, audio or video are stored.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="seg" role="group" aria-label="Period">
            {PERIODS.map((p) => (
              <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => { setReport(undefined); setError(""); setPeriod(p.id); }}>{p.label}</button>
            ))}
          </div>
          <button type="button" className="btn" onClick={() => { setError(""); setAttempt((n) => n + 1); }}>Refresh</button>
          <button type="button" className="btn" disabled={saving} onClick={() => void saveCsv()}><Icon name="download" size={18} />{saving ? "Saving…" : "CSV"}</button>
        </div>
      </div>

      {error && (
        <div role="alert" className="card flex flex-wrap items-center gap-3 p-4">
          <Icon name="alert" className="text-danger" /><span className="font-semibold">{error}</span>
          <button type="button" className="btn ml-auto" onClick={() => { setError(""); setAttempt((n) => n + 1); }}>Try again</button>
        </div>
      )}

      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6" aria-label="Totals">
        {tiles.map(([label, value, hint]) => (
          <li key={label} className="card p-4">
            <span className="block text-sm font-semibold text-muted">{label}</span>
            <b className="mt-1 block text-[30px] leading-tight text-heading tabular-nums">{value === undefined ? "–" : num(value)}</b>
            <span className="mt-1 block text-[13px] leading-snug text-muted">{hint}</span>
          </li>
        ))}
      </ul>

      {!report ? (
        !error && <p role="status" className="text-muted">Loading usage…</p>
      ) : report.totals.events === 0 ? (
        <div className="card grid place-items-center gap-2 p-10 text-center">
          <h2 className="text-xl font-bold">No usage in this period</h2>
          <p className="text-muted">Counts appear here as people open talks, rehearse and join.</p>
        </div>
      ) : (
        <>
          <DailyColumns days={report.byDay} />
          <BarList title="Features used" hint="How many times each feature was used. Hover for the number of devices." rows={report.features} measure="events" label={featureLabel} limit={14} />
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-3">
            <BarList title="Device type" rows={report.deviceTypes} measure="devices" label={(n) => DEVICE_LABELS[n] ?? n} />
            <BarList title="Operating system" rows={report.os} measure="devices" limit={6} />
            <BarList title="Browser" rows={report.browsers} measure="devices" limit={6} />
          </div>
          <RecentEvents events={report.recent} />
        </>
      )}
    </div>
  );
}

function RecentEvents({ events }: { events: UsageEvent[] }) {
  const when = (t: number) => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const details = (e: UsageEvent) => (e.props ? Object.entries(e.props).map(([k, v]) => `${k}: ${String(v)}`).join(", ") : "");
  return (
    <section className="card p-5 sm:p-6" aria-labelledby="recent-title">
      <h2 id="recent-title" className="text-lg font-bold">Latest events</h2>
      <p className="mb-3 text-sm text-muted">The 50 most recent. Device is a short form of the anonymous id.</p>
      <div className="max-h-[440px] overflow-auto">
        <table className="w-full min-w-[640px] text-left text-[15px]">
          <thead className="sticky top-0 bg-surface text-sm text-muted">
            <tr><th className="py-2 font-semibold">When</th><th className="font-semibold">Event</th><th className="font-semibold">Device</th><th className="font-semibold">Details</th></tr>
          </thead>
          <tbody>
            {events.map((e, i) => (
              <tr key={`${e.t}-${i}`} className="border-t border-line align-top">
                <td className="py-2 pr-3 whitespace-nowrap text-muted tabular-nums">{when(e.t)}</td>
                <td className="py-2 pr-3">{featureLabel(e.type)}{e.role && <span className="ml-1.5 text-sm text-muted">({e.role})</span>}</td>
                <td className="py-2 pr-3 text-sm whitespace-nowrap">
                  <code className="text-muted">{e.v === "team" ? "team" : e.v.slice(0, 8)}</code>
                  {e.device && <span className="block text-muted">{DEVICE_LABELS[e.device.type] ?? e.device.type}, {e.device.os}, {e.device.browser}</span>}
                </td>
                <td className="py-2 text-sm text-muted">{details(e)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
