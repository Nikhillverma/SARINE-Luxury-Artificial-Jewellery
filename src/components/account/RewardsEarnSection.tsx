import React, { useEffect, useState } from "react";
import { Gift, Users, Info, Sparkles, RefreshCw, Copy, Check } from "lucide-react";
import { customerAccountService } from "../../services/customerAccountService";

interface RewardsSummary {
  balancePoints: number;
  lifetimeEarned: number;
  lifetimeRedeemed: number;
  programmeActive: boolean;
}
interface ReferralSummary {
  referralCode: string;
  referrals: Array<{ status: string; attributedAt: string | null; qualifiedAt: string | null; rewardedAt: string | null }>;
  rewardsEnabled: boolean;
}

export const RewardsEarnSection: React.FC<{ userId?: string; userEmail?: string | null }> = () => {
  const [summary, setSummary] = useState<RewardsSummary | null>(null);
  const [referrals, setReferrals] = useState<ReferralSummary | null>(null);
  const [referralInput, setReferralInput] = useState("");
  const [referralMessage, setReferralMessage] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingReferral, setSavingReferral] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const [rewardResult, referralResult] = await Promise.all([
        customerAccountService.getRewards(),
        customerAccountService.getReferrals()
      ]);
      setSummary(rewardResult);
      setReferrals(referralResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load rewards and referrals.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refresh(); }, []);

  const copyCode = async () => {
    if (!referrals?.referralCode) return;
    try {
      await navigator.clipboard.writeText(referrals.referralCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Unable to copy the referral code. Please select and copy it manually.");
    }
  };

  const applyReferral = async () => {
    setSavingReferral(true);
    setReferralMessage(null);
    setError(null);
    try {
      const result = await customerAccountService.applyReferralCode(referralInput.trim());
      setReferralMessage(result.message);
      setReferralInput("");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to apply this referral code.");
    } finally {
      setSavingReferral(false);
    }
  };

  return (
    <div className="bg-white p-6 sm:p-8 border border-[#E7DCEB] rounded-xs shadow-xs space-y-6 animate-fadeIn">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-xl sm:text-2xl text-[#302438]">SARINE Rewards & Referrals</h3>
          <p className="text-xs sm:text-sm text-[#6F6475] mt-1">Your server-recorded points and referral activity.</p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="min-h-[40px] px-3 border border-[#E7DCEB] text-[#563568] text-xs rounded-xs flex items-center gap-2 disabled:opacity-50"><RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh</button>
      </div>

      <div className="p-4 border border-[#E7DCEB] rounded-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-wider text-[#6F6475]">Server-recorded points balance</p>
          <p className="font-serif text-2xl text-[#563568]">{loading ? "…" : `${summary?.balancePoints ?? 0} points`}</p>
          <p className="text-[11px] text-[#6F6475]">Lifetime earned: {summary?.lifetimeEarned ?? 0} · Redeemed: {summary?.lifetimeRedeemed ?? 0}</p>
        </div>
      </div>

      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      {referralMessage && <p role="status" className="text-xs text-emerald-700">{referralMessage}</p>}

      <div className="p-5 bg-[#FAF5FC] border border-[#B69ACF]/40 rounded-xs space-y-3">
        <div className="flex items-start gap-3">
          <Users size={19} className="text-[#563568] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="text-sm font-semibold text-[#302438]">Your SARINE referral code</h4>
            <p className="text-xs text-[#6F6475]">Share this code with a friend. Referral attribution is recorded securely; rewards remain disabled until the programme's amounts and qualifying conditions are approved.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <code className="px-4 py-3 bg-white border border-[#D9C9E1] text-sm tracking-widest text-[#563568]">{loading ? "Loading…" : referrals?.referralCode || "Not available"}</code>
          <button type="button" disabled={!referrals?.referralCode} onClick={() => void copyCode()} className="min-h-[44px] px-4 bg-[#563568] text-white text-xs rounded-xs flex items-center gap-2 disabled:opacity-50">{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Copied" : "Copy code"}</button>
        </div>
        {referrals && <p className="text-[11px] text-[#6F6475]">{referrals.referrals.length} referral {referrals.referrals.length === 1 ? "record" : "records"} linked to your code.</p>}
      </div>

      <div className="p-5 border border-[#E7DCEB] rounded-xs space-y-3">
        <div className="flex items-start gap-3">
          <Gift size={18} className="text-[#563568] shrink-0 mt-0.5" />
          <div>
            <h4 className="text-sm font-semibold text-[#302438]">Have a referral code?</h4>
            <p className="text-xs text-[#6F6475]">Apply it once before your first order. A code cannot be applied to an account that has already placed an order.</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2">
          <input value={referralInput} onChange={event => setReferralInput(event.target.value.toUpperCase())} maxLength={40} placeholder="SARINE-XXXXXXXX" className="min-h-[44px] flex-1 border border-[#D9C9E1] rounded-xs px-3 text-xs uppercase tracking-wider" />
          <button type="button" disabled={savingReferral || !referralInput.trim()} onClick={() => void applyReferral()} className="min-h-[44px] px-5 bg-[#563568] text-white text-xs rounded-xs disabled:opacity-50">{savingReferral ? "Applying…" : "Apply code"}</button>
        </div>
      </div>

      <div className="p-5 bg-[#FAF5FC] border border-[#B69ACF]/40 rounded-xs flex items-start gap-3">
        <Sparkles size={18} className="text-[#563568] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h4 className="text-sm font-semibold text-[#302438]">Points programme is not active yet</h4>
          <p className="text-xs text-[#6F6475] leading-relaxed">No points are currently being earned or redeemed. SARINE will publish the earning rate, redemption value, expiry and return conditions before activation.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="p-5 border border-[#E7DCEB] rounded-xs space-y-2">
          <h4 className="text-sm font-semibold text-[#302438]">Reward points</h4>
          <p className="text-xs text-[#6F6475] leading-relaxed">Eligible purchases, returns and adjustments will be recorded in your account ledger after the programme launches.</p>
        </div>
        <div className="p-5 border border-[#E7DCEB] rounded-xs space-y-2">
          <h4 className="text-sm font-semibold text-[#302438]">Refer & Earn</h4>
          <p className="text-xs text-[#6F6475] leading-relaxed">Referral attribution is recorded, but reward issuance is disabled until the qualifying order, return window and reward values are approved.</p>
        </div>
      </div>

      <div className="p-4 border border-[#E7DCEB] rounded-xs text-xs text-[#6F6475] flex items-start gap-2">
        <Info size={15} className="text-[#563568] shrink-0 mt-0.5" />
        Reward amounts and programme conditions will be published before activation. Birthday rewards are not part of the SARINE programme.
      </div>
    </div>
  );
};
