import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Clock, Loader2, Lock, Send, X } from "lucide-react";
import { DoctorProfile } from "../../api/doctorApi";
import {
  MIN_NOTE,
  ProfileChange,
  ProfileChangeRequest,
  cancelProfileChange,
  formatDay,
  getMyChangeRequests,
  isVerified,
  requestProfileChange,
  verifiedBy
} from "../../api/verificationApi";
import { VerifiedBadge, useCouncils } from "../../components/DoctorVerification";
import { useToast } from "../../components/Toast";

const LABELS: Record<keyof ProfileChange, string> = {
  name: "Name",
  specialty: "Specialty",
  experience: "Experience",
  qualifications: "Qualifications",
  registrationNumber: "Registration no.",
  medicalCouncil: "Council"
};

const describe = (body: ProfileChange) =>
  (Object.keys(LABELS) as (keyof ProfileChange)[])
    .filter((k) => body[k] !== undefined)
    .map((k) => `${LABELS[k]}: ${Array.isArray(body[k]) ? (body[k] as string[]).join(", ") : body[k]}`)
    .join(" · ");

/**
 * The details patients and pharmacies rely on. A doctor can't edit them: they
 * ask the Nura team, and see here where that request stands.
 */
export const LockedDetails: React.FC<{ profile: DoctorProfile }> = ({ profile }) => {
  const toast = useToast();
  const [requests, setRequests] = useState<ProfileChangeRequest[]>([]);
  const [open, setOpen] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const v = profile.verification;
  const latest = requests[0];
  const pending = latest?.status === "pending" ? latest : null;

  const load = useCallback(() => {
    getMyChangeRequests()
      .then(setRequests)
      .catch(() => undefined);
  }, []);
  useEffect(load, [load]);

  const withdraw = async () => {
    if (!pending) return;
    setWithdrawing(true);
    try {
      await cancelProfileChange(pending._id);
      toast.success("Request withdrawn.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not withdraw the request.");
    } finally {
      setWithdrawing(false);
      load();
    }
  };

  const rows: [string, string, React.ReactNode][] = [
    ["pf-name", "Name", profile.name],
    ["pf-specialty", "Specialty", profile.specialty],
    ["pf-education", "Qualifications", profile.education?.join(", ")],
    ["pf-registration", "Registration no.", v?.registrationNumber || profile.licenses?.join(", ")],
    ["pf-council", "Medical council", v?.councilName],
    ["pf-experience", "Experience", profile.experience]
  ];

  return (
    <fieldset>
      <legend>Professional details</legend>
      <p className="pf-section-lead">Shown to patients and printed on your prescriptions. Only the Nura team can change these.</p>
      <div className={`dv-panel${isVerified(profile) ? " is-verified" : ""}`}>
        <div className="dv-panel-head">
          <VerifiedBadge verification={v} />
          <span>
            {v && isVerified(profile)
              ? `${verifiedBy(v)} · ${formatDay(v.verifiedAt)}`
              : v?.registrationNumber
                ? "The Nura team is checking your registration."
                : "Send your registration number and council so we can verify you."}
          </span>
        </div>
        <dl className="dv-facts">
          {rows.map(([id, label, value]) => (
            <div key={id} id={id} tabIndex={-1}>
              <dt>{label}</dt>
              <dd className={value ? undefined : "is-empty"}>{value || "Not added"}</dd>
            </div>
          ))}
        </dl>
        {pending ? (
          <div className="dv-request">
            <Clock size={16} />
            <div>
              <strong>Change request in review</strong>
              <p>{describe(pending.body)}</p>
            </div>
            <button type="button" className="gx-btn gx-btn-ghost gx-btn-sm" onClick={withdraw} disabled={withdrawing}>
              {withdrawing && <Loader2 className="spin-icon" size={14} />} Withdraw
            </button>
          </div>
        ) : (
          <>
            {latest?.status === "rejected" && (
              <div className="dv-request is-rejected">
                <AlertCircle size={16} />
                <div>
                  <strong>Your last request wasn't approved</strong>
                  <p>{latest.reviewNote}</p>
                </div>
              </div>
            )}
            {latest?.status === "approved" && (
              <div className="dv-request is-approved">
                <CheckCircle2 size={16} />
                <div>
                  <strong>Your last request was approved on {formatDay(latest.reviewedAt)}</strong>
                </div>
              </div>
            )}
            <button type="button" className="gx-btn gx-btn-ghost dv-request-btn" onClick={() => setOpen(true)}>
              <Lock size={15} /> Request a change
            </button>
          </>
        )}
      </div>
      {open && (
        <RequestDialog
          profile={profile}
          onClose={() => setOpen(false)}
          onSent={() => {
            setOpen(false);
            toast.success("Sent to the Nura team.");
            load();
          }}
        />
      )}
    </fieldset>
  );
};

const RequestDialog: React.FC<{ profile: DoctorProfile; onClose: () => void; onSent: () => void }> = ({ profile, onClose, onSent }) => {
  const { councils } = useCouncils();
  const v = profile.verification;
  const initial = {
    name: profile.name,
    specialty: profile.specialty,
    experience: profile.experience ?? "",
    qualifications: (profile.education ?? []).join(", "),
    registrationNumber: v?.registrationNumber ?? "",
    medicalCouncil: v?.councilName ?? ""
  };
  const [form, setForm] = useState(initial);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changed = (key: keyof typeof initial) => form[key].trim() !== initial[key].trim();
  const registrationChanged = changed("registrationNumber") || changed("medicalCouncil");
  const anyChange = registrationChanged || (["name", "specialty", "experience", "qualifications"] as const).some(changed);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await requestProfileChange({
        ...(changed("name") && { name: form.name.trim() }),
        ...(changed("specialty") && { specialty: form.specialty.trim() }),
        ...(changed("experience") && { experience: form.experience.trim() }),
        ...(changed("qualifications") && {
          qualifications: form.qualifications.split(",").map((q) => q.trim()).filter(Boolean)
        }),
        ...(registrationChanged && {
          registrationNumber: form.registrationNumber.trim(),
          medicalCouncil: form.medicalCouncil
        }),
        reason: reason.trim()
      });
      onSent();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the request.");
      setBusy(false);
    }
  };

  const field = (key: "name" | "specialty" | "experience" | "qualifications" | "registrationNumber", label: string, max: number, hint?: string) => (
    <label className="gx-field">
      <span>{label}</span>
      <input value={form[key]} maxLength={max} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      {hint && <small>{hint}</small>}
    </label>
  );

  return (
    <div className="modal-overlay" data-esc-close onClick={() => !busy && onClose()}>
      {/* A div, not a form: this opens inside the profile form. */}
      <div className="gx-dialog is-wide" role="dialog" aria-labelledby="dv-request-title" onClick={(e) => e.stopPropagation()}>
        <div className="gx-card-head">
          <h2 id="dv-request-title">Request a change</h2>
          <button type="button" className="gy-icon-btn" aria-label="Close" onClick={onClose} disabled={busy}>
            <X size={18} />
          </button>
        </div>
        <p className="gx-muted">Edit only what's wrong. A new name or registration is checked again before your badge returns.</p>
        <div className="gx-form-grid">
          {field("name", "Name", 80)}
          {field("specialty", "Specialty", 80)}
          {field("registrationNumber", "Registration no.", 40)}
          <label className="gx-field">
            <span>Medical council</span>
            <select value={form.medicalCouncil} onChange={(e) => setForm({ ...form, medicalCouncil: e.target.value })}>
              <option value="">Choose a council</option>
              {councils.map((c) => (
                <option key={c.code} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {field("qualifications", "Qualifications", 400, "Separate with commas.")}
          {field("experience", "Experience", 40)}
          <label className="gx-field gx-field-full">
            <span>Reason</span>
            <textarea
              rows={3}
              maxLength={500}
              value={reason}
              placeholder="e.g. I completed my DNB in 2026"
              onChange={(e) => setReason(e.target.value)}
            />
          </label>
        </div>
        {error && (
          <p className="dv-message is-error" role="alert">
            <AlertCircle size={15} /> {error}
          </p>
        )}
        <div className="gx-dialog-actions">
          <button type="button" className="gx-btn gx-btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            type="button"
            className="gx-btn gx-btn-primary"
            onClick={send}
            disabled={busy || !anyChange || reason.trim().length < MIN_NOTE}
          >
            {busy ? <Loader2 className="spin-icon" size={16} /> : <Send size={16} />} Send request
          </button>
        </div>
      </div>
    </div>
  );
};
