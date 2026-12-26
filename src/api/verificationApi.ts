import { AdminDoctor, DoctorVerification, request } from "./doctorApi";

/* Medical registration checks and doctors' requests to change locked details
 * (backend: controllers/doctorVerificationController.js). */

export type Council = { code: string; name: string };

/** One row of the NMC register, without the personal fields (dropped by the backend). */
export type RegisterRecord = {
  recordId: string;
  name: string;
  registrationNumber: string;
  registrationYear: number | null;
  qualifications: string[];
  removed: boolean;
  nameMatch: "match" | "partial" | "mismatch";
};

export type VerificationInput = {
  method: "register" | "manual";
  registrationNumber: string;
  councilCode: string;
  recordId?: string;
  note?: string;
};

export const MIN_NOTE = 10;

let councils: Promise<{ councils: Council[]; registerUrl: string }> | null = null;
/** The council list never changes while the portal is open: fetched once. */
export const getCouncils = () => {
  councils ??= request<{ councils: Council[]; registerUrl: string }>("/api/doctor/councils").catch((err) => {
    councils = null;
    throw err;
  });
  return councils;
};

export const lookupRegistration = (payload: { registrationNumber: string; councilCode: string; name: string }) =>
  request<{ records: RegisterRecord[]; incomplete: boolean; registerUrl: string }>("/api/doctor/admin/register-lookup", {
    method: "POST",
    body: JSON.stringify(payload)
  });

export const verifyDoctor = (id: string, input: VerificationInput) =>
  request<AdminDoctor>(`/api/doctor/admin/${id}/verify`, { method: "POST", body: JSON.stringify(input) });

export const unverifyDoctor = (id: string, note: string) =>
  request<AdminDoctor>(`/api/doctor/admin/${id}/unverify`, { method: "POST", body: JSON.stringify({ note }) });

export type ProfileChange = {
  name?: string;
  specialty?: string;
  experience?: string;
  qualifications?: string[];
  registrationNumber?: string;
  /** The council's name, as listed by getCouncils. */
  medicalCouncil?: string;
};

export type ProfileChangeRequest = {
  _id: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  body: ProfileChange;
  requesterNote?: string;
  reviewNote?: string;
  reviewedAt?: string;
  createdAt: string;
};

export const getMyChangeRequests = () => request<ProfileChangeRequest[]>("/api/doctor/me/change-requests");

export const requestProfileChange = (payload: ProfileChange & { reason: string }) =>
  request<ProfileChangeRequest>("/api/doctor/me/change-requests", { method: "POST", body: JSON.stringify(payload) });

export const cancelProfileChange = (id: string) =>
  request<ProfileChangeRequest>(`/api/doctor/me/change-requests/${id}/cancel`, { method: "POST" });

export const isVerified = (doc: { verification?: DoctorVerification }) => doc.verification?.status === "verified";

/** How it was checked, in words patients see too. */
export const verifiedBy = (v: DoctorVerification) =>
  v.source === "nmc_register" ? "Matched with the National Medical Commission register" : "Checked by the Nura team";

export const formatDay = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";
