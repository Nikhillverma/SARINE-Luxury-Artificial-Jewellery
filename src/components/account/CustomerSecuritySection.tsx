import React, { useCallback, useEffect, useState } from "react";
import { customerAuthService, type CustomerSecuritySession } from "../../services/customerAuthService";

const formatDateTime = (value?: string | null) => {
  if (!value) return "Not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available" : date.toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
};

export const CustomerSecuritySection: React.FC = () => {
  const [sessions, setSessions] = useState<CustomerSecuritySession[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError("");
    try { setSessions(await customerAuthService.getSecuritySessions()); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to load your signed-in devices."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadSessions(); }, [loadSessions]);

  const revoke = async (id: string) => {
    setBusy(true); setError(""); setNotice("");
    try {
      await customerAuthService.revokeSecuritySession(id);
      setNotice("That device has been signed out.");
      await loadSessions();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to sign out that device."); }
    finally { setBusy(false); }
  };

  const revokeOthers = async () => {
    setBusy(true); setError(""); setNotice("");
    try {
      const count = await customerAuthService.revokeOtherSecuritySessions();
      setNotice(count ? `Signed out ${count} other device(s).` : "No other active devices were signed in.");
      await loadSessions();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to sign out other devices."); }
    finally { setBusy(false); }
  };

  const updatePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(""); setNotice("");
    if (newPassword !== confirmPassword) { setError("The new passwords do not match."); return; }
    if (newPassword.length < 8) { setError("Use at least 8 characters for your new password."); return; }
    setBusy(true);
    try {
      const result = await customerAuthService.changePassword(currentPassword, newPassword);
      setNotice(result.message);
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
      await loadSessions();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to update your password."); }
    finally { setBusy(false); }
  };

  return (
    <section className="min-w-0 rounded-2xl border border-[#EEE5F1] bg-white p-5 sm:p-7">
      <div>
        <p className="text-[10px] uppercase tracking-[0.2em] text-[#806F88]">Account protection</p>
        <h2 className="mt-1 font-serif text-2xl text-[#4A1D5C]">Login & Security</h2>
        <p className="mt-2 text-sm text-[#5A4F5E]">Manage your password and review where your SARINE account is signed in.</p>
      </div>

      <div className="mt-7 border-t border-[#EEE5F1] pt-6">
        <h3 className="font-medium text-[#2B1A33]">Change password</h3>
        <p className="mt-1 text-xs text-[#5A4F5E]">Use a unique password with at least 8 characters.</p>
        <form onSubmit={updatePassword} className="mt-4 grid gap-3 sm:max-w-lg">
          <label className="text-xs text-[#5A4F5E]">Current password
            <input required type="password" autoComplete="current-password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} className="mt-1 min-h-11 w-full border border-[#E5D9EA] px-3 text-sm text-[#2B1A33] outline-none focus:border-[#4A1D5C]"/>
          </label>
          <label className="text-xs text-[#5A4F5E]">New password
            <input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} className="mt-1 min-h-11 w-full border border-[#E5D9EA] px-3 text-sm text-[#2B1A33] outline-none focus:border-[#4A1D5C]"/>
          </label>
          <label className="text-xs text-[#5A4F5E]">Confirm new password
            <input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="mt-1 min-h-11 w-full border border-[#E5D9EA] px-3 text-sm text-[#2B1A33] outline-none focus:border-[#4A1D5C]"/>
          </label>
          <button type="submit" disabled={busy || !currentPassword || newPassword.length < 8 || !confirmPassword} className="min-h-11 w-full bg-[#4A1D5C] px-4 text-xs font-medium text-white transition-colors hover:bg-[#613775] disabled:opacity-50 sm:w-fit">Update password</button>
        </form>
      </div>

      <div className="mt-7 border-t border-[#EEE5F1] pt-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h3 className="font-medium text-[#2B1A33]">Signed-in devices</h3><p className="mt-1 text-xs text-[#5A4F5E]">Sign out devices you no longer use. Your current device stays signed in.</p></div>
          <button type="button" onClick={() => void revokeOthers()} disabled={busy || loading || sessions.filter(s => !s.isCurrent).length === 0} className="min-h-10 border border-[#DCCCE5] bg-white px-3 text-xs font-medium text-[#4A1D5C] transition-colors hover:bg-[#F4EDF7] disabled:opacity-40">Sign out other devices</button>
        </div>
        {loading ? <p className="py-6 text-center text-sm text-[#806F88]">Loading active sessions…</p> : sessions.length === 0 ? <p className="py-6 text-sm text-[#806F88]">No active sessions were found. Refresh this section to check again.</p> : (
          <div className="mt-4 divide-y divide-[#EEE5F1]">
            {sessions.map(session => <div key={session.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2"><p className="text-sm font-medium text-[#2B1A33]">{session.isCurrent ? "This device" : "Other device"}</p>{session.isCurrent && <span className="rounded-full bg-[#F1EAF4] px-2 py-1 text-[10px] text-[#4A1D5C]">Current session</span>}</div>
                <p className="mt-1 text-xs text-[#5A4F5E]">Last active: {formatDateTime(session.lastUsedAt)}</p>
                <p className="text-xs text-[#806F88]">Session expires: {formatDateTime(session.expiresAt)}</p>
              </div>
              {!session.isCurrent && <button type="button" onClick={() => void revoke(session.id)} disabled={busy} className="min-h-9 border border-[#E8D7DA] px-3 text-xs text-[#A45C68] transition-colors hover:bg-[#FCEFF0] disabled:opacity-50">Sign out</button>}
            </div>)}
          </div>
        )}
      </div>
      <p className="mt-5 border-t border-[#EEE5F1] pt-4 text-[11px] leading-5 text-[#806F88]">Changing your password signs out other active devices. If you do not recognise a session, sign it out and update your password.</p>
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-lg border border-[#E5D9EA] bg-[#F7F0FA] p-3 text-xs text-[#4A1D5C]">{notice}</p>}
    </section>
  );
};
