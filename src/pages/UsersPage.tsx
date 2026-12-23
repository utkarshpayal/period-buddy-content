import { isPendingApprovalError } from "../api/approval";
import React, { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Bell,
  Loader2,
  Search,
  ShieldOff,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Eye
} from "lucide-react";
import {
  listUsers,
  getUser,
  setUserStatus,
  AdminUser,
  Pagination,
  UserActivity
} from "../api/adminApi";
import { useNoticeToast } from "../components/Toast";
import { useAppContext } from "../context/AppContext";
import { PERMISSIONS } from "../auth/access";
import { UserDrawer, fullName, initials } from "../components/users/UserDrawer";
import { ReasonDialog } from "../components/users/ReasonDialog";

const ROLE_FILTERS = [
  { value: "", label: "All roles" },
  { value: "user", label: "Users" },
  { value: "partner", label: "Partners" },
  { value: "doctor", label: "Gynacs" },
  { value: "admin", label: "Admins" }
];

const STATUS_FILTERS: { value: "" | "active" | "suspended"; label: string }[] = [
  { value: "", label: "All" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" }
];

const SORTS = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "last_login", label: "Recently signed in" },
  { value: "name", label: "Name A–Z" }
] as const;
type Sort = (typeof SORTS)[number]["value"];
const isSort = (v: string | null): v is Sort => SORTS.some((s) => s.value === v);

const ROLE_PILL: Record<string, string> = {
  user: "gy-pill-muted",
  partner: "gy-pill-plum",
  doctor: "gy-pill-teal",
  admin: "gy-pill-info"
};

const formatDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : "—";

export const UsersPage: React.FC = () => {
  const navigate = useNavigate();
  const { can } = useAppContext();
  const canManage = can(PERMISSIONS.USERS_MANAGE);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useNoticeToast(notice, () => setNotice(null));

  // Filters, sort, page and the open account live in the URL, so a link
  // (or the ⌘K palette, which opens ?user=<id>) brings back the same view.
  const [params, setParams] = useSearchParams();
  const role = params.get("role") ?? "";
  const statusParam = params.get("status");
  const status: "" | "active" | "suspended" = statusParam === "active" || statusParam === "suspended" ? statusParam : "";
  const sort: Sort = isSort(params.get("sort")) ? (params.get("sort") as Sort) : "newest";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const debouncedSearch = params.get("q") ?? "";
  const openUserId = params.get("user");
  const [search, setSearch] = useState(debouncedSearch);

  /** Set some params; anything that changes the result set goes back to page 1. */
  const update = React.useCallback(
    (next: Record<string, string | null>, keepPage = false) =>
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(next)) {
            if (v) p.set(k, v);
            else p.delete(k);
          }
          if (!keepPage) p.delete("page");
          return p;
        },
        { replace: true }
      ),
    [setParams]
  );
  const setPage = (fn: (p: number) => number) => update({ page: String(fn(page)) === "1" ? null : String(fn(page)) }, true);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ user: AdminUser; activity: UserActivity | null } | null>(null);
  const [statusTarget, setStatusTarget] = useState<AdminUser | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      if (search.trim() !== debouncedSearch) update({ q: search.trim() || null });
    }, 350);
    return () => clearTimeout(t);
  }, [search, debouncedSearch, update]);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listUsers({ search: debouncedSearch, role, status: status || undefined, sort, page });
      setUsers(res.users);
      setPagination(res.pagination);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, role, status, sort, page]);

  useEffect(() => {
    load();
  }, [load]);

  /** Suspend or reactivate with a reason; throws so the dialog can stay open. */
  const changeStatus = async (u: AdminUser, isActive: boolean, reason: string) => {
    setBusyId(u._id);
    setError(null);
    try {
      const res = await setUserStatus(u._id, isActive, reason);
      const apply = (x: AdminUser) => (x._id === u._id ? { ...x, isActive: res.user.isActive } : x);
      setUsers((prev) => prev.map(apply));
      setDetail((d) => (d ? { ...d, user: apply(d.user) } : d));
      setNotice(`${fullName(u)} ${isActive ? "reactivated" : "suspended"}.`);
    } catch (err) {
      if (isPendingApprovalError(err)) {
        setNotice(err.message);
        return;
      }
      setError(err instanceof Error ? err.message : `Couldn't ${isActive ? "reactivate" : "suspend"} this account.`);
      throw err;
    } finally {
      setBusyId(null);
    }
  };

  const openDetail = (u: AdminUser) => {
    setDetail({ user: u, activity: null });
    update({ user: u._id }, true);
  };
  const closeDetail = () => {
    setDetail(null);
    update({ user: null }, true);
  };

  // Load whichever account the URL names (a row click, a shared link, ⌘K).
  useEffect(() => {
    if (!openUserId) {
      setDetail(null);
      return;
    }
    let live = true;
    getUser(openUserId)
      .then((res) => live && setDetail(res))
      .catch((err) => {
        if (!live) return;
        setError(err instanceof Error ? err.message : "Couldn't open that account.");
        setDetail(null);
      });
    return () => {
      live = false;
    };
  }, [openUserId]);

  return (
    <div className="workspace-page">
      <div className="admin-page-head">
        <div>
          <p className="eyebrow">Operations</p>
          <h2>User Management</h2>
          <p className="subtitle-text">
            Open an account to see its devices, plan and history, and to suspend, sign out,
            or give Premium. Every change asks for a reason and lands in the Audit log.
          </p>
        </div>
        {pagination && (
          <span className="gy-pill gy-pill-muted" style={{ fontSize: "0.78rem" }}>
            {pagination.total} total
          </span>
        )}
      </div>

      {error && (
        <div className="gy-alert gy-alert-error">
          <span>{error}</span>
        </div>
      )}

      <div className="app-filter-bar">
        <select aria-label="Filter by role" className="app-filter-select" value={role} onChange={(e) => update({ role: e.target.value || null })}>
          {ROLE_FILTERS.map((r) => (
            <option key={r.value || "all"} value={r.value}>
              {r.label}
            </option>
          ))}
        </select>

        <select aria-label="Filter by status"
          className="app-filter-select"
          value={status}
          onChange={(e) => update({ status: e.target.value || null })}
        >
          {STATUS_FILTERS.map((s) => (
            <option key={s.value || "all"} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        <select aria-label="Sort users"
          className="app-filter-select"
          value={sort}
          onChange={(e) => update({ sort: e.target.value === "newest" ? null : e.target.value })}
        >
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        <label className="scheme-search app-filter-search">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search name, email, or phone…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      </div>

      {loading ? (
        <div className="gy-empty">
          <Loader2 className="spin-icon" size={22} />
          <p>Loading users…</p>
        </div>
      ) : users.length === 0 ? (
        <div className="gy-empty">
          <p>No users match your filters.</p>
        </div>
      ) : (
        <div className="admin-table-card">
          <table className="admin-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Status</th>
                <th>Joined</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id}>
                  <td>
                    <div className="admin-user-cell uc-open" role="button" tabIndex={0}
                      onClick={() => openDetail(u)}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); void openDetail(u); } }}
                    >
                      <div className="admin-avatar">
                        {u.profilePicture ? <img loading="lazy" decoding="async" src={u.profilePicture} alt="" /> : initials(u)}
                      </div>
                      <div>
                        <div className="admin-user-name">{fullName(u)}</div>
                        <div className="admin-user-sub">{u.email}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`gy-pill ${ROLE_PILL[u.role || ""] || "gy-pill-muted"}`}>
                      {u.role}
                    </span>
                  </td>
                  <td>
                    <span className={`gy-pill ${u.isActive ? "gy-pill-ok" : "gy-pill-danger"}`}>
                      <span className={`admin-dot ${u.isActive ? "admin-dot-on" : "admin-dot-off"}`} />
                      {u.isActive ? "Active" : "Suspended"}
                    </span>
                  </td>
                  <td data-label="Joined">{formatDate(u.createdAt)}</td>
                  <td>
                    <div className="admin-cell-actions">
                      {u.isActive && !u.deletedAt && (
                        <button
                          type="button"
                          className="gy-icon-btn"
                          title="Send push notification"
                          onClick={() => navigate("/notifications", { state: { recipient: u } })}
                        >
                          <Bell size={16} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="gy-icon-btn"
                        title="View details"
                        onClick={() => openDetail(u)}
                      >
                        <Eye size={16} />
                      </button>
                      {canManage && !u.deletedAt && (
                      <button
                        type="button"
                        className={`gy-btn ${u.isActive ? "gy-btn-danger" : "gy-btn-ok"}`}
                        disabled={busyId === u._id}
                        onClick={() => setStatusTarget(u)}
                      >
                        {busyId === u._id ? (
                          <Loader2 className="spin-icon" size={14} />
                        ) : u.isActive ? (
                          <ShieldOff size={14} />
                        ) : (
                          <ShieldCheck size={14} />
                        )}
                        {u.isActive ? "Suspend" : "Reactivate"}
                      </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagination && pagination.pages > 1 && (
        <div className="admin-pagination">
          <button
            type="button"
            className="gy-btn gy-btn-ghost"
            disabled={!pagination.hasPrevPage}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <ChevronLeft size={16} /> Prev
          </button>
          <span className="admin-page-indicator">
            Page {pagination.page} of {pagination.pages}
          </span>
          <button
            type="button"
            className="gy-btn gy-btn-ghost"
            disabled={!pagination.hasNextPage}
            onClick={() => setPage((p) => p + 1)}
          >
            Next <ChevronRight size={16} />
          </button>
        </div>
      )}

      {detail && (
        <UserDrawer
          user={detail.user}
          activity={detail.activity}
          canManage={canManage}
          canGrant={can(PERMISSIONS.SUBSCRIPTIONS_READ)}
          canRevoke={can(PERMISSIONS.SUBSCRIPTIONS_MANAGE)}
          onClose={closeDetail}
          onSendPush={(u) => navigate("/notifications", { state: { recipient: u } })}
          onSetStatus={changeStatus}
        />
      )}

      {statusTarget && (
        <ReasonDialog
          title={statusTarget.isActive ? `Suspend ${fullName(statusTarget)}?` : `Reactivate ${fullName(statusTarget)}?`}
          description={
            statusTarget.isActive
              ? "They're signed out everywhere and can't sign in until reactivated. They get an email saying the account is suspended."
              : "They can sign in again straight away."
          }
          confirmLabel={statusTarget.isActive ? "Suspend" : "Reactivate"}
          danger={statusTarget.isActive}
          onConfirm={(reason) => changeStatus(statusTarget, !statusTarget.isActive, reason)}
          onClose={() => setStatusTarget(null)}
        />
      )}
    </div>
  );
};

