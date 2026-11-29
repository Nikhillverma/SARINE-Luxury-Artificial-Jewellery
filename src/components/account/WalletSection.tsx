import React from "react";
import { Wallet, Info, ShieldCheck } from "lucide-react";

export const WalletSection: React.FC<{ userEmail?: string | null }> = () => (
  <section className="bg-white p-6 sm:p-8 border border-[#E7DCEB] rounded-xs shadow-xs space-y-6 animate-fadeIn">
    <div>
      <h3 className="font-serif text-xl sm:text-2xl text-[#302438]">SARINE Store Wallet</h3>
      <p className="text-xs sm:text-sm text-[#6F6475] mt-1">A separate wallet feature is not active yet.</p>
    </div>
    <div className="p-5 bg-[#FAF5FC] border border-[#B69ACF]/40 rounded-xs flex items-start gap-3">
      <Wallet size={20} className="text-[#563568] shrink-0 mt-0.5" />
      <div className="space-y-1">
        <h4 className="text-sm font-semibold text-[#302438]">No wallet balance or cashback is currently available</h4>
        <p className="text-xs text-[#6F6475] leading-relaxed">SARINE will display a balance only after a server-side wallet ledger and its terms are implemented. No wallet credit, instant refund credit or cash-out promise is active.</p>
      </div>
    </div>
    <div className="p-4 border border-[#E7DCEB] rounded-xs flex items-start gap-2 text-xs text-[#6F6475]">
      <ShieldCheck size={15} className="text-[#563568] shrink-0 mt-0.5" />
      Wallet balances and refunds will be shown only when verified from SARINE's backend. Your actual order refunds continue to follow the existing payment/refund process.
    </div>
    <p className="text-xs text-[#6F6475] flex items-start gap-2"><Info size={14} className="text-[#563568] shrink-0 mt-0.5" /> Rewards points and personal vouchers are managed in their own account sections.</p>
  </section>
);
