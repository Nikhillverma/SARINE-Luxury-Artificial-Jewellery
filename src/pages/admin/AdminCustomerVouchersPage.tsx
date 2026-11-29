import React, { useCallback, useEffect, useState } from "react";
import { AdminLayout } from "../../components/admin/AdminLayout";

interface PersonalVoucher {
  id: string;
  customerEmail: string;
  code: string;
  sourceType: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  minOrder: number;
  maxDiscount: number | null;
  expiresAt: string | null;
  status: string;
}

const API_BASE = (import.meta.env.VITE_HOSTINGER_API_BASE_URL || (import.meta.env.DEV ? "/api" : "https://lavender-goldfish-844589.hostingersite.com/api")).replace(/\/+$/, "");

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}/admin/marketing/personal-vouchers${path}`, {
    ...options, credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Personal voucher request failed.");
  return data as T;
}

export const AdminCustomerVouchersPage: React.FC = () => {
  const [vouchers, setVouchers] = useState<PersonalVoucher[]>([]);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<"percentage" | "fixed">("percentage");
  const [discountValue, setDiscountValue] = useState("10");
  const [minOrder, setMinOrder] = useState("0");
  const [maxDiscount, setMaxDiscount] = useState("250");
  const [expiresAt, setExpiresAt] = useState("");
  const [filterEmail, setFilterEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = filterEmail.trim() ? `?email=${encodeURIComponent(filterEmail.trim())}` : "";
      const result = await request<{ vouchers: PersonalVoucher[] }>(query);
      setVouchers(result.vouchers);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load personal vouchers.");
    } finally { setLoading(false); }
  }, [filterEmail]);

  useEffect(() => { void load(); }, [load]);

  const issue = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true); setError(""); setSuccess("");
    try {
      await request("", {
        method: "POST",
        body: JSON.stringify({
          customerEmail: email, code, sourceType: "admin", discountType,
          discountValue: Number(discountValue), minOrder: Number(minOrder),
          maxDiscount: discountType === "percentage" && maxDiscount !== "" ? Number(maxDiscount) : null,
          expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59`).toISOString() : null
        })
      });
      setSuccess(`Personal voucher ${code.trim().toUpperCase()} issued to ${email.trim().toLowerCase()}.`);
      setEmail(""); setCode(""); setExpiresAt("");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to issue voucher.");
    } finally { setSaving(false); }
  };

  const revoke = async (voucher: PersonalVoucher) => {
    if (!window.confirm(`Revoke unused voucher ${voucher.code}?`)) return;
    setError(""); setSuccess("");
    try {
      await request(`/${encodeURIComponent(voucher.id)}/revoke`, { method: "PATCH" });
      setSuccess(`Voucher ${voucher.code} revoked.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to revoke voucher.");
    }
  };

  return (
    <AdminLayout>
      <div className="max-w-6xl mx-auto space-y-6">
        <header>
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#80609A] font-semibold">Customer experience</p>
          <h1 className="font-serif text-2xl sm:text-3xl text-[#302438]">Personal Vouchers</h1>
          <p className="text-xs text-[#6F6475] mt-1">Issue a private discount code to one existing customer account. These codes are not public promotional coupons.</p>
        </header>

        {error && <p role="alert" className="p-3 border border-red-200 text-red-700 bg-red-50 text-xs">{error}</p>}
        {success && <p role="status" className="p-3 border border-emerald-200 text-emerald-800 bg-emerald-50 text-xs">{success}</p>}

        <section className="bg-white border border-[#E7DCEB] p-5 space-y-4">
          <h2 className="font-serif text-lg text-[#302438]">Issue a customer voucher</h2>
          <form onSubmit={issue} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1 text-[#5D5068]">Customer account email
              <input required type="email" value={email} onChange={e => setEmail(e.target.value)} className="w-full border border-[#D9C9E1] p-2.5 text-sm" placeholder="customer@example.com" />
            </label>
            <label className="space-y-1 text-[#5D5068]">Unique voucher code
              <input required minLength={3} maxLength={40} value={code} onChange={e => setCode(e.target.value.toUpperCase())} className="w-full border border-[#D9C9E1] p-2.5 text-sm font-mono uppercase" placeholder="SARINE-VIP20" />
            </label>
            <label className="space-y-1 text-[#5D5068]">Discount type
              <select value={discountType} onChange={e => setDiscountType(e.target.value as "percentage" | "fixed")} className="w-full border border-[#D9C9E1] p-2.5 text-sm">
                <option value="percentage">Percentage</option><option value="fixed">Fixed amount (₹)</option>
              </select>
            </label>
            <label className="space-y-1 text-[#5D5068]">{discountType === "percentage" ? "Discount (%)" : "Discount (₹)"}
              <input required type="number" min="1" max={discountType === "percentage" ? 100 : 1000000} value={discountValue} onChange={e => setDiscountValue(e.target.value)} className="w-full border border-[#D9C9E1] p-2.5 text-sm" />
            </label>
            <label className="space-y-1 text-[#5D5068]">Minimum order (₹)
              <input required type="number" min="0" max="1000000" value={minOrder} onChange={e => setMinOrder(e.target.value)} className="w-full border border-[#D9C9E1] p-2.5 text-sm" />
            </label>
            {discountType === "percentage" && <label className="space-y-1 text-[#5D5068]">Maximum discount cap (₹)
              <input type="number" min="1" max="1000000" value={maxDiscount} onChange={e => setMaxDiscount(e.target.value)} className="w-full border border-[#D9C9E1] p-2.5 text-sm" />
            </label>}
            <label className="space-y-1 text-[#5D5068]">Expiry date (optional)
              <input type="date" value={expiresAt} onChange={e => setExpiresAt(e.target.value)} className="w-full border border-[#D9C9E1] p-2.5 text-sm" />
            </label>
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <button disabled={saving} className="min-h-[42px] px-5 bg-[#563568] text-white text-xs font-semibold disabled:opacity-50">{saving ? "Issuing…" : "Issue Personal Voucher"}</button>
            </div>
          </form>
          <p className="text-[11px] text-[#796C80]">Only active customer accounts can receive vouchers. The customer must be signed in to use their personal voucher at checkout. An empty expiry means no expiry date.</p>
        </section>

        <section className="bg-white border border-[#E7DCEB] p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><h2 className="font-serif text-lg text-[#302438]">Issued vouchers</h2><p className="text-[11px] text-[#796C80]">Latest 200 records, or filter by customer email</p></div>
            <form onSubmit={e => { e.preventDefault(); void load(); }} className="flex gap-2">
              <input type="email" value={filterEmail} onChange={e => setFilterEmail(e.target.value)} placeholder="Filter customer email" className="border border-[#D9C9E1] px-3 py-2 text-xs" />
              <button className="px-3 py-2 border border-[#D9C9E1] text-xs">Filter</button>
            </form>
          </div>
          {loading ? <p className="py-8 text-center text-xs text-[#796C80]">Loading vouchers…</p> : vouchers.length === 0 ? <p className="py-8 text-center text-xs text-[#796C80]">No personal vouchers found.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead><tr className="border-b border-[#E7DCEB] text-[#796C80]"><th className="p-2">Code</th><th className="p-2">Customer</th><th className="p-2">Discount</th><th className="p-2">Minimum</th><th className="p-2">Expiry</th><th className="p-2">Status</th><th className="p-2">Action</th></tr></thead>
                <tbody>{vouchers.map(v => <tr key={v.id} className="border-b border-[#F2EAF5]">
                  <td className="p-2 font-mono font-semibold">{v.code}</td><td className="p-2">{v.customerEmail}</td>
                  <td className="p-2">{v.discountType === "percentage" ? `${v.discountValue}%` : `₹${v.discountValue}`}{v.maxDiscount ? ` (cap ₹${v.maxDiscount})` : ""}</td>
                  <td className="p-2">₹{v.minOrder}</td><td className="p-2">{v.expiresAt ? new Date(v.expiresAt).toLocaleDateString("en-IN") : "No expiry"}</td>
                  <td className="p-2 capitalize">{v.status}</td><td className="p-2">{v.status === "available" && <button onClick={() => void revoke(v)} className="text-red-700 underline">Revoke</button>}</td>
                </tr>)}</tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AdminLayout>
  );
};
