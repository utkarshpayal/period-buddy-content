import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Crown,
  Globe,
  History,
  Loader2,
  LogOut,
  Monitor,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  X
} from "lucide-react";
import {
  AdminUser,
  UserActivity,
  UserControls,
  UserEntitlement,
  UserSessionInfo,
  getUserControls,
  grantPremium,
  revokePremiumGrant,
  signOutUser
} from "../../api/adminApi";
import { isPendingApprovalError } from "../../api/approval";
import { Tabs, formatDate, timeAgo } from "../ui";
import { useToast } from "../Toast";
import { ReasonDialog } from "./ReasonDialog";

type Tab = "overview" | "devices" | "plan" | "history";

const GRANT_PRESETS = [7, 30, 90, 365];

/** Human words for the audit actions the History tab shows. */
export const USER_ACTION_LABEL: Record<string, string> = {
  "user.status_changed": "Account status changed",
  "user.signed_out_everywhere": "Signed out on every device",
  "user.premium_granted": "Premium given",
  "user.premium_revoked": "Premium grant taken back",
  "account.deleted": "Account deleted"
};

export const fullName = (u: AdminUser) => [u.firstName, u.lastName].filter(Boolean).join(" ") || "(no name)";

export const initials = (u: AdminUser) =>
  ([u.firstName?.[0], u.lastName?.[0]].filter(Boolean).join("") || u.email?.[0] || "?").toUpperCase();

const historyLabel = (h: UserControls["history"][number]) => {
  if (h.action === "user.status_changed") {
    return h.metadata?.isActive === false ? "Suspended" : "Reactivated";
  }
  if (h.action === "user.premium_granted" && typeof h.metadata?.days === "number") {
    return `Premium given for ${h.metadata.days} days`;
  }
  return USER_ACTION_LABEL[h.action] ?? h.action;
};

/** "Chrome on macOS" from a user agent; good enough to tell devices apart. */
const browserOf = (ua: string | null) => {
  if (!ua) return null;
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : null;
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : null;
  return [browser, os].filter(Boolean).join(" on ") || null;
};

const deviceTitle = (s: UserSessionInfo) => {
  if (s.platform === "ios") return "iPhone app";
  if (s.platform === "android") return "Android app";
  if (s.platform === "web") return browserOf(s.userAgent) ?? "Web app";
  return browserOf(s.userAgent) ?? "Unknown device";
};

const DeviceIcon: React.FC<{ platform: string | null }> = ({ platform }) =>
  platform === "ios" || platform === "android" ? <Smartphone size={16} /> : platform === "web" ? <Globe size={16} /> : <Monitor size={16} />;

const STATE_PILL: Record<UserEntitlement["state"], { cls: string; label: string }> = {
  active: { cls: "gy-pill-ok", label: "Active" },
  scheduled: { cls: "gy-pill-info", label: "Starts later" },
  ended: { cls: "gy-pill-muted", label: "Ended" }
};

const entitlementTitle = (e: UserEntitlement) =>
  e.grantedByAdmin ? `${e.plan?.name ?? "Premium"} · given by the team` : e.plan?.name ?? (e.featureKey ? `Feature: ${e.featureKey}` : "Plan");

const money = (amount: number, currency: string) =>
  amount === 0 ? "Free" : new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: 0 }).format(amount);

type Dialog =
  | { kind: "status" }
  | { kind: "signOut" }
  | { kind: "grant" }
  | { kind: "revoke"; entitlement: UserEntitlement }
  | null;

/**
 * One account, side drawer: details, devices signed in, plan history and the
 * team's actions, plus every control the signed-in staff member is allowed
 * (suspend/reactivate, sign out everywhere, give or take back Premium).
 */
export const UserDrawer: React.FC<{
  user: AdminUser;
  activity: UserActivity | null;
  canManage: boolean;
  canGrant: boolean;
  canRevoke: boolean;
  onClose: () => void;
  onSendPush: (u: AdminUser) => void;
  /** Suspend or reactivate with a reason; resolves once saved (or sent for approval). */
  onSetStatus: (u: AdminUser, isActive: boolean, reason: string) => Promise<void>;
}> = ({ user, activity, canManage, canGrant, canRevoke, onClose, onSendPush, onSetStatus }) => {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("overview");
  const [controls, setControls] = useState<UserControls | null>(null);
  const [controlsError, setControlsError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [days, setDays] = useState(30);

  const deleted = Boolean(user.deletedAt);

  const loadControls = useCallback(async () => {
    setControlsError(null);
    try {
      setControls(await getUserControls(user._id));
    } catch (err) {
      setControlsError(err instanceof Error ? err.message : "Could not load this account's devices and history.");
    }
  }, [user._id]);

  useEffect(() => {
    setControls(null);
    void loadControls();
  }, [loadControls]);

  /** Runs an action, toasts the result, refreshes; rethrows so the dialog stays open on failure. */
  const run = async (action: () => Promise<string>) => {
    try {
      toast.success(await action());
      void loadControls();
    } catch (err) {
      if (isPendingApprovalError(err)) {
        toast.show(err.message, "info");
        return;
      }
      toast.error(err instanceof Error ? err.message : "That didn't work. Try again.");
      throw err;
    }
  };

  const activePremium = controls?.entitlements.find((e) => e.state === "active" && e.source === "plan");
  const premiumUntil = controls?.entitlements
    .filter((e) => e.state !== "ended" && e.source === "plan" && e.expiresAt)
    .map((e) => e.expiresAt as string)
    .sort()
    .pop();

  // The dialogs are siblings after the drawer, not inside it: a click on a
  // dialog's backdrop must not bubble to the drawer's, and Escape closes the
  // last overlay in the page (lib/modalBehaviour.ts).
  return (
    <>
    <div className="modal-overlay uc-drawer-overlay" data-esc-close onClick={onClose}>
      <aside className="uc-drawer" role="dialog" aria-modal="true" aria-label={`Account: ${fullName(user)}`} onClick={(e) => e.stopPropagation()}>
        <header className="uc-drawer-head">
          <div className="admin-user-cell">
            <div className="admin-avatar uc-avatar">
              {user.profilePicture ? <img loading="lazy" decoding="async" src={user.profilePicture} alt="" /> : initials(user)}
            </div>
            <div>
              <div className="admin-user-name">{fullName(user)}</div>
              <div className="admin-user-sub">{user.email}</div>
              <div className="uc-tags">
                <span className={`gy-pill ${deleted ? "gy-pill-muted" : user.isActive ? "gy-pill-ok" : "gy-pill-danger"}`}>
                  {deleted ? "Deleted" : user.isActive ? "Active" : "Suspended"}
                </span>
                <span className="gy-pill gy-pill-muted uc-role">{user.role}</span>
                {activePremium && (
                  <span className="gy-pill gy-pill-plum">
                    <Crown size={12} /> Premium{premiumUntil ? ` to ${formatDate(premiumUntil)}` : ""}
                  </span>
                )}
              </div>
            </div>
          </div>
          <button aria-label="Close" type="button" className="gy-icon-btn" onClick={onClose}>
            <X size={18} />
          </button>
        </header>

        {!deleted && (
          <div className="uc-quick">
            {user.isActive && (
              <button type="button" className="gy-btn gy-btn-ghost" onClick={() => onSendPush(user)}>
                <Bell size={14} /> Send push
              </button>
            )}
            {canManage && user.isActive && (
              <button type="button" className="gy-btn gy-btn-ghost" onClick={() => setDialog({ kind: "signOut" })}>
                <LogOut size={14} /> Sign out everywhere
              </button>
            )}
            {canGrant && (
              <button type="button" className="gy-btn gy-btn-ghost" onClick={() => setDialog({ kind: "grant" })}>
                <Crown size={14} /> Give Premium
              </button>
            )}
            {canManage && (
              <button
                type="button"
                className={`gy-btn ${user.isActive ? "gy-btn-danger" : "gy-btn-ok"}`}
                onClick={() => setDialog({ kind: "status" })}
              >
                {user.isActive ? <ShieldOff size={14} /> : <ShieldCheck size={14} />}
                {user.isActive ? "Suspend" : "Reactivate"}
              </button>
            )}
          </div>
        )}

        <div className="uc-tabs">
        <Tabs<Tab>
          label="Account sections"
          value={tab}
          onChange={setTab}
          items={[
            { value: "overview", label: "Overview" },
            { value: "devices", label: "Devices", count: controls?.sessions.length },
            { value: "plan", label: "Plan", count: controls?.entitlements.length },
            { value: "history", label: "History", count: controls?.history.length }
          ]}
        />
        </div>

        <div className="uc-drawer-body">
          {tab === "overview" && (
            <>
              <div className="admin-detail-grid">
                <DetailRow label="Phone" value={user.phone} />
                <DetailRow label="Email verified" value={user.isEmailVerified ? "Yes" : "No"} />
                <DetailRow label="Signs in with" value={user.authProvider} />
                <DetailRow label="Location" value={[user.state, user.country].filter(Boolean).join(", ")} />
                <DetailRow label="Language" value={user.language} />
                <DetailRow label="Last login" value={user.lastLogin ? `${formatDate(user.lastLogin)} (${timeAgo(user.lastLogin)})` : undefined} />
                <DetailRow label="Joined" value={formatDate(user.createdAt)} />
              </div>
              <p className="admin-section-title">Activity · counts only, no health data</p>
              {!activity ? (
                <div className="gy-center"><Loader2 className="spin-icon" size={18} /></div>
              ) : (
                <div className="admin-activity-grid">
                  <ActivityTile n={activity.cycleLogs} label="Cycle logs" />
                  <ActivityTile n={activity.documents} label="Documents" />
                  <ActivityTile n={activity.consultations} label="Consults" />
                </div>
              )}
            </>
          )}

          {tab !== "overview" && !controls && !controlsError && (
            <div className="gy-center"><Loader2 className="spin-icon" size={18} /></div>
          )}
          {tab !== "overview" && controlsError && (
            <div className="gy-alert gy-alert-error">
              <span>{controlsError}</span>
              <button type="button" className="gy-btn gy-btn-ghost" onClick={() => void loadControls()}>Retry</button>
            </div>
          )}

          {tab === "devices" && controls && (
            controls.sessions.length === 0 ? (
              <p className="uc-empty">Not signed in on any device.</p>
            ) : (
              <ul className="uc-list">
                {controls.sessions.map((s) => (
                  <li key={s.id} className="uc-row">
                    <span className="uc-row-icon"><DeviceIcon platform={s.platform} /></span>
                    <span className="uc-row-main">
                      <strong>{deviceTitle(s)}{s.appVersion ? ` · v${s.appVersion}` : ""}</strong>
                      <small>Signed in {formatDate(s.signedInAt)} · active {timeAgo(s.lastActiveAt)}</small>
                    </span>
                  </li>
                ))}
              </ul>
            )
          )}

          {tab === "plan" && controls && (
            controls.entitlements.length === 0 ? (
              <p className="uc-empty">Free plan. Nothing bought or given yet.</p>
            ) : (
              <ul className="uc-list">
                {controls.entitlements.map((e) => (
                  <li key={e.id} className="uc-row">
                    <span className="uc-row-icon"><Crown size={16} /></span>
                    <span className="uc-row-main">
                      <strong>{entitlementTitle(e)}</strong>
                      <small>
                        {money(e.amount, e.currency)}
                        {e.couponCode ? ` · ${e.couponCode}` : ""}
                        {e.startedAt ? ` · ${formatDate(e.startedAt)}` : ""}
                        {e.expiresAt ? ` → ${formatDate(e.expiresAt)}` : e.startedAt ? " · no end date" : ""}
                        {e.status !== "active" ? ` · ${e.status}` : ""}
                      </small>
                    </span>
                    <span className={`gy-pill ${STATE_PILL[e.state].cls}`}>{STATE_PILL[e.state].label}</span>
                    {canRevoke && e.grantedByAdmin && e.status === "active" && e.state !== "ended" && (
                      <button type="button" className="gy-btn gy-btn-ghost uc-row-action" onClick={() => setDialog({ kind: "revoke", entitlement: e })}>
                        Take back
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )
          )}

          {tab === "history" && controls && (
            controls.history.length === 0 ? (
              <p className="uc-empty">The team hasn't changed this account yet. Views are in the Audit log.</p>
            ) : (
              <ol className="uc-timeline">
                {controls.history.map((h) => (
                  <li key={h.id}>
                    <span className="uc-dot"><History size={12} /></span>
                    <div>
                      <strong>{historyLabel(h)}</strong>
                      <small>{h.actor} · {formatDate(h.createdAt)} ({timeAgo(h.createdAt)})</small>
                      {h.reason && <p>“{h.reason}”</p>}
                    </div>
                  </li>
                ))}
              </ol>
            )
          )}
        </div>
      </aside>
    </div>

      {dialog?.kind === "status" && (
        <ReasonDialog
          title={user.isActive ? `Suspend ${fullName(user)}?` : `Reactivate ${fullName(user)}?`}
          description={
            user.isActive
              ? "They're signed out everywhere and can't sign in until reactivated. They get an email saying the account is suspended."
              : "They can sign in again straight away."
          }
          confirmLabel={user.isActive ? "Suspend" : "Reactivate"}
          danger={user.isActive}
          onConfirm={(reason) => onSetStatus(user, !user.isActive, reason).then(() => void loadControls())}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.kind === "signOut" && (
        <ReasonDialog
          title="Sign out on every device?"
          description={`Ends ${controls ? `all ${controls.sessions.length}` : "every"} session. ${fullName(user)} can sign straight back in; use Suspend to keep them out.`}
          confirmLabel="Sign out everywhere"
          danger
          placeholder="e.g. Lost phone, asked by the user"
          onConfirm={(reason) =>
            run(async () => {
              const res = await signOutUser(user._id, reason);
              return `Signed out of ${res.sessions} ${res.sessions === 1 ? "device" : "devices"}.`;
            })
          }
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.kind === "grant" && (
        <ReasonDialog
          title={`Give ${fullName(user)} Premium`}
          description={
            premiumUntil
              ? `Free. They already have Premium to ${formatDate(premiumUntil)}, so this starts after that.`
              : "Free, starting now. Shows in their Plan history as given by the team."
          }
          confirmLabel={`Give ${days} days`}
          placeholder="e.g. Apology for the billing issue in ticket NC-1042"
          onConfirm={(reason) =>
            run(async () => {
              await grantPremium(user._id, days, reason);
              return `Premium given for ${days} days.`;
            })
          }
          onClose={() => setDialog(null)}
        >
          <div className="gy-field">
            <span>How long</span>
            <div className="uc-presets" role="group" aria-label="Premium length">
              {GRANT_PRESETS.map((d) => (
                <button key={d} type="button" className={`uc-preset ${days === d ? "is-on" : ""}`} aria-pressed={days === d} onClick={() => setDays(d)}>
                  {d === 365 ? "1 year" : `${d} days`}
                </button>
              ))}
              <label className="uc-days">
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={days}
                  aria-label="Days"
                  onChange={(e) => setDays(Math.min(365, Math.max(1, Math.round(Number(e.target.value) || 1))))}
                />
                days
              </label>
            </div>
          </div>
        </ReasonDialog>
      )}

      {dialog?.kind === "revoke" && (
        <ReasonDialog
          title="Take back this Premium?"
          description={`Ends the grant${dialog.entitlement.expiresAt ? ` running to ${formatDate(dialog.entitlement.expiresAt)}` : ""} now. Anything they paid for is not affected.`}
          confirmLabel="Take back"
          danger
          onConfirm={(reason) =>
            run(async () => {
              await revokePremiumGrant(user._id, dialog.entitlement.id, reason);
              return "Premium grant taken back.";
            })
          }
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
};

const DetailRow: React.FC<{ label: string; value?: string }> = ({ label, value }) => (
  <div className="admin-detail-row">
    <span className="k">{label}</span>
    <span className="v">{value || "—"}</span>
  </div>
);

const ActivityTile: React.FC<{ n: number; label: string }> = ({ n, label }) => (
  <div className="admin-activity-tile">
    <div className="n">{n}</div>
    <div className="l">{label}</div>
  </div>
);
