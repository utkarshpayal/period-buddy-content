import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useAppContext } from "../context/AppContext";
import { visibleSections } from "../navigation";
import { PERMISSIONS } from "../auth/access";
import { getAnalytics, isAdminApiConfigured, PlatformAnalytics } from "../api/adminApi";

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

/** Role-aware landing page: what needs attention, key numbers for the
 * areas this person works in, and shortcuts to everything they can open. */
export const WorkspaceHome: React.FC = () => {
  const { authSession, can, items, pendingContent, approvalSummary } = useAppContext();
  const [analytics, setAnalytics] = useState<PlatformAnalytics | null>(null);

  const canAnalytics = can(PERMISSIONS.ANALYTICS_READ);
  const canContent = can(PERMISSIONS.CONTENT_READ);
  const isApprover = can(PERMISSIONS.CONTENT_APPROVE, PERMISSIONS.APP_APPROVE, PERMISSIONS.DOCTORS_MANAGE);

  useEffect(() => {
    if (!canAnalytics || !isAdminApiConfigured) return;
    getAnalytics().then(setAnalytics).catch(() => undefined);
  }, [canAnalytics]);

  const sections = useMemo(
    () =>
      visibleSections(can)
        .map((s) => ({ ...s, items: s.items.filter((i) => i.path !== "/" && i.path !== "/approvals") }))
        .filter((s) => s.items.length),
    [can]
  );

  const content = useMemo(
    () => ({
      published: items.filter((i) => i.status === "published").length,
      drafts: items.filter((i) => i.status === "draft").length
    }),
    [items]
  );

  const firstName = authSession?.user?.firstName || authSession?.user?.name?.split(" ")[0] || "there";

  return (
    <div className="workspace-page ws-home">
      <section className="ws-hero">
        <div className="ws-hero-head">
          <h2>
            {greeting()}, {firstName}
          </h2>
          <Link to="/approvals" className="ws-hero-cta">
            {isApprover ? `${approvalSummary.toReview} to review` : `${approvalSummary.minePending} pending`}
            <ArrowRight size={17} />
          </Link>
        </div>
        <div className="ws-stats" aria-label="Key numbers">
          {isApprover && <Stat label="Your pending requests" value={approvalSummary.minePending} to="/approvals" />}
          {canContent && (
            <>
              <Stat label="Live content" value={content.published} to="/content" />
              <Stat label="Drafts" value={content.drafts} to="/content" hint={pendingContent.size ? `${pendingContent.size} awaiting approval` : undefined} />
            </>
          )}
          {canAnalytics && analytics && (
            <>
              <Stat label="App users" value={analytics.users.total} to="/analytics" hint={`+${analytics.users.newLast7Days} this week`} />
              <Stat label="Active users" value={analytics.users.active} to="/users" />
            </>
          )}
        </div>
      </section>

      {sections.map((section) => (
        <section key={section.id} className="ws-shortcut-section">
          <h3 className="admin-section-title">{section.label}</h3>
          <div className="ws-shortcut-grid">
            {section.items.map((item) => {
              const Icon = item.icon;
              return (
                <Link key={item.path} to={item.path} className="ws-shortcut">
                  <Icon size={20} className="ws-shortcut-icon" />
                  <span className="ws-shortcut-text">
                    <strong>{item.label}</strong>
                    <span>{item.description}</span>
                  </span>
                  <ArrowRight size={16} className="ws-shortcut-arrow" />
                </Link>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};

const Stat: React.FC<{ label: string; value: number; to: string; hint?: string }> = ({ label, value, to, hint }) => (
  <Link to={to} className="ws-stat-link">
    <strong>{value.toLocaleString()}</strong>
    <span>{label}</span>
    {hint && <small>{hint}</small>}
  </Link>
);
