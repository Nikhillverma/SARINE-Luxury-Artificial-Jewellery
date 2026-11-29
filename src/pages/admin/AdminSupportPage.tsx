import React, { useCallback, useEffect, useState } from "react";
import { AdminLayout } from "../../components/admin/AdminLayout";
import { hostingerAdminSupportService } from "../../services/hostinger/hostingerAdminSupportService";
import type { SupportStatus, SupportTicket } from "../../services/customerSupportService";
import { Headset, RefreshCw, Search, Send } from "lucide-react";

const statuses: SupportStatus[] = ["open", "in_progress", "waiting_customer", "resolved", "closed"];
const label = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, letter => letter.toUpperCase());
const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";
type AdminTicket = SupportTicket & { customer?: { name: string; email: string; phone: string } };
export const AdminSupportPage: React.FC = () => {
  const [tickets, setTickets] = useState<AdminTicket[]>([]);
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);
  const [replies, setReplies] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const result = await hostingerAdminSupportService.getTickets(status, search); setTickets(result.tickets || []); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to load support tickets."); }
    finally { setLoading(false); }
  }, [status, search]);
  useEffect(() => { void load(); }, [load]);
  const update = async (ticket: AdminTicket, nextStatus: SupportStatus) => {
    setSaving(ticket.id); setError(""); setNotice("");
    try { await hostingerAdminSupportService.updateStatus(ticket.id, nextStatus); setNotice(ticket.ticketNumber + " updated."); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to update ticket."); }
    finally { setSaving(null); }
  };
  const reply = async (ticket: AdminTicket) => {
    const message = (replies[ticket.id] || "").trim(); if (!message) return;
    setSaving(ticket.id); setError(""); setNotice("");
    try { await hostingerAdminSupportService.reply(ticket.id, message); setReplies(old => ({ ...old, [ticket.id]: "" })); setNotice("Reply sent to " + ticket.ticketNumber + "."); await load(); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to send reply."); }
    finally { setSaving(null); }
  };
  return <AdminLayout><main className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
    <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#80609A]">Customer experience</p><h1 className="font-serif text-2xl text-[#302438] sm:text-3xl">Customer Support</h1><p className="mt-1 text-xs text-[#6F6475]">Review customer requests, reply to conversations and manage ticket status.</p></div><button type="button" onClick={() => void load()} disabled={loading} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#D9C9E1] px-3 text-xs text-[#563568]"><RefreshCw size={13} className={loading ? "animate-spin" : ""}/>Refresh</button></header>
    <div className="grid gap-3 sm:grid-cols-[1fr_220px]"><label className="relative"><Search size={14} className="absolute left-3 top-3.5 text-[#8E769E]"/><input value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => { if (event.key === "Enter") void load(); }} placeholder="Search ticket, customer, order…" className="min-h-11 w-full rounded-lg border border-[#E7DCEB] bg-white pl-9 pr-3 text-xs text-[#302438]"/></label><select value={status} onChange={event => setStatus(event.target.value)} className="min-h-11 rounded-lg border border-[#E7DCEB] bg-white px-3 text-xs text-[#302438]"><option value="all">All tickets</option>{statuses.map(item => <option key={item} value={item}>{label(item)}</option>)}</select></div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}{notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</p>}
    {loading ? <div className="rounded-xl border border-[#E7DCEB] bg-white p-10 text-center text-xs text-[#806F88]">Loading support queue…</div> : tickets.length ? <div className="space-y-3">{tickets.map(ticket => <article key={ticket.id} className="space-y-4 rounded-2xl border border-[#E7DCEB] bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] uppercase tracking-wider text-[#8E769E]">{ticket.ticketNumber}{ticket.orderNumber ? " · " + ticket.orderNumber : ""}</p><h2 className="mt-1 font-serif text-lg text-[#302438]">{ticket.subject}</h2><p className="mt-1 text-xs text-[#705E7B]">{ticket.customer?.name || "Customer"} · {ticket.customer?.email || ""} · {ticket.category}</p><p className="mt-1 text-[10px] text-[#8E769E]">Created {dateLabel(ticket.createdAt)} · Updated {dateLabel(ticket.updatedAt)}</p></div><select value={ticket.status} disabled={saving === ticket.id} onChange={event => void update(ticket, event.target.value as SupportStatus)} className="min-h-10 rounded-lg border border-[#E7DCEB] bg-white px-3 text-xs text-[#563568]">{statuses.map(item => <option key={item} value={item}>{label(item)}</option>)}</select></div>
      <div className="space-y-2 border-t border-[#F0E8F3] pt-3">{ticket.messages.map(message => <div key={message.id} className={"max-w-[92%] rounded-xl p-3 " + (message.senderType === "admin" ? "ml-auto bg-[#F7F0FA]" : "mr-auto bg-[#FBF8FC]")}><p className="mb-1 text-[9px] uppercase tracking-wider text-[#8E769E]">{message.senderType === "admin" ? "SARINE team" : "Customer"} · {dateLabel(message.createdAt)}</p><p className="whitespace-pre-wrap text-xs leading-5 text-[#302438]">{message.message}</p></div>)}</div>
      {!["resolved", "closed"].includes(ticket.status) && <div className="flex flex-col gap-2 border-t border-[#F0E8F3] pt-3 sm:flex-row"><textarea rows={2} maxLength={3000} value={replies[ticket.id] || ""} onChange={event => setReplies(old => ({ ...old, [ticket.id]: event.target.value }))} placeholder="Write a response to the customer…" className="min-w-0 flex-1 rounded-lg border border-[#E7DCEB] p-3 text-xs text-[#302438]"/><button type="button" disabled={saving === ticket.id || !(replies[ticket.id] || "").trim()} onClick={() => void reply(ticket)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-[#563568] px-4 text-xs text-white disabled:opacity-50"><Send size={13}/>Send reply</button></div>}
    </article>)}</div> : <div className="rounded-xl border border-dashed border-[#D9C9E1] bg-white p-10 text-center"><Headset size={25} className="mx-auto text-[#8061A0]"/><h2 className="mt-3 font-serif text-lg text-[#302438]">No support tickets found</h2><p className="mt-1 text-xs text-[#806F88]">Customer requests will appear here.</p></div>}
  </main></AdminLayout>;
};
