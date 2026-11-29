import React from "react";
import { Gift, Users, Info, Sparkles } from "lucide-react";

export const RewardsEarnSection: React.FC<{ userId?: string; userEmail?: string | null }> = () => (
  <div className="bg-white p-6 sm:p-8 border border-[#E7DCEB] rounded-xs shadow-xs space-y-6 animate-fadeIn">
    <div>
      <h3 className="font-serif text-xl sm:text-2xl text-[#302438]">SARINE Rewards & Referrals</h3>
      <p className="text-xs sm:text-sm text-[#6F6475] mt-1 leading-relaxed">
        Your rewards balance and referral activity will be shown here once the programme launches.
      </p>
    </div>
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
