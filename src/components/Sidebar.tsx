import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { LogOut, Menu, Search, X } from "lucide-react";
import { useAppContext } from "../context/AppContext";
import { openCommandPalette, PALETTE_SHORTCUT } from "./CommandPalette";
import { visibleSections } from "../navigation";
import { WORKSPACE_TITLE, roleLabel } from "../auth/access";

const initialsOf = (label: string) =>
  label
    .split(/\s+/)
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase() || "NA";

export const Sidebar: React.FC = () => {
  const { authSession, access, can, logout, approvalSummary, supportAwaiting } = useAppContext();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { pathname } = useLocation();
  const nav = useRef<HTMLElement>(null);

  // A long menu opens at the current page, not at the top.
  useEffect(() => {
    nav.current?.querySelector(".active")?.scrollIntoView({ block: "nearest" });
  }, [pathname, open]);

  const sections = useMemo(() => visibleSections(can), [can]);
  const title = WORKSPACE_TITLE[access?.department ?? "organisation"];

  const user = authSession?.user;
  const signedInLabel =
    [user?.firstName, user?.lastName].filter(Boolean).join(" ") || user?.name || user?.email || "Signed in";
  const badgeCount = approvalSummary.toReview || approvalSummary.minePending;

  const link = ({ isActive }: { isActive: boolean }) => (isActive ? "type-button active" : "type-button");

  // The logo goes to Home, like on the marketing site.
  const brand = (
    <Link to="/" className="brand-lockup" aria-label={`${title} home`} onClick={close}>
      <img className="sidebar-logo" src="/images/logo.png" alt="" />
      <div>
        <h1>{title}</h1>
      </div>
    </Link>
  );

  return (
    <>
      <div className="mobile-navbar">
        {brand}
        <button
          className="mobile-menu-btn"
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {open && <div className="nav-backdrop" onClick={close} />}

      <aside className={`sidebar workspace-sidebar ${open ? "open" : ""}`}>
        {brand}

        <button
          type="button"
          className="cp-trigger"
          onClick={() => {
            close();
            openCommandPalette();
          }}
        >
          <Search size={16} />
          <span>Search</span>
          <kbd>{PALETTE_SHORTCUT}</kbd>
        </button>

        <nav ref={nav} className="type-nav" aria-label="Workspace navigation">
          {sections.map((section) => (
            <div className="nav-group" key={section.id}>
              <p className="nav-section-label">{section.label}</p>
              {section.items.map((item) => {
                const Icon = item.icon;
                const count =
                  item.badge === "approvals" ? badgeCount : item.badge === "support" ? supportAwaiting : 0;
                const alert = item.badge === "support" || approvalSummary.toReview > 0;
                const badgeTitle =
                  item.badge === "support"
                    ? `${count} ticket${count === 1 ? "" : "s"} awaiting a reply`
                    : approvalSummary.toReview
                      ? `${count} waiting for your review`
                      : `${count} of your requests pending`;
                return (
                  <NavLink key={item.path} to={item.path} end={item.path === "/"} className={link} onClick={close}>
                    <Icon size={18} />
                    <span className="nav-label">{item.label}</span>
                    {count > 0 && (
                      <span
                        className={`nav-badge ${alert ? "is-alert" : ""}`}
                        title={badgeTitle}
                      >
                        {count > 99 ? "99+" : count}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>

        {authSession && (
          <div className="sidebar-user-card">
            <div className="user-info">
              <span className="user-avatar" aria-hidden>
                {initialsOf(signedInLabel)}
              </span>
              <div className="user-meta">
                <span className="user-name" title={signedInLabel}>
                  {signedInLabel}
                </span>
                <span className={`user-role-badge dept-${access?.department ?? "organisation"}`}>
                  {access?.roleLabel ?? roleLabel(user?.role)}
                </span>
              </div>
            </div>
            <button onClick={() => { close(); logout(); }} className="logout-btn" type="button" aria-label="Log out" title="Log out">
              <LogOut size={17} />
            </button>
          </div>
        )}
      </aside>
    </>
  );
};
