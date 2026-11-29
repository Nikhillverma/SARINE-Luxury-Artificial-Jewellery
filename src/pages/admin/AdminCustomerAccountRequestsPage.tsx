import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldCheck, CheckCircle2 } from "lucide-react";
import { AdminLayout } from "../../components/admin/AdminLayout";
import { adminCustomerAccountRequestsService, type AdminAccountDeletionRequest } from "../../services/customerAccountSettingsService";

const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";

export const AdminCustomerAccountRequestsPage: React.FC = () => {
  const [requests, setRequests] = useState<AdminAccountDeletionRequest[]>([]);
  const [status, setStatus] = useState("open");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setRequests(await adminCustomerAccountRequestsService.list(status)); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to load account requests."); }
    finally { setLoading(false); }
  }, [status]);
  useEffect(() => { void load(); }, [load]);

  const update = async (request: AdminAccountDeletionRequest, nextStatus: string) => {
    setBusy(request.id); setError(""); setNotice("");
    try {
      await adminCustomerAccountRequestsService.update(request.id, nextStatus, notes[request.id] ?? request.adminNotes);
      setNotice("Account request updated."); await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to update request."); }
    finally { setBusy(""); }
  };

  return <AdminLayout><main className="mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
    <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs uppercase tracking-[0.18em] text-[#806F88]">Customer privacy</p><h1 className="mt-1 font-serif text-3xl text-[#2B1A33]">Account Deletion Requests</h1><p className="mt-2 text-sm text-[#6B5E70]">Review and manage customer requests. No customer data is deleted automatically by this queue.</p></div><button type="button" onClick={() => void load()} className="inline-flex min-h-10 items-center gap-2 border border-[#DCCCE5] px-4 text-xs text-[#563568] hover:bg-[#F7F0FA]"><RefreshCw size={14}/>Refresh</button></div>
    <div className="mt-5 flex flex-wrap gap-2"><select value={status} onChange={event => setStatus(event.target.value)} className="min-h-10 border border-[#DCCCE5] bg-white px-3 text-sm text-[#2B1A33]"><option value="open">Open requests</option><option value="pending">Pending</option><option value="under_review">Under review</option><option value="completed">Completed</option><option value="rejected">Rejected</option><option value="all">All requests</option></select></div>
    {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}{notice && <p role="status" className="mt-4 text-sm text-emerald-700">{notice}</p>}
    {loading ? <p className="mt-8 text-sm text-[#6B5E70]">Loading requests…</p> : requests.length ? <div className="mt-5 space-y-4">{requests.map(request => <article key={request.id} className="border border-[#E9E0EC] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-medium text-[#2B1A33]">{request.customerName || "Customer"}</h2><p className="mt-1 text-xs text-[#6B5E70]">{request.customerEmail} {request.customerPhone ? "· " + request.customerPhone : ""}</p><p className="mt-1 text-[11px] text-[#806F88]">Submitted {dateLabel(request.createdAt)}</p></div><span className="rounded-full bg-[#F7F0FA] px-3 py-1 text-xs text-[#563568]">{request.status.replace(/_/g, " ")}</span></div>
      <p className="mt-4 whitespace-pre-wrap text-sm text-[#594B60]">{request.reason || "No reason supplied."}</p>
      <label className="mt-4 block text-xs text-[#6B5E70]">Admin notes<textarea rows={2} value={notes[request.id] ?? request.adminNotes} onChange={event => setNotes(current => ({...current, [request.id]: event.target.value}))} className="mt-1 w-full border border-[#DCCCE5] p-3 text-sm text-[#2B1A33]"/></label>
      {request.status === "pending" || request.status === "under_review" ? <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy === request.id} onClick={() => void update(request, "under_review")} className="min-h-9 border border-[#DCCCE5] px-3 text-xs text-[#563568] hover:bg-[#F7F0FA]">Mark under review</button><button type="button" disabled={busy === request.id} onClick={() => void update(request, "completed")} className="inline-flex min-h-9 items-center gap-2 bg-[#563568] px-3 text-xs text-white hover:bg-[#6A4A7B]"><CheckCircle2 size={14}/>Mark completed</button><button type="button" disabled={busy === request.id} onClick={() => void update(request, "rejected")} className="min-h-9 border border-[#DCCCE5] px-3 text-xs text-[#563568] hover:bg-[#F7F0FA]">Reject</button></div> : null}
    </article>)}</div> : <div className="mt-8 border border-dashed border-[#DCCCE5] bg-white p-10 text-center"><ShieldCheck size={26} className="mx-auto text-[#8061A0]"/><p className="mt-3 text-sm text-[#6B5E70]">No account deletion requests in this view.</p></div>}
  </main></AdminLayout>;
};
