import React, { useEffect, useState } from "react";
import { TicketPercent, Info, RefreshCw } from "lucide-react";
import { customerAccountService } from "../../services/customerAccountService";

interface CustomerVoucher {
  id: string;
  code: string;
  source: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  minimumOrder: number;
  maximumDiscount: number | null;
  startsAt: string | null;
  expiresAt: string | null;
  status: string;
  redeemedOrderNumber: string | null;
}

const formatDiscount = (voucher: CustomerVoucher) =>
  voucher.discountType === "percentage"
    ? `${voucher.discountValue}% off`
    : `₹${voucher.discountValue} off`;

const formatDate = (value: string | null) =>
  value ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value)) : "No expiry set";

export const VoucherWalletSection: React.FC = () => {
  const [vouchers, setVouchers] = useState<CustomerVoucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadVouchers = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await customerAccountService.getVouchers();
      setVouchers(result.vouchers);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load your vouchers.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadVouchers(); }, []);

  return (
    <section className="bg-white p-6 sm:p-8 border border-[#E7DCEB] rounded-xs shadow-xs space-y-6 animate-fadeIn">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-xl sm:text-2xl text-[#302438]">My Vouchers</h3>
          <p className="text-xs sm:text-sm text-[#6F6475] mt-1">Personal vouchers issued to your SARINE account.</p>
        </div>
        <button type="button" onClick={() => void loadVouchers()} disabled={loading} className="min-h-[44px] px-3 border border-[#E7DCEB] text-[#563568] text-xs flex items-center gap-2 rounded-xs disabled:opacity-50">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}

      {loading ? (
        <p className="text-sm text-[#6F6475] py-8 text-center">Loading your vouchers…</p>
      ) : vouchers.length === 0 ? (
        <div className="p-8 text-center border border-dashed border-[#D9C9E1] rounded-xs space-y-3">
          <div className="w-12 h-12 mx-auto rounded-full bg-[#FAF5FC] flex items-center justify-center text-[#563568]"><TicketPercent size={21} /></div>
          <h4 className="font-serif text-base text-[#302438]">No personal vouchers yet</h4>
          <p className="max-w-md mx-auto text-xs text-[#6F6475]">Vouchers assigned to your account will appear here with their discount, minimum order, expiry and redemption status. Public promotional codes are separate.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {vouchers.map(voucher => (
            <article key={voucher.id} className="border border-[#E7DCEB] rounded-xs p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-serif text-xl text-[#563568]">{formatDiscount(voucher)}</p>
                  <p className="font-mono text-xs tracking-wider text-[#302438] mt-1">{voucher.code}</p>
                </div>
                <span className="text-[10px] uppercase tracking-wide px-2 py-1 bg-[#FAF5FC] text-[#563568] border border-[#E7DCEB]">{voucher.status}</span>
              </div>
              <div className="text-xs text-[#6F6475] space-y-1">
                <p>Minimum order: ₹{voucher.minimumOrder}</p>
                {voucher.maximumDiscount !== null && <p>Maximum discount: ₹{voucher.maximumDiscount}</p>}
                <p>Valid until: {formatDate(voucher.expiresAt)}</p>
                {voucher.redeemedOrderNumber && <p>Used on order: {voucher.redeemedOrderNumber}</p>}
              </div>
              <button type="button" onClick={() => navigator.clipboard.writeText(voucher.code)} className="min-h-[40px] px-4 border border-[#563568]/30 text-[#563568] text-xs rounded-xs">Copy code</button>
            </article>
          ))}
        </div>
      )}
      <p className="text-[11px] text-[#6F6475] flex items-start gap-2"><Info size={13} className="shrink-0 mt-0.5" /> Personal voucher redemption is not active yet. Existing public promotional coupon codes remain separate until checkout integration is completed.</p>
    </section>
  );
};
