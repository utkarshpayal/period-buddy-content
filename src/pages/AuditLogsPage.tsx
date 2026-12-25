import React, { useCallback, useEffect, useState } from "react";
import { Loader2, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { listAuditLogs, AuditLogEntry, Pagination } from "../api/adminApi";
import { NuraLoader } from "../components/NuraLoader";
import { Pagination as Pager } from "../components/Pagination";

const ACTION_FILTERS = [
  { value: "", label: "All" },
  { value: "user.status_changed", label: "User status" },
  { value: "user.viewed", label: "User viewed" },
  { value: "user.signed_out_everywhere", label: "User signed out" },
  { value: "user.premium_granted", label: "Premium given" },
  { value: "user.premium_revoked", label: "Premium taken back" },
  { value: "doctor.invited", label: "Gynac invited" },
  { value: "doctor.updated", label: "Gynac updated" },
  { value: "doctor.deactivated", label: "Gynac deactivated" },
  { value: "scheme.created", label: "Scheme created" },
  { value: "scheme.updated", label: "Scheme updated" },
  { value: "scheme.deleted", label: "Scheme deleted" },
  { value: "content.created", label: "Content created" },
  { value: "content.updated", label: "Content updated" },
  { value: "content.deleted", label: "Content deleted" },
  { value: "reel_comment.deleted", label: "Reel comment removed" },
  { value: "account.deleted", label: "Account deleted" },
  { value: "push_broadcast.created", label: "Push broadcast" }
];

// Colour the action pill by its domain prefix.
const actionPill = (action: string): string => {
  if (action.startsWith("account.") || action.endsWith(".deleted") || action.endsWith(".deactivated"))
    return "gy-pill-danger";
  if (action.startsWith("user.")) return "gy-pill-info";
  if (action.startsWith("doctor.")) return "gy-pill-teal";
  if (action.startsWith("scheme.")) return "gy-pill-plum";
  return "gy-pill-muted";
};

const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => setPage(1), [action]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listAuditLogs({ action: action || undefined, page });
      setLogs(res.logs);
      setPagination(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load audit logs.");
    } finally {
      setLoading(false);
    }
  }, [action, page]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="workspace-page">
      <div className="admin-page-head">
        <div>
          <h2>Audit Logs</h2>
          <p className="subtitle-text">
            Privileged and security-sensitive actions. Entries reference IDs only — never medical
            content.
          </p>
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

      <div className="app-filter-bar">
        <select aria-label="Filter by action" className="app-filter-select" value={action} onChange={(e) => setAction(e.target.value)}>
          {ACTION_FILTERS.map((a) => (
            <option key={a.value || "all"} value={a.value}>
              {a.value ? a.label : "All actions"}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="gy-empty">
          <NuraLoader />
          <p>Loading audit logs…</p>
        </div>
      ) : logs.length === 0 ? (
        <div className="gy-empty">
          <p>No audit activity for this filter.</p>
        </div>
      ) : (
        <div className="admin-table-card">
          <table className="admin-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Action</th>
                <th>Actor</th>
                <th>Resource</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l._id}>
                  <td style={{ whiteSpace: "nowrap" }}>{formatWhen(l.createdAt)}</td>
                  <td>
                    <span className={`gy-pill ${actionPill(l.action)}`}>{l.action}</span>
                  </td>
                  <td data-label="Actor">
                    <div className="admin-user-name" style={{ textTransform: "capitalize" }}>
                      {l.actorRole || "—"}
                    </div>
                    {l.actorId && <div className="admin-user-sub">…{l.actorId.slice(-6)}</div>}
                  </td>
                  <td data-label="Resource">
                    <div className="admin-user-name" style={{ textTransform: "capitalize" }}>
                      {l.resourceType || "—"}
                    </div>
                    {l.resourceId && (
                      <div className="admin-user-sub">…{String(l.resourceId).slice(-6)}</div>
                    )}
                  </td>
                  <td>
                    {l.metadata ? (
                      <code className="admin-meta-code" title={JSON.stringify(l.metadata)}>
                        {JSON.stringify(l.metadata)}
                      </code>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Pager pagination={pagination} onPageChange={setPage} disabled={loading} itemLabel="entries" />
    </div>
  );
};
