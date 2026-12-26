import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, BadgeCheck, ExternalLink, Loader2, Search, ShieldAlert, X } from "lucide-react";
import { AdminDoctor, DoctorVerification } from "../api/doctorApi";
import {
  Council,
  MIN_NOTE,
  RegisterRecord,
  VerificationInput,
  formatDay,
  getCouncils,
  isVerified,
  lookupRegistration,
  unverifyDoctor,
  verifiedBy,
  verifyDoctor
} from "../api/verificationApi";

/** The one "Verified" mark, used in both portals. */
export const VerifiedBadge: React.FC<{ verification?: DoctorVerification }> = ({ verification }) =>
  verification?.status === "verified" ? (
    <span className="dv-badge" title={verifiedBy(verification)}>
      <BadgeCheck size={14} aria-hidden /> Verified
    </span>
  ) : (
    <span className="dv-badge is-off">
      <ShieldAlert size={14} aria-hidden /> Not verified
    </span>
  );

export function useCouncils() {
  const [councils, setCouncils] = useState<Council[]>([]);
  const [registerUrl, setRegisterUrl] = useState("");
  useEffect(() => {
    let live = true;
    getCouncils()
      .then((res) => {
        if (!live) return;
        setCouncils(res.councils);
        setRegisterUrl(res.registerUrl);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  return { councils, registerUrl };
}

const MATCH: Record<RegisterRecord["nameMatch"], { label: string; cls: string }> = {
  match: { label: "Name matches", cls: "gy-pill-ok" },
  partial: { label: "Name partly matches", cls: "gy-pill-warn" },
  mismatch: { label: "Different name", cls: "gy-pill-danger" }
};

/**
 * Registration number + council, looked up on the NMC register, or checked by
 * hand when the register is down or doesn't list the doctor yet. Calls
 * `onChange` with a complete check, or null while something is missing.
 */
export const RegistrationCheck: React.FC<{
  name: string;
  initial?: DoctorVerification;
  onChange: (input: VerificationInput | null) => void;
}> = ({ name, initial, onChange }) => {
  const { councils, registerUrl } = useCouncils();
  const [number, setNumber] = useState(initial?.registrationNumber ?? "");
  const [councilCode, setCouncilCode] = useState(initial?.councilCode ?? "");
  const [method, setMethod] = useState<"register" | "manual">("register");
  const [records, setRecords] = useState<RegisterRecord[] | null>(null);
  const [incomplete, setIncomplete] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Only the newest search may fill in the results.
  const generation = useRef(0);

  const reset = () => {
    generation.current += 1;
    setRecords(null);
    setPicked(null);
    setError(null);
    setSearching(false);
  };

  // A name typed after the search would leave a stale "Name matches".
  const firstName = useRef(true);
  useEffect(() => {
    if (firstName.current) firstName.current = false;
    else reset();
  }, [name]);

  const record = records?.find((r) => r.recordId === picked);
  const noteNeeded = method === "manual" || record?.nameMatch === "mismatch";
  const noteOk = !noteNeeded || note.trim().length >= MIN_NOTE;
  const ready = Boolean(number.trim() && councilCode && noteOk && (method === "manual" || record));

  const notify = useRef(onChange);
  notify.current = onChange;
  useEffect(() => {
    notify.current(
      ready
        ? {
            method,
            registrationNumber: number.trim(),
            councilCode,
            recordId: method === "register" ? picked ?? undefined : undefined,
            note: noteNeeded ? note.trim() : undefined
          }
        : null
    );
  }, [ready, method, number, councilCode, picked, note, noteNeeded]);

  const search = async () => {
    reset();
    const mine = generation.current;
    setSearching(true);
    try {
      const res = await lookupRegistration({ registrationNumber: number.trim(), councilCode, name });
      if (mine !== generation.current) return;
      setRecords(res.records);
      setIncomplete(res.incomplete);
      const usable = res.records.filter((r) => !r.removed);
      if (usable.length === 1) setPicked(usable[0].recordId);
    } catch (err) {
      if (mine === generation.current) setError(err instanceof Error ? err.message : "Could not reach the register.");
    } finally {
      if (mine === generation.current) setSearching(false);
    }
  };

  return (
    <div className="dv-check">
      <div className="dv-fields">
        <label className="gy-field">
          <span>Registration number *</span>
          <input
            value={number}
            maxLength={40}
            placeholder="As on the council certificate"
            onChange={(e) => {
              setNumber(e.target.value);
              reset();
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault(); // inside the invite form Enter would send it
              if (method === "register" && number.trim() && councilCode && name.trim()) search();
            }}
          />
        </label>
        <label className="gy-field">
          <span>Medical council *</span>
          <select
            value={councilCode}
            onChange={(e) => {
              setCouncilCode(e.target.value);
              reset();
            }}
          >
            <option value="">Choose a council</option>
            {councils.map((c) => (
              <option key={c.code} value={c.code}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {method === "register" && (
        <>
          <button
            type="button"
            className="gy-btn gy-btn-ghost dv-search"
            onClick={search}
            disabled={searching || !number.trim() || !councilCode || !name.trim()}
          >
            {searching ? <Loader2 className="spin-icon" size={15} /> : <Search size={15} />}
            {searching ? "Searching the NMC register…" : "Search the NMC register"}
          </button>
          {!name.trim() && <small className="gy-field-hint">Enter the doctor's name first: it's compared with the register.</small>}
        </>
      )}

      <div aria-live="polite">
        {error && (
          <p className="dv-message is-error">
            <AlertCircle size={15} /> {error}
          </p>
        )}
        {method === "register" && records?.length === 0 && (
          <p className="dv-message">
            <AlertCircle size={15} />
            {incomplete
              ? "Too many similar numbers to be sure. Enter the full number, or check by hand."
              : "No doctor has this number at this council. Check both, or verify by hand: new registrations can take time to appear."}
          </p>
        )}
      </div>

      {method === "register" && Boolean(records?.length) && (
        <div className="dv-records" role="radiogroup" aria-label="Records on the register">
          {records!.map((r) => (
            <label key={r.recordId} className={`dv-record${picked === r.recordId ? " is-picked" : ""}${r.removed ? " is-removed" : ""}`}>
              <input
                type="radio"
                name="dv-record"
                checked={picked === r.recordId}
                disabled={r.removed}
                onChange={() => setPicked(r.recordId)}
              />
              <span className="dv-record-main">
                <strong>{r.name}</strong>
                <span>
                  {[`No. ${r.registrationNumber}`, r.registrationYear && `registered ${r.registrationYear}`, r.qualifications.join(", ")]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className={`gy-pill ${r.removed ? "gy-pill-danger" : MATCH[r.nameMatch].cls}`}>
                {r.removed ? "Removed from register" : MATCH[r.nameMatch].label}
              </span>
            </label>
          ))}
        </div>
      )}

      {noteNeeded && (
        <label className="gy-field">
          <span>{method === "manual" ? "What did you check, and where? *" : "Why is this the same person? *"}</span>
          <textarea
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              method === "manual"
                ? "e.g. Registration certificate and photo ID, confirmed on the council's website"
                : "e.g. Maiden name on the register, marriage certificate seen"
            }
          />
          <small className="gy-field-hint">Kept in the audit log. Patients don't see it.</small>
        </label>
      )}

      <div className="dv-alt">
        <button
          type="button"
          className="dv-link"
          onClick={() => {
            setMethod((m) => (m === "register" ? "manual" : "register"));
            reset();
          }}
        >
          {method === "register" ? "Can't find them? Verify by hand" : "Search the register instead"}
        </button>
        {registerUrl && (
          <a className="dv-link" href={registerUrl} target="_blank" rel="noreferrer">
            Open the NMC register <ExternalLink size={13} />
          </a>
        )}
      </div>
    </div>
  );
};

/** Verify a doctor, or see how they were verified and take it back. */
export const VerifyDoctorDialog: React.FC<{
  doc: AdminDoctor;
  onClose: () => void;
  onDone: (updated: AdminDoctor, message: string) => void;
}> = ({ doc, onClose, onDone }) => {
  const verified = isVerified(doc);
  const v = doc.verification;
  const review = doc.verificationReview;
  const [input, setInput] = useState<VerificationInput | null>(null);
  const [note, setNote] = useState("");
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<AdminDoctor>, message: string) => {
    setBusy(true);
    setError(null);
    try {
      onDone(await action(), message);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay" data-esc-close onClick={() => !busy && onClose()}>
      <section
        className="gy-card gy-form-card gy-modal-panel dv-dialog"
        role="dialog"
        aria-labelledby="dv-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="gy-card-head">
          <h3 id="dv-title">{verified ? `${doc.name} is verified` : `Verify ${doc.name}`}</h3>
          <button aria-label="Close" className="gy-icon-btn" onClick={onClose} type="button" disabled={busy}>
            <X size={18} />
          </button>
        </div>
        {error && (
          <p className="dv-message is-error" role="alert">
            <AlertCircle size={15} /> {error}
          </p>
        )}
        {verified && v ? (
          <>
            <dl className="dv-facts">
              <Fact label="Registration">{v.registrationNumber}</Fact>
              <Fact label="Council">{v.councilName}</Fact>
              {review?.registeredName && <Fact label="Name on the register">{review.registeredName}</Fact>}
              {v.registrationYear && <Fact label="Registered">{v.registrationYear}</Fact>}
              {v.qualifications?.length ? <Fact label="Qualifications">{v.qualifications.join(", ")}</Fact> : null}
              <Fact label="How">{verifiedBy(v)}</Fact>
              <Fact label="Checked on">{formatDay(v.verifiedAt)}</Fact>
              {review?.note && <Fact label="Note">{review.note}</Fact>}
            </dl>
            {removing && (
              <label className="gy-field">
                <span>Why remove it? *</span>
                <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
                <small className="gy-field-hint">Patients stop seeing the Verified badge straight away.</small>
              </label>
            )}
          </>
        ) : (
          <RegistrationCheck name={doc.name} initial={v} onChange={setInput} />
        )}
        <div className="gy-form-actions">
          <button className="gy-btn gy-btn-ghost" type="button" onClick={onClose} disabled={busy}>
            {verified ? "Close" : "Cancel"}
          </button>
          {verified ? (
            <button
              className="gy-btn gy-btn-danger"
              type="button"
              disabled={busy || (removing && note.trim().length < MIN_NOTE)}
              onClick={() =>
                removing ? run(() => unverifyDoctor(doc._id, note.trim()), `${doc.name} is no longer verified.`) : setRemoving(true)
              }
            >
              {busy && <Loader2 className="spin-icon" size={16} />} Remove verification
            </button>
          ) : (
            <button
              className="gy-btn gy-btn-primary"
              type="button"
              disabled={busy || !input}
              onClick={() => input && run(() => verifyDoctor(doc._id, input), `${doc.name} is verified.`)}
            >
              {busy ? <Loader2 className="spin-icon" size={16} /> : <BadgeCheck size={16} />} Verify doctor
            </button>
          )}
        </div>
      </section>
    </div>
  );
};

const Fact: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
);
