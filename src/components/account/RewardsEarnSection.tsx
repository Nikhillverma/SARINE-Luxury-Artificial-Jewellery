import React, { useEffect, useState } from "react";
import { Gift, Users, Info, Sparkles, RefreshCw } from "lucide-react";
import { customerAccountService } from "../../services/customerAccountService";

interface RewardsSummary {
  balancePoints: number;
  lifetimeEarned: number;
  lifetimeRedeemed: number;
  programmeActive: boolean;
}

export const RewardsEarnSection: React.FC<{ userId?: string; userEmail?: string | null }> = () => {
  const [summary, setSummary] = useState<RewardsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    setLoading(true);
    setError(null);
    try {
      setSummary(await customerAccountService.getRewards());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load rewards balance.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refresh(); }, []);

  return (
  <div className="bg-white p-6 sm:p-8 border border-[#E7DCEB] rounded-xs shadow-xs space-y-6 animate-fadeIn">
    <div>
      <h3 className="font-serif text-xl sm:text-2xl text-[#302438]">SARINE Rewards & Referrals</h3>
      <p className="text-xs sm:text-sm text-[#6F6475] mt-1 leading-relaxed">
        Your rewards balance and referral activity will be shown here once the programme launches.
      </p>
    </div>
    <div className="p-4 border border-[#E7DCEB] rounded-xs flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-[10px] uppercase tracking-wider text-[#6F6475]">Server-recorded points balance</p>
        <p className="font-serif text-2xl text-[#563568]">{loading ? "…" : `${summary?.balancePoints ?? 0} points`}</p>
        <p className="text-[11px] text-[#6F6475]">Lifetime earned: {summary?.lifetimeEarned ?? 0} · Redeemed: {summary?.lifetimeRedeemed ?? 0}</p>
      </div>
      <button type="button" onClick={() => void refresh()} disabled={loading} className="min-h-[40px] px-3 border border-[#E7DCEB] text-[#563568] text-xs rounded-xs flex items-center gap-2 disabled:opacity-50"><RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Refresh</button>
    </div>
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    <div className="p-5 bg-[#FAF5FC] border border-[#B69ACF]/40 rounded-xs flex items-start gap-3">
      <Sparkles size={18} className="text-[#563568] shrink-0 mt-0.5" />
      <div className="space-y-1">
        <h4 className="text-sm font-semibold text-[#302438]">Rewards programme is being prepared</h4>
        <p className="text-xs text-[#6F6475] leading-relaxed">
          SARINE is building a secure points ledger. No points are currently being earned or promised, and no reward value will be displayed until the programme rules are approved and active.
        </p>
      </div>
    </div>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div className="p-5 border border-[#E7DCEB] rounded-xs space-y-2">
        <div className="w-9 h-9 rounded-full bg-[#FAF5FC] flex items-center justify-center text-[#563568]"><Gift size={17} /></div>
        <h4 className="text-sm font-semibold text-[#302438]">Reward points</h4>
        <p className="text-xs text-[#6F6475] leading-relaxed">Eligible purchases, returns and point adjustments will be recorded transparently in your account ledger after launch.</p>
      </div>
      <div className="p-5 border border-[#E7DCEB] rounded-xs space-y-2">
        <div className="w-9 h-9 rounded-full bg-[#FAF5FC] flex items-center justify-center text-[#563568]"><Users size={17} /></div>
        <h4 className="text-sm font-semibold text-[#302438]">Refer & Earn</h4>
        <p className="text-xs text-[#6F6475] leading-relaxed">Your personal referral link and qualifying reward details will appear here when referral tracking and fraud checks are enabled.</p>
      </div>
    </div>
    <div className="p-4 border border-[#E7DCEB] rounded-xs text-xs text-[#6F6475] flex items-start gap-2">
      <Info size={15} className="text-[#563568] shrink-0 mt-0.5" />
      Reward amounts, earning conditions, expiry and redemption limits will be published before activation. Birthday rewards are not part of the SARINE programme.
    </div>
  </div>
  );
};
