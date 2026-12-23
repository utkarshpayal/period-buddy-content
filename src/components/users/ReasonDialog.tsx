import React, { useState } from "react";
import { Loader2, X } from "lucide-react";

/** Same limits as the backend (utils/adminUserControls.js#parseReason). */
export const REASON_MIN = 5;
export const REASON_MAX = 300;

/**
 * Confirms an account action and asks why. The reason goes into the Audit
 * log, so the next person can see what happened and who did it.
 * `children` sits above the reason (e.g. the Premium length picker).
 */
export const ReasonDialog: React.FC<{
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
  placeholder?: string;
  children?: React.ReactNode;
  /** Resolve to close; throw to keep it open (the caller shows the error). */
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}> = ({ title, description, confirmLabel, danger, placeholder, children, onConfirm, onClose }) => {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const trimmed = reason.trim();
  const valid = trimmed.length >= REASON_MIN && trimmed.length <= REASON_MAX;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    try {
      await onConfirm(trimmed);
      onClose();
    } catch {
      /* the caller reported it; stay open so they can retry */
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay uc-dialog-overlay" data-esc-close onClick={busy ? undefined : onClose}>
      <form
        className="gy-card uc-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="uc-dialog-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <div className="uc-dialog-head">
          <h3 id="uc-dialog-title">{title}</h3>
          <button type="button" aria-label="Close" className="gy-icon-btn" onClick={onClose} disabled={busy}>
            <X size={18} />
          </button>
        </div>
        <div className="uc-dialog-desc">{description}</div>
        {children}
        <label className="gy-field">
          <span>Reason (kept in the Audit log)</span>
          <textarea
            autoFocus
            rows={3}
            maxLength={REASON_MAX}
            value={reason}
            placeholder={placeholder ?? "e.g. Asked by the user in support ticket NC-1042"}
            onChange={(e) => setReason(e.target.value)}
          />
          <small className="uc-hint">
            {trimmed.length < REASON_MIN
              ? `At least ${REASON_MIN} characters`
              : `${trimmed.length}/${REASON_MAX}`}
          </small>
        </label>
        <div className="uc-dialog-actions">
          <button type="button" className="gy-btn gy-btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className={`gy-btn ${danger ? "gy-btn-danger" : "gy-btn-primary"}`} disabled={!valid || busy}>
            {busy && <Loader2 className="spin-icon" size={14} />}
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
};
