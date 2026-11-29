import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, RotateCcw, PackageCheck, Clock3 } from "lucide-react";
import { customerAuthService, type CustomerAccountOrder } from "../../services/customerAuthService";

interface ReturnRecord {
  id: number; orderNumber: string; requestType: "return" | "exchange"; reason: string; notes: string;
  status: string; resolutionNotes: string; deliveredAt: string | null; createdAt: string | null; updatedAt: string | null;
}
const label = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, letter => letter.toUpperCase());
const dateLabel = (value?: string | null) => value ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
const withinWindow = (value?: string) => Boolean(value && Date.now() <= new Date(value).getTime() + 7 * 86400000);
export const ReturnsExchangesSection: React.FC<{ orders: CustomerAccountOrder[]; onRefreshOrders: () => Promise<void> }> = ({ orders, onRefreshOrders }) => {
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<CustomerAccountOrder | null>(null);
  const [requestType, setRequestType] = useState<"return" | "exchange">("return");
  const [reason, setReason] = useState("Item arrived damaged or scratched");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const result = await customerAuthService.getReturns(); setReturns(result.returns || []); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to load return requests."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); if (!selected) return;
    setSaving(true); setError(""); setNotice("");
    try {
      const result = await customerAuthService.requestReturn(selected.orderNumber, requestType, reason, notes);
      setNotice(result.message || "Your request has been submitted.");
      setSelected(null); setNotes("");
      await Promise.all([load(), onRefreshOrders()]);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to submit your request."); }
    finally { setSaving(false); }
  };
  const activeStatuses = ["pending", "under_review", "approved", "item_received", "inspection_passed"];
  const eligible = orders.filter(order => order.orderStatus === "delivered" && withinWindow(order.deliveredAt) && !activeStatuses.includes(order.returnStatus));
  return (
    <section className="min-w-0 space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] uppercase tracking-[0.2em] text-[#8A7593]">After-sales care</p><h2 className="mt-1 font-serif text-2xl text-[#563568]">Returns & Exchanges</h2><p className="mt-1 text-sm text-[#6F6475]">Review your requests and manage eligible returns or exchanges.</p></div><button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-10 items-center gap-2 px-3 text-xs text-[#563568]"><RefreshCw size={13} className={loading ? "animate-spin" : ""}/>Refresh</button></header>
      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
      <div className="rounded-xl border border-[#EADFF0] bg-[#F7F0FA] p-4 text-xs leading-5 text-[#705E7B]"><strong className="text-[#563568]">7-Day Atelier Quality Guarantee</strong><br/>Return and exchange requests can be submitted within 7 days after delivery, subject to SARINE's published return policy and item eligibility. A request is not a refund confirmation.</div>
      <div className="space-y-3"><h3 className="font-serif text-lg text-[#302438]">Eligible orders</h3>{eligible.length ? eligible.map(order => <article key={order.orderNumber} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EADFF0] bg-white p-4"><div><p className="text-xs font-semibold text-[#563568]">{order.orderNumber}</p><p className="mt-1 text-xs text-[#705E7B]">Delivered {dateLabel(order.deliveredAt)} · {order.lines.length} item line(s)</p></div><button type="button" onClick={() => { setSelected(order); setRequestType("return"); setReason("Item arrived damaged or scratched"); setNotes(""); }} className="min-h-10 rounded-lg bg-[#563568] px-4 text-xs text-white hover:bg-[#6A4A7B]">Request return / exchange</button></article>) : <div className="rounded-xl border border-dashed border-[#D9C9E1] bg-white p-6 text-center"><PackageCheck size={24} className="mx-auto text-[#8061A0]"/><p className="mt-2 text-sm text-[#302438]">No orders are currently eligible.</p><p className="mt-1 text-[11px] text-[#806F88]">Eligible delivered orders will appear here during the 7-day request window.</p></div>}</div>
      <div className="space-y-3"><h3 className="font-serif text-lg text-[#302438]">Request history</h3>{loading ? <p className="rounded-xl bg-white p-6 text-center text-xs text-[#806F88]">Loading return history…</p> : returns.length ? returns.map(item => <article key={item.id} className="rounded-2xl border border-[#EADFF0] bg-white p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs font-semibold text-[#563568]">{item.orderNumber} · {label(item.requestType)}</p><p className="mt-1 text-xs text-[#302438]">{item.reason}</p><p className="mt-1 text-[10px] text-[#806F88]">Submitted {dateLabel(item.createdAt)}</p></div><span className="rounded-full bg-[#F4EDF8] px-2.5 py-1 text-[10px] text-[#563568]">{label(item.status)}</span></div>{item.notes && <p className="mt-3 whitespace-pre-wrap text-xs text-[#705E7B]">{item.notes}</p>}{item.resolutionNotes && <div className="mt-3 rounded-lg bg-[#F7F0FA] p-3 text-xs text-[#705E7B]"><strong className="text-[#563568]">SARINE update:</strong> {item.resolutionNotes}</div>}</article>) : <p className="rounded-xl border border-dashed border-[#D9C9E1] bg-white p-6 text-center text-xs text-[#806F88]">You haven't submitted a return or exchange request yet.</p>}</div>
      {selected && <div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#201026]/40 p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null); }}><form onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="returns-dialog-title" className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 sm:p-7 shadow-2xl"><div><p className="text-[10px] uppercase tracking-wider text-[#8E769E]">{selected.orderNumber}</p><h3 id="returns-dialog-title" className="font-serif text-xl text-[#563568]">Start a return or exchange</h3><p className="mt-1 text-xs text-[#705E7B]">Delivered {dateLabel(selected.deliveredAt)}.</p></div><label className="block text-xs text-[#705E7B]">Request type<select value={requestType} onChange={event => setRequestType(event.target.value as "return" | "exchange")} className="mt-1.5 min-h-11 w-full rounded-lg border border-[#E7DCEB] bg-white px-3 text-sm"><option value="return">Return</option><option value="exchange">Exchange</option></select></label><label className="block text-xs text-[#705E7B]">Reason<select value={reason} onChange={event => setReason(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-[#E7DCEB] bg-white px-3 text-sm"><option>Item arrived damaged or scratched</option><option>Wrong item received</option><option>Item differs from description</option><option>Quality concern</option><option>Other</option></select></label><label className="block text-xs text-[#705E7B]">Additional details<textarea value={notes} onChange={event => setNotes(event.target.value)} maxLength={2000} rows={3} className="mt-1.5 w-full rounded-lg border border-[#E7DCEB] p-3 text-sm"/></label><div className="flex gap-2"><button type="button" onClick={() => setSelected(null)} className="min-h-11 flex-1 rounded-lg border border-[#D9C9E1] text-xs text-[#563568]">Cancel</button><button disabled={saving} className="min-h-11 flex-1 rounded-lg bg-[#563568] text-xs text-white disabled:opacity-50">{saving ? "Submitting…" : "Submit request"}</button></div></form></div>}
    </section>
  );
};
