import React, { useEffect, useState } from "react";

type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Red button, and Cancel gets the focus. */
  danger?: boolean;
};
type ReasonOptions = ConfirmOptions & { fieldLabel: string; placeholder?: string };

type Request = {
  options: ConfirmOptions & Partial<ReasonOptions>;
  /** null = cancelled; otherwise the text typed (empty without a field). */
  settle: (value: string | null) => void;
};

let present: ((request: Request) => void) | null = null;

const ask = (options: Request["options"]) =>
  new Promise<string | null>((resolve) => {
    if (present) present({ options, settle: resolve });
    else resolve(null);
  });

/** Ask before doing something. Use instead of `window.confirm`. */
export const confirmAction = async (options: ConfirmOptions) => (await ask(options)) !== null;

/** Same, with an optional text field. Resolves to null when cancelled. */
export const askReason = (options: ReasonOptions) => ask(options);

/** Draws the dialog for the two helpers above. Mounted once, in App. */
export const ConfirmHost: React.FC = () => {
  const [request, setRequest] = useState<Request | null>(null);
  const [text, setText] = useState("");

  useEffect(() => {
    present = (next) => {
      setText("");
      setRequest((open) => {
        open?.settle(null);
        return next;
      });
    };
    return () => {
      present = null;
    };
  }, []);

  if (!request) return null;
  const { title, message, confirmLabel, cancelLabel, danger, fieldLabel, placeholder } = request.options;
  const close = (value: string | null) => {
    request.settle(value);
    setRequest(null);
  };

  return (
    <div className="modal-overlay confirm-overlay" data-esc-close onClick={() => close(null)}>
      <form
        className="confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={message ? "confirm-message" : undefined}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          close(text);
        }}
      >
        <h3 id="confirm-title">{title}</h3>
        {message && <p id="confirm-message">{message}</p>}
        {fieldLabel && (
          <label className="gy-field">
            <span>{fieldLabel}</span>
            <textarea autoFocus rows={3} maxLength={500} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
        )}
        <div className="confirm-actions">
          <button type="button" className="gy-btn gy-btn-ghost" autoFocus={danger && !fieldLabel} onClick={() => close(null)}>
            {cancelLabel ?? "Cancel"}
          </button>
          <button type="submit" className={`gy-btn ${danger ? "gy-btn-danger" : "gy-btn-primary"}`} autoFocus={!danger && !fieldLabel}>
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
};
