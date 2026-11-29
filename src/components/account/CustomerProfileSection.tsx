import React, { useState } from "react";
import { CheckCircle2, LockKeyhole, ShieldCheck } from "lucide-react";
import { customerAuthService } from "../../services/customerAuthService";
import { CustomerAddressBook } from "./CustomerAddressBook";
import type { CustomerIdentity } from "../../types/customer";

interface Props {
  customer: CustomerIdentity;
  onUpdated: (customer: CustomerIdentity) => void;
}

export const CustomerProfileSection: React.FC<Props> = ({ customer, onUpdated }) => {
  const [name, setName] = useState(customer.name || "");
  const [phone, setPhone] = useState(customer.phone || "");
  const [otp, setOtp] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const saveName = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true); setError(""); setNotice("");
    try {
      const updated = await customerAuthService.updateProfile(name.trim());
      onUpdated(updated);
      setName(updated.name);
      setNotice("Your profile name has been updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update your profile.");
    } finally { setSaving(false); }
  };

  const sendPhoneCode = async () => {
    setSending(true); setError(""); setNotice("");
    try {
      const result = await customerAuthService.requestIdentityLink("phone", phone.trim());
      if (result.alreadyLinked) {
        setNotice("This mobile number is already verified on your account.");
        return;
      }
      setChallengeId(result.challengeId || "");
      setOtp("");
      setOtpSent(true);
      setNotice("A six-digit verification code has been sent. Enter it below to confirm your new mobile number.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send a verification code.");
    } finally { setSending(false); }
  };

  const verifyPhone = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSending(true); setError(""); setNotice("");
    try {
      const updated = await customerAuthService.verifyIdentityLink(challengeId, otp);
      onUpdated(updated);
      setPhone(updated.phone);
      setOtp(""); setChallengeId(""); setOtpSent(false);
      setNotice("Your mobile number has been verified and updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to verify this mobile number.");
    } finally { setSending(false); }
  };

  return (
    <>
    <section className="min-w-0 rounded-2xl border border-[#EEE5F1] bg-white p-5 sm:p-7">
      <div className="mb-6">
        <p className="text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted)]">Personal information</p>
        <h2 className="mt-1 font-serif text-2xl text-[var(--plum)]">My Profile</h2>
        <p className="mt-2 text-sm text-[color:var(--body)]">Keep your SARINE account details up to date.</p>
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-lg border border-[#E5D9EA] bg-[#FBF8FC] p-3 text-xs text-[#563568]">{notice}</p>}

      <form onSubmit={saveName} className="space-y-4">
        <label className="block text-xs font-medium text-[color:var(--body)]">
          Full name
          <input required minLength={2} maxLength={120} autoComplete="name" value={name} onChange={event => setName(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-[#DCCCE5] bg-white px-3 text-sm text-[var(--heading)] outline-none transition-colors focus:border-[#8061A0] focus:ring-2 focus:ring-[#8061A0]/15"/>
        </label>
        <label className="block text-xs font-medium text-[color:var(--body)]">
          Email address
          <span className="relative mt-1.5 block">
            <input type="email" value={customer.email || ""} readOnly aria-readonly="true" className="min-h-11 w-full rounded-lg border border-[#E8E1EB] bg-[#F8F6F9] px-3 pr-10 text-sm text-[#766C7B]"/>
            <LockKeyhole size={15} className="absolute right-3 top-3.5 text-[#9B91A0]"/>
          </span>
          <span className="mt-1 block text-[11px] font-normal text-[color:var(--muted)]">Your sign-in email is read-only to protect account and order records.</span>
        </label>
        <button type="submit" disabled={saving || name.trim().length < 2 || name.trim() === customer.name} className="min-h-11 rounded-lg bg-[#563568] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#6A4A7B] disabled:cursor-not-allowed disabled:opacity-50">
          {saving ? "Saving…" : "Save profile"}
        </button>
      </form>

      <div className="mt-7 border-t border-[#EEE5F1] pt-6">
        <div className="flex items-center gap-2">
          <ShieldCheck size={17} className="text-[#8061A0]"/>
          <h3 className="font-serif text-lg text-[var(--plum)]">Mobile number</h3>
          {customer.phone && <span className="inline-flex items-center gap-1 rounded-full bg-[#F1EAF4] px-2 py-1 text-[10px] text-[#563568]"><CheckCircle2 size={11}/> Verified</span>}
        </div>
        <p className="mt-1 text-xs leading-5 text-[color:var(--body)]">To change your mobile number, we’ll verify that you own the new number before updating your account.</p>
        {!otpSent ? (
          <div className="mt-4 space-y-3">
            <label className="block text-xs font-medium text-[color:var(--body)]">
              New mobile number
              <input type="tel" inputMode="numeric" autoComplete="tel" maxLength={14} value={phone} onChange={event => setPhone(event.target.value)} placeholder="10-digit Indian mobile number" className="mt-1.5 min-h-11 w-full rounded-lg border border-[#DCCCE5] bg-white px-3 text-sm text-[var(--heading)] outline-none focus:border-[#8061A0] focus:ring-2 focus:ring-[#8061A0]/15"/>
            </label>
            <button type="button" disabled={sending || !phone.trim() || phone.trim() === customer.phone} onClick={() => void sendPhoneCode()} className="min-h-11 rounded-lg border border-[#DCCCE5] bg-white px-5 text-xs font-semibold text-[#563568] transition-colors hover:bg-[#F1EAF4] disabled:cursor-not-allowed disabled:opacity-50">
              {sending ? "Sending…" : "Verify new mobile number"}
            </button>
          </div>
        ) : (
          <form onSubmit={verifyPhone} className="mt-4 space-y-3">
            <label className="block text-xs font-medium text-[color:var(--body)]">
              Six-digit verification code
              <input required inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={event => setOtp(event.target.value.replace(/\D/g, "").slice(0, 6))} className="mt-1.5 min-h-11 w-full rounded-lg border border-[#DCCCE5] px-3 text-center text-lg tracking-[0.45em] text-[var(--heading)] outline-none focus:border-[#8061A0]"/>
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" disabled={sending || otp.length !== 6} className="min-h-11 rounded-lg bg-[#563568] px-5 text-xs font-semibold text-white hover:bg-[#6A4A7B] disabled:opacity-50">{sending ? "Verifying…" : "Confirm mobile number"}</button>
              <button type="button" disabled={sending} onClick={() => { setOtpSent(false); setChallengeId(""); setOtp(""); setError(""); }} className="min-h-11 rounded-lg border border-[#DCCCE5] px-4 text-xs text-[#563568] hover:bg-[#F8F5FA]">Change number</button>
            </div>
          </form>
        )}
        <p className="mt-4 text-[11px] text-[color:var(--muted)]">Current verified number: {customer.phone ? `+91 ${customer.phone}` : "Not added"}</p>
      </div>
    </section>
    <CustomerAddressBook />
    </>
  );
};
