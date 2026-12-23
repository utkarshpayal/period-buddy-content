import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CornerDownLeft, Loader2, Search, User as UserIcon } from "lucide-react";
import { useAppContext } from "../context/AppContext";
import { visibleSections } from "../navigation";
import { PERMISSIONS } from "../auth/access";
import { AdminUser, listUsers } from "../api/adminApi";

/** Fired by the sidebar's Search button; ⌘K / Ctrl+K opens it too. */
export const OPEN_PALETTE_EVENT = "nura:open-palette";
export const openCommandPalette = () => window.dispatchEvent(new Event(OPEN_PALETTE_EVENT));

type Result =
  | { kind: "page"; key: string; label: string; hint: string; section: string; icon: React.ElementType; path: string }
  | { kind: "user"; key: string; label: string; hint: string; user: AdminUser };

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
export const PALETTE_SHORTCUT = isMac ? "⌘K" : "Ctrl K";

/** Every word of the query appears somewhere in the text. */
const matches = (text: string, query: string) => {
  const hay = text.toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
};

/**
 * Jump anywhere: every page the signed-in staff member can open, plus app
 * accounts by name, email or phone (with users.read), which open in the
 * Users drawer. Keyboard first: arrows, Enter, Escape.
 */
export const CommandPalette: React.FC = () => {
  const navigate = useNavigate();
  const { can } = useAppContext();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const canUsers = can(PERMISSIONS.USERS_READ);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener(OPEN_PALETTE_EVENT, onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener(OPEN_PALETTE_EVENT, onOpen);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setUsers([]);
    setActive(0);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  // Accounts: only once there's something to search, debounced.
  useEffect(() => {
    const q = query.trim();
    if (!open || !canUsers || q.length < 2) {
      setUsers([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    let live = true;
    const t = setTimeout(() => {
      listUsers({ search: q, limit: 6 })
        .then((res) => live && setUsers(res.users))
        .catch(() => live && setUsers([]))
        .finally(() => live && setSearching(false));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [query, open, canUsers]);

  const results = useMemo<Result[]>(() => {
    const q = query.trim();
    const pages: Result[] = visibleSections(can).flatMap((section) =>
      section.items
        .filter((item) => !q || matches(`${item.label} ${item.description} ${section.label}`, q))
        .map((item) => ({
          kind: "page" as const,
          key: `page:${item.path}`,
          label: item.label,
          hint: item.description,
          section: section.label,
          icon: item.icon,
          path: item.path
        }))
    );
    const people: Result[] = users.map((u) => ({
      kind: "user" as const,
      key: `user:${u._id}`,
      label: [u.firstName, u.lastName].filter(Boolean).join(" ") || u.email || "(no name)",
      hint: [u.email, u.role, u.isActive === false ? "suspended" : null].filter(Boolean).join(" · "),
      user: u
    }));
    return [...(q ? people : []), ...pages.slice(0, q ? 8 : 12)];
  }, [query, users, can]);

  useEffect(() => setActive(0), [query, users.length]);

  const choose = (r: Result | undefined) => {
    if (!r) return;
    setOpen(false);
    if (r.kind === "page") navigate(r.path);
    else navigate(`/users?user=${r.user._id}`);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(results.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(results[active]);
    }
  };

  useEffect(() => {
    document.getElementById(`cp-opt-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  if (!open) return null;

  return (
    <div className="modal-overlay cp-overlay" data-esc-close onClick={() => setOpen(false)}>
      <div className="cp-panel" role="dialog" aria-modal="true" aria-label="Search the workspace" onClick={(e) => e.stopPropagation()}>
        <label className="cp-input">
          <Search size={18} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={canUsers ? "Go to a page, or find a user by name, email or phone…" : "Go to a page…"}
            role="combobox"
            aria-expanded="true"
            aria-controls="cp-list"
            aria-activedescendant={results[active] ? `cp-opt-${active}` : undefined}
          />
          {searching && <Loader2 className="spin-icon" size={16} />}
          <kbd>Esc</kbd>
        </label>
        <ul className="cp-list" id="cp-list" role="listbox">
          {results.length === 0 && !searching && <li className="cp-empty">Nothing matches “{query.trim()}”.</li>}
          {results.map((r, i) => {
            const Icon = r.kind === "page" ? r.icon : UserIcon;
            const firstOfKind = i === 0 || results[i - 1].kind !== r.kind;
            return (
              <React.Fragment key={r.key}>
                {firstOfKind && <li className="cp-group" role="presentation">{r.kind === "user" ? "Users" : "Pages"}</li>}
                <li
                  id={`cp-opt-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className={`cp-item ${i === active ? "is-active" : ""}`}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(r)}
                >
                  <span className="cp-icon"><Icon size={16} /></span>
                  <span className="cp-text">
                    <strong>{r.label}</strong>
                    <small>{r.kind === "page" ? `${r.section} · ${r.hint}` : r.hint}</small>
                  </span>
                  {i === active && <CornerDownLeft size={14} className="cp-enter" />}
                </li>
              </React.Fragment>
            );
          })}
        </ul>
        <div className="cp-foot">
          <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
          <span><kbd>Enter</kbd> open</span>
          <span><kbd>{PALETTE_SHORTCUT}</kbd> anywhere</span>
        </div>
      </div>
    </div>
  );
};
