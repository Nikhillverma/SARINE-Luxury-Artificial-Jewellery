import React from "react";
import { Info, ShieldCheck, TicketPercent } from "lucide-react";

export const RewardsRedeemSection: React.FC = () => (
  <div className="bg-white p-6 sm:p-8 border border-[#E7DCEB] rounded-xs shadow-xs space-y-6 animate-fadeIn">
    <div>
      <h3 className="font-serif text-xl sm:text-2xl text-[#302438]">Redeem Rewards & Vouchers</h3>
      <p className="text-xs sm:text-sm text-[#6F6475] mt-1 leading-relaxed">
        Your available points and personal vouchers will be managed securely through your SARINE account.
      </p>
    </div>
    <div className="p-5 bg-[#FAF5FC] border border-[#B69ACF]/40 rounded-xs flex items-start gap-3">
      <TicketPercent size={19} className="text-[#563568] shrink-0 mt-0.5" />
      <div className="space-y-1">
        <h4 className="text-sm font-semibold text-[#302438]">Personal voucher wallet is being prepared</h4>
        <p className="text-xs text-[#6F6475] leading-relaxed">
          When vouchers are issued to your account, their code, discount, minimum order, expiry and status will be shown here. Existing public promotional coupons remain separate.
        </p>
      </div>
    </div>
    <div className="p-5 border border-[#E7DCEB] rounded-xs flex items-start gap-3">
      <ShieldCheck size={18} className="text-[#563568] shrink-0 mt-0.5" />
      <div className="space-y-1">
        <h4 className="text-sm font-semibold text-[#302438]">Secure points redemption</h4>
        <p className="text-xs text-[#6F6475] leading-relaxed">
          Points will only be redeemable after SARINE publishes the conversion rate and checkout limits. No fixed point-to-rupee value or discount is active at this stage.
        </p>
      </div>
    </div>
    <p className="text-xs text-[#6F6475] flex items-start gap-2">
      <Info size={14} className="text-[#563568] shrink-0 mt-0.5" />
      When personal voucher and points redemption are enabled, checkout will validate them on the server. Browser-side balances or discount amounts will never be trusted.
    </p>
  </div>
);
