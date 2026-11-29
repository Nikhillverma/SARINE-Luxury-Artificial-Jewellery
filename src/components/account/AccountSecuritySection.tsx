import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldCheck, Smartphone, Mail, Monitor, LogOut, AlertTriangle } from "lucide-react";
import { CustomerIdentityLink } from "./CustomerIdentityLink";
import { customerAccountSettingsService, type AccountDeletionRequest, type CustomerSession } from "../../services/customerAccountSettingsService";
import { customerAuthService } from "../../services/customerAuthService";
import type { CustomerIdentity } from "../../types/customer";

const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Not available";

export const AccountSecuritySection: React.FC<{ customer: CustomerIdentity; onUpdated: (customer: CustomerIdentity) => void }> = ({ customer, onUpdated }) => {
  const [security, setSecurity] = useState<{ emailVerified: boolean; phoneVerified: boolean; googleLinked: boolean } | null>(null);
  const [methods, setMethods] = useState<{ email: { enabled: boolean; reason: string | null }; phone: { enabled: boolean; reason: string | null }; google: { enabled: boolean } } | null>(null);
  const [sessions, setSessions] = useState<CustomerSession[]>([]);
  const [deletion, setDeletion] = useState<AccountDeletionRequest | null>(null);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [s, m, activeSessions, request] = await Promise.all([
        customerAccountSettingsService.getSecurity(), customerAuthService.getMethods(),
        customerAccountSettingsService.getSessions(), customerAccountSettingsService.getDeletionRequest()
      ]);
      setSecurity(s); setMethods(m); setSessions(activeSessions); setDeletion(request);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to load your security settings."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const revokeOthers = async () => {
    if (!window.confirm("Sign out of all other devices? This device will remain signed in.")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await customerAccountSettingsService.revokeOtherSessions();
      setNotice(result.revokedCount + " other session(s) signed out.");
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to sign out other devices."); }
    finally { setBusy(false); }
  };

  const submitDeletion = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!window.confirm("Submit an account deletion request for SARINE review? Your account will not be deleted immediately.")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await customerAccountSettingsService.submitDeletionRequest(reason);
      setReason(""); setNotice("Your account deletion request has been submitted for review.");
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to submit your request."); }
    finally { setBusy(false); }
  };

  const cancelDeletion = async () => {
    setBusy(true); setError(""); setNotice("");
    try { await customerAccountSettingsService.cancelDeletionRequest(); setDeletion(null); setNotice("Your pending deletion request has been cancelled."); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to cancel your request."); }
    finally { setBusy(false); }
  };

  const status = (enabled: boolean) => <span className={"text-xs " + (enabled ? "text-emerald-700" : "text-[#8A7B90]")}>{enabled ? "Connected" : "Not connected"}</span>;

  return <section className="space-y-6">
    <div className="border border-[#E9E0EC] bg-white p-5 sm:p-7">
      <div className="flex items-start gap-3"><ShieldCheck className="mt-1 text-[#8061A0]" size={22}/><div><h2 className="font-serif text-2xl text-[#4A1D5C]">Login & Security</h2><p className="mt-1 text-sm text-[#6B5E70]">Manage your verified sign-in details and protect your SARINE account.</p></div></div>
      {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-4 text-sm text-emerald-700">{notice}</p>}
      {loading ? <p className="mt-5 text-sm text-[#6B5E70]">Loading security details…</p> : <>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="border border-[#EEE7F0] bg-[#FCFAFD] p-4"><Mail size={18} className="text-[#8061A0]"/><p className="mt-2 text-xs text-[#806F88]">Email sign-in</p><p className="mt-1 break-all text-sm font-medium text-[#2B1A33]">{customer.email || "Not linked"}</p>{status(Boolean(security?.emailVerified))}</div>
          <div className="border border-[#EEE7F0] bg-[#FCFAFD] p-4"><Smartphone size={18} className="text-[#8061A0]"/><p className="mt-2 text-xs text-[#806F88]">Mobile sign-in</p><p className="mt-1 text-sm font-medium text-[#2B1A33]">{customer.phone || "Not linked"}</p>{status(Boolean(security?.phoneVerified))}</div>
          <div className="border border-[#EEE7F0] bg-[#FCFAFD] p-4"><ShieldCheck size={18} className="text-[#8061A0]"/><p className="mt-2 text-xs text-[#806F88]">Google sign-in</p><p className="mt-1 text-sm font-medium text-[#2B1A33]">{security?.googleLinked ? "Linked to your account" : "Not linked"}</p>{status(Boolean(security?.googleLinked))}</div>
        </div>
        <div className="mt-5 border-t border-[#EEE7F0] pt-5"><h3 className="font-medium text-sm text-[#2B1A33]">Verification availability</h3>
          <div className="mt-3 space-y-2 text-xs text-[#6B5E70]">
            <p>Email OTP: {methods?.email.enabled ? "Available" : (methods?.email.reason || "Not configured")}</p>
            <p>Mobile OTP: {methods?.phone.enabled ? "Available" : (methods?.phone.reason || "Not configured")}</p>
            <p>Google sign-in: {methods?.google.enabled ? "Configured" : "Not configured"}</p>
          </div>
          <p className="mt-3 text-[11px] text-[#806F88]">Verification options become active only after SARINE completes provider and domain setup.</p>
        </div>
        <CustomerIdentityLink customer={customer} onUpdated={onUpdated}/>
      </>}
    </div>

    <div className="border border-[#E9E0EC] bg-white p-5 sm:p-7">
      <div className="flex items-center justify-between gap-3"><div><h3 className="font-serif text-xl text-[#4A1D5C]">Active sessions</h3><p className="mt-1 text-xs text-[#6B5E70]">Review where your account is signed in.</p></div><button type="button" onClick={() => void refresh()} className="inline-flex min-h-9 items-center gap-2 border border-[#DCCCE5] px-3 text-xs text-[#563568] hover:bg-[#F7F0FA]"><RefreshCw size={14}/>Refresh</button></div>
      <div className="mt-4 space-y-2">
        {sessions.map((session, index) => <div key={session.id} className="flex items-center gap-3 border border-[#EEE7F0] p-3"><Monitor size={18} className="text-[#8061A0]"/><div className="min-w-0 flex-1"><p className="text-sm font-medium text-[#2B1A33]">{session.isCurrent ? "This device" : "Other signed-in session " + (index + 1)}</p><p className="text-[11px] text-[#806F88]">Last active: {dateLabel(session.lastUsedAt)} · Expires: {dateLabel(session.expiresAt)}</p></div>{session.isCurrent && <span className="text-[10px] text-emerald-700">Current</span>}</div>)}
        {!sessions.length && <p className="text-xs text-[#806F88]">No active sessions found.</p>}
      </div>
      <button type="button" disabled={busy || sessions.filter(item => !item.isCurrent).length === 0} onClick={() => void revokeOthers()} className="mt-4 inline-flex min-h-10 items-center gap-2 border border-[#DCCCE5] px-4 text-xs font-medium text-[#563568] hover:bg-[#F7F0FA] disabled:opacity-40"><LogOut size={14}/>Sign out other devices</button>
    </div>

    <div className="border border-[#E9E0EC] bg-white p-5 sm:p-7">
      <div className="flex items-start gap-3"><AlertTriangle className="mt-1 text-[#B8893C]" size={20}/><div><h3 className="font-serif text-xl text-[#4A1D5C]">Request account deletion</h3><p className="mt-1 text-xs leading-5 text-[#6B5E70]">You can ask SARINE to review an account deletion request. Your account and order records remain unchanged while the request is reviewed.</p></div></div>
      {deletion && ["pending", "under_review"].includes(deletion.status) ? <div className="mt-4 border border-[#EEE7F0] bg-[#FCFAFD] p-4"><p className="text-sm font-medium text-[#2B1A33]">Request status: {deletion.status.replace(/_/g, " ")}</p><p className="mt-1 text-xs text-[#806F88]">Submitted {dateLabel(deletion.createdAt)}</p>{deletion.adminNotes && <p className="mt-2 text-xs text-[#6B5E70]">SARINE response: {deletion.adminNotes}</p>}{deletion.status === "pending" && <button type="button" disabled={busy} onClick={() => void cancelDeletion()} className="mt-3 min-h-9 border border-[#DCCCE5] px-3 text-xs text-[#563568] hover:bg-[#F7F0FA] disabled:opacity-50">Cancel request</button>}</div> : <>
        {deletion && <p className="mt-4 text-xs text-[#806F88]">Your previous request was marked {deletion.status.replace(/_/g, " ")}. You may submit a new request if needed.</p>}
        <form onSubmit={submitDeletion} className="mt-4"><label className="block text-xs text-[#6B5E70]">Reason (optional)<textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={1000} rows={3} className="mt-1 w-full border border-[#DCCCE5] p-3 text-sm text-[#2B1A33] outline-none focus:border-[#8061A0]"/></label><button type="submit" disabled={busy} className="mt-3 min-h-10 bg-[#563568] px-4 text-xs font-medium text-white hover:bg-[#6A4A7B] disabled:opacity-50">{busy ? "Please wait…" : "Submit deletion request"}</button></form>
      </>}
    </div>
  </section>;
};
