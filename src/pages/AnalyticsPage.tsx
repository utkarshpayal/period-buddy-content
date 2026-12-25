import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Loader2, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { AnalyticsTrend, getAnalytics, PlatformAnalytics } from "../api/adminApi";
import { NuraLoader } from "../components/NuraLoader";
import { TrendChart } from "../components/TrendChart";

const RANGES = [7, 30, 90] as const;
type Range = (typeof RANGES)[number];

const number = (value: number) => value.toLocaleString("en-IN");
const rupees = (value: number) => `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;
const readable = (key: string) => {
  const words = key.replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** A consultation's `paid` status means booked and paid, but not started. */
const STATUS_LABEL: Record<string, string> = { pending: "Awaiting payment", paid: "Upcoming", active: "In progress" };

const Kpi: React.FC<{ label: string; value: string; note?: string; trend?: AnalyticsTrend; days?: number }> = ({ label, value, note, trend, days }) => {
  const change = trend && trend.previous > 0 ? Math.round(((trend.total - trend.previous) / trend.previous) * 100) : null;
  return (
    <div className="an-kpi">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>
        {change !== null && change !== 0 && (
          <b className={change > 0 ? "is-up" : "is-down"}>
            {change > 0 ? <ArrowUpRight size={14} aria-hidden="true" /> : <ArrowDownRight size={14} aria-hidden="true" />}
            {Math.abs(change)}%
          </b>
        )}
        {trend ? (change === null ? `None in the ${days} days before` : change === 0 ? `Same as the ${days} days before` : `vs the ${days} days before`) : note}
      </small>
    </div>
  );
};

/** Parts of a total, biggest first, each bar against the largest. */
const Breakdown: React.FC<{ title: string; counts: Record<string, number>; labels?: Record<string, string>; empty: string }> = ({ title, counts, labels = {}, empty }) => {
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return (
    <section className="an-card">
      <header>
        <h3>{title}</h3>
      </header>
      {rows.length === 0 ? (
        <p className="an-none">{empty}</p>
      ) : (
        <ul className="an-rows">
          {rows.map(([key, n]) => (
            <li key={key}>
              <span>{labels[key] ?? readable(key)}</span>
              <i aria-hidden="true">
                <b style={{ width: `${(n / max) * 100}%` }} />
              </i>
              <strong>{number(n)}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export const AnalyticsPage: React.FC = () => {
  const [days, setDays] = useState<Range>(30);
  const [data, setData] = useState<PlatformAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    // Only the newest request may fill the page (quick range switches).
    const id = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const next = await getAnalytics(days);
      if (id === latest.current) setData(next);
    } catch (err) {
      if (id === latest.current) setError(err instanceof Error ? err.message : "Failed to load analytics.");
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  const trends = data?.trends;

  return (
    <div className="workspace-page an-page">
      <div className="admin-page-head">
        <div>
          <h2>Analytics</h2>
          <p className="subtitle-text">Totals only. Nothing here identifies a person.</p>
        </div>
        <button type="button" className="gy-btn gy-btn-ghost" onClick={load} disabled={loading}>
          {loading ? <Loader2 className="spin-icon" size={16} /> : <RefreshCw size={16} />} Refresh
        </button>
      </div>

      {error && (
        <div className="gy-alert gy-alert-error">
          <span>{error}</span>
        </div>
      )}

      {!data ? (
        loading && (
          <div className="gy-empty">
            <NuraLoader />
            <p>Loading analytics…</p>
          </div>
        )
      ) : (
        <>
          {trends && (
            <div className="an-range" role="group" aria-label="Time range">
              {RANGES.map((r) => (
                <button key={r} type="button" aria-pressed={days === r} onClick={() => setDays(r)}>
                  {r} days
                </button>
              ))}
            </div>
          )}

          <div className={`an-body${loading ? " is-loading" : ""}`} aria-busy={loading}>
            <div className="an-kpis">
              <Kpi
                label="Accounts"
                value={number(data.users.total)}
                note={`${number(data.users.active)} active, ${number(data.users.suspended)} suspended`}
              />
              {trends ? (
                <>
                  <Kpi label="New sign-ups" value={number(trends.signups.total)} trend={trends.signups} days={trends.days} />
                  <Kpi label="Consultations booked" value={number(trends.bookings.total)} trend={trends.bookings} days={trends.days} />
                  <Kpi label="Consultation revenue" value={rupees(trends.revenue.total)} trend={trends.revenue} days={trends.days} />
                </>
              ) : (
                <>
                  <Kpi label="New sign-ups" value={number(data.users.newLast30Days)} note="Last 30 days" />
                  <Kpi label="Consultation revenue" value={rupees(data.consultations.revenue)} note="All time" />
                </>
              )}
            </div>

            {trends && (
              <>
                <TrendChart title="New sign-ups" trend={trends.signups} empty="No sign-ups in this period." />
                <div className="an-pair">
                  <TrendChart title="Consultations booked" trend={trends.bookings} empty="No bookings in this period." />
                  <TrendChart title="Consultation revenue" trend={trends.revenue} format={rupees} empty="No paid consultations in this period." />
                </div>
              </>
            )}

            <h3 className="an-alltime">All time</h3>
            <div className="an-trio">
              <Breakdown title="Consultations" counts={data.consultations.byStatus} labels={STATUS_LABEL} empty="No consultations yet." />
              <Breakdown title="Accounts by role" counts={data.users.byRole} empty="No accounts yet." />
              <section className="an-card">
                <header>
                  <h3>In the app</h3>
                </header>
                <ul className="an-links">
                  <li>
                    <Link to="/gynecologists">Gynecologists</Link>
                    <small>{number(data.doctors.active)} taking bookings</small>
                    <strong>{number(data.doctors.total)}</strong>
                  </li>
                  <li>
                    <Link to="/schemes">Govt. schemes</Link>
                    <small>{number(data.schemes.active)} active</small>
                    <strong>{number(data.schemes.total)}</strong>
                  </li>
                  <li>
                    <Link to="/blogs">Blogs</Link>
                    <strong>{number(data.content.blogs)}</strong>
                  </li>
                  <li>
                    <Link to="/videos">Video reels</Link>
                    <strong>{number(data.content.reels)}</strong>
                  </li>
                </ul>
              </section>
            </div>
            <p className="an-updated">
              {trends ? "Days are India time. " : ""}Updated {new Date(data.generatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
            </p>
          </div>
        </>
      )}
    </div>
  );
};
