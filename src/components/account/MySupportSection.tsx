import React, { useCallback, useEffect, useState } from "react";
import { Headset, MessageCircle, Plus, RefreshCw, Send, Ticket } from "lucide-react";
import { customerSupportService, type SupportTicket } from "../../services/customerSupportService";
import type { CustomerAccountOrder } from "../../services/customerAuthService";

const statusLabel: Record<string, string> = {
  open: "Open", in_progress: "In progress", waiting_customer: "Awaiting your reply",
  resolved: "Resolved", closed: "Closed"
};
const statusStyle: Record<string, string> = {
  open: "bg-[#F4EDF8] text-[#563568]", in_progress: "bg-blue-50 text-blue-800",
  waiting_customer: "bg-amber-50 text-amber-800", resolved: "bg-emerald-50 text-emerald-800",
  closed: "bg-slate-100 text-slate-700"
};
const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "Date unavailable";

export const MySupportSection: React.FC<{ orders: CustomerAccountOrder[] }> = ({ orders }) => {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState("order");
  const [orderNumber, setOrderNumber] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [replies, setReplies] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const result = await customerSupportService.getTickets();
      setTickets(result.tickets || []);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to load your support requests."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError(""); setNotice("");
    try {
      await customerSupportService.createTicket({ category, subject, message, ...(orderNumber ? { orderNumber } : {}) });
      setSubject(""); setMessage(""); setOrderNumber(""); setShowForm(false);
      setNotice("Your support request has been received. You can follow its progress below.");
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to submit your request."); }
    finally { setSaving(false); }
  };
  const reply = async (ticket: SupportTicket) => {
    const text = (replies[ticket.id] || "").trim();
    if (!text) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await customerSupportService.reply(ticket.id, text);
      setReplies(previous => ({ ...previous, [ticket.id]: "" }));
      setNotice("Your reply has been added to the conversation.");
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to send your reply."); }
    finally { setSaving(false); }
  };

  return (
    <section className="min-w-0 space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-[10px] uppercase tracking-[0.2em] text-[#8A7593]">Personal assistance</p><h2 className="mt-1 font-serif text-2xl text-[#563568]">My Support</h2><p className="mt-1 text-sm text-[#6F6475]">A dedicated place to reach the SARINE team and follow every request.</p></div>
        <button type="button" onClick={() => setShowForm(value => !value)} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#563568] px-4 text-xs font-medium text-white hover:bg-[#6A4A7B]"><Plus size={15}/>{showForm ? "Close form" : "New support request"}</button>
      </header>
      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
      {showForm && <form onSubmit={submit} className="rounded-2xl border border-[#EADFF0] bg-white p-5 sm:p-6 space-y-4">
        <div><h3 className="font-serif text-lg text-[#302438]">How can we help?</h3><p className="mt-1 text-xs text-[#806F88]">Share the details and our team will respond in this ticket.</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-[#705E7B]">Topic<select value={category} onChange={event => setCategory(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-[#E7DCEB] bg-white px-3 text-sm text-[#302438]"><option value="order">Order enquiry</option><option value="delivery">Delivery & tracking</option><option value="payment">Payment</option><option value="return">Return or exchange</option><option value="product">Product information</option><option value="general">General enquiry</option><option value="other">Other</option></select></label>
          <label className="text-xs text-[#705E7B]">Related order (optional)<select value={orderNumber} onChange={event => setOrderNumber(event.target.value)} className="mt-1.5 min-h-11 w-full rounded-lg border border-[#E7DCEB] bg-white px-3 text-sm text-[#302438]"><option value="">No specific order</option>{orders.map(order => <option key={order.orderNumber} value={order.orderNumber}>{order.orderNumber}</option>)}</select></label>
        </div>
        <label className="block text-xs text-[#705E7B]">Subject<input required minLength={5} maxLength={120} value={subject} onChange={event => setSubject(event.target.value)} placeholder="Briefly describe what you need help with" className="mt-1.5 min-h-11 w-full rounded-lg border border-[#E7DCEB] px-3 text-sm text-[#302438]"/></label>
        <label className="block text-xs text-[#705E7B]">Message<textarea required minLength={10} maxLength={3000} rows={4} value={message} onChange={event => setMessage(event.target.value)} placeholder="Include any details that will help us assist you…" className="mt-1.5 w-full rounded-lg border border-[#E7DCEB] p-3 text-sm text-[#302438]"/></label>
        <div className="flex justify-end"><button disabled={saving} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#563568] px-5 text-xs font-medium text-white disabled:opacity-50"><Send size={14}/>{saving ? "Submitting…" : "Submit request"}</button></div>
      </form>}
      <div className="flex items-center justify-between"><h3 className="font-serif text-lg text-[#302438]">Your conversations</h3><button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-9 items-center gap-2 px-3 text-xs text-[#563568]"><RefreshCw size={13} className={loading ? "animate-spin" : ""}/>Refresh</button></div>
      {loading ? <div className="rounded-2xl border border-[#EADFF0] bg-white p-10 text-center text-xs text-[#806F88]">Loading your support history…</div> : tickets.length === 0 ? <div className="rounded-2xl border border-dashed border-[#D9C9E1] bg-white p-10 text-center"><Headset size={26} className="mx-auto text-[#8061A0]"/><h3 className="mt-3 font-serif text-lg text-[#302438]">We're here to help</h3><p className="mt-1 text-xs text-[#806F88]">Your support conversations will appear here when you contact us.</p></div> : <div className="space-y-3">{tickets.map(ticket => <article key={ticket.id} className="rounded-2xl border border-[#EADFF0] bg-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-[10px] uppercase tracking-wider text-[#8E769E]">{ticket.ticketNumber}{ticket.orderNumber ? " · " + ticket.orderNumber : ""}</p><h4 className="mt-1 font-medium text-[#302438]">{ticket.subject}</h4><p className="mt-1 text-[11px] text-[#806F88]">{ticket.category.replaceAll("_", " ")} · Updated {dateLabel(ticket.updatedAt)}</p></div><span className={"rounded-full px-2.5 py-1 text-[10px] " + (statusStyle[ticket.status] || statusStyle.open)}>{statusLabel[ticket.status] || ticket.status}</span></div>
        <div className="space-y-2 border-t border-[#F0E8F3] pt-3">{ticket.messages.map(item => <div key={item.id} className={"max-w-[92%] rounded-xl p-3 " + (item.senderType === "admin" ? "bg-[#F7F0FA] mr-auto" : "bg-[#FBF8FC] ml-auto")}><p className="mb-1 text-[9px] uppercase tracking-wider text-[#8E769E]">{item.senderType === "admin" ? "SARINE Support" : "You"} · {dateLabel(item.createdAt)}</p><p className="whitespace-pre-wrap text-xs leading-5 text-[#302438]">{item.message}</p></div>)}</div>
        {!["resolved", "closed"].includes(ticket.status) && <div className="flex flex-col gap-2 border-t border-[#F0E8F3] pt-3 sm:flex-row"><textarea rows={2} maxLength={3000} value={replies[ticket.id] || ""} onChange={event => setReplies(previous => ({ ...previous, [ticket.id]: event.target.value }))} placeholder="Add a reply…" className="min-w-0 flex-1 rounded-lg border border-[#E7DCEB] p-3 text-xs text-[#302438]"/><button type="button" disabled={saving || !(replies[ticket.id] || "").trim()} onClick={() => void reply(ticket)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-[#D9C9E1] px-4 text-xs text-[#563568] disabled:opacity-50"><MessageCircle size={13}/>Reply</button></div>}
      </article>)}</div>}
    </section>
  );
};
