import React, { useState } from "react";
import type { AnalyticsTrend } from "../api/adminApi";

type Bar = { key: string; label: string; value: number };

const day = (key: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString("en-IN", { ...options, timeZone: "UTC" });

/** One bar per day; past a month, one per week, so bars stay readable. */
const toBars = (series: AnalyticsTrend["series"]): Bar[] => {
  if (series.length <= 31) {
    return series.map((d) => ({ key: d.date, label: day(d.date, { weekday: "short", day: "numeric", month: "short" }), value: d.value }));
  }
  const bars: Bar[] = [];
  // Counted back from today, so only the oldest week can be a short one.
  for (let end = series.length; end > 0; end -= 7) {
    const week = series.slice(Math.max(0, end - 7), end);
    bars.unshift({
      key: week[0].date,
      label: `${day(week[0].date)} – ${day(week[week.length - 1].date)}`,
      value: week.reduce((sum, d) => sum + d.value, 0)
    });
  }
  return bars;
};

/** A round top for the axis whose half is a whole number too. */
const niceMax = (max: number) => {
  if (max <= 2) return 2;
  const unit = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 6, 8, 10].map((m) => m * unit).find((n) => n >= max && n % 2 === 0) ?? 10 * unit;
};

/**
 * One measure over time, as columns in the brand colour. Hover, tap or focus a
 * column for its value; "Table" shows every value as text.
 */
export const TrendChart: React.FC<{
  title: string;
  trend: AnalyticsTrend;
  format?: (value: number) => string;
  empty: string;
}> = ({ title, trend, format = (v) => v.toLocaleString("en-IN"), empty }) => {
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const bars = toBars(trend.series);
  const top = niceMax(Math.max(...bars.map((b) => b.value)));
  const weekly = trend.series.length > 31;
  const shown = active === null ? null : bars[active];
  const axis = [bars[0], bars[Math.floor((bars.length - 1) / 2)], bars[bars.length - 1]];

  return (
    <section className="an-card">
      <header>
        <div>
          <h3>{title}</h3>
          <p>{weekly ? "Per week" : "Per day"}</p>
        </div>
        {trend.total > 0 && (
          <button type="button" className="an-toggle" aria-pressed={table} onClick={() => setTable((v) => !v)}>
            {table ? "Chart" : "Table"}
          </button>
        )}
      </header>

      {trend.total === 0 ? (
        <p className="an-none">{empty}</p>
      ) : table ? (
        <div className="an-table">
          <table>
            <thead>
              <tr>
                <th>{weekly ? "Week" : "Day"}</th>
                <th>{title}</th>
              </tr>
            </thead>
            <tbody>
              {[...bars].reverse().map((b) => (
                <tr key={b.key}>
                  <td>{b.label}</td>
                  <td>{format(b.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="an-plot" onMouseLeave={() => setActive(null)}>
          <div className="an-grid" aria-hidden="true">
            {[top, top / 2, 0].map((v) => (
              <span key={v}>
                <i>{format(v)}</i>
              </span>
            ))}
          </div>
          <div className="an-bars">
            {bars.map((b, i) => (
              <button
                key={b.key}
                type="button"
                aria-label={`${b.label}: ${format(b.value)}`}
                className={active === i ? "is-active" : undefined}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => setActive(i)}
              >
                <span style={{ height: `${(b.value / top) * 100}%` }} />
              </button>
            ))}
            {shown && active !== null && (
              <div className="an-tip" style={{ left: `${Math.min(88, Math.max(12, ((active + 0.5) / bars.length) * 100))}%` }}>
                <strong>{format(shown.value)}</strong>
                <span>{shown.label}</span>
              </div>
            )}
          </div>
          <div className="an-axis" aria-hidden="true">
            {axis.map((b, i) => (
              <span key={i}>{day(b.key)}</span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
