import React, { useEffect, useState } from "react";
import { AdminLayout } from "../../components/admin/AdminLayout";
import { CheckCircle2, XCircle, RefreshCw, MessageSquareText } from "lucide-react";

interface AdminReview {
  id: string;
  productId: string;
  productName: string;
  orderNumber: string | null;
  customerName: string;
  customerEmail: string;
  rating: number;
  title: string;
  comment: string;
  status: "pending" | "approved" | "rejected";
  adminReply: string;
  createdAt: string;
}

const API_BASE = (
  import.meta.env.VITE_HOSTINGER_API_BASE_URL ||
  (import.meta.env.DEV ? "/api" : "https://lavender-goldfish-844589.hostingersite.com/api")
).replace(/\/+$/, "");

async function adminReviewRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}/admin/products/reviews${path}`, {
    ...options,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Review request failed.");
  return data as T;
}

export const AdminReviewsPage: React.FC = () => {
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [status, setStatus] = useState("pending");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [replies, setReplies] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const query = status === "all" ? "" : `?status=${encodeURIComponent(status)}`;
      const result = await adminReviewRequest<{ reviews: AdminReview[] }>(query);
      setReviews(result.reviews);
      setReplies(Object.fromEntries(result.reviews.map(review => [review.id, review.adminReply || ""])));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load reviews.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, [status]);

  const moderate = async (review: AdminReview, nextStatus: "approved" | "rejected") => {
    setSavingId(review.id);
    setError(null);
    setSuccess(null);
    try {
      await adminReviewRequest(`/${encodeURIComponent(review.id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus, adminReply: replies[review.id] || "" })
      });
      setSuccess(`Review ${nextStatus}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update review.");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <AdminLayout>
      <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#80609A] font-semibold">Customer experience</p>
            <h1 className="font-serif text-2xl sm:text-3xl text-[#302438]">Product Reviews</h1>
            <p className="text-xs text-[#6F6475] mt-1">Moderate customer-submitted reviews before they appear publicly.</p>
          </div>
          <button type="button" onClick={() => void load()} disabled={loading} className="min-h-[44px] px-4 border border-[#D9C9E1] text-[#563568] text-xs rounded-xs flex items-center gap-2 disabled:opacity-50"><RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh</button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {["pending", "approved", "rejected", "all"].map(value => (
            <button key={value} type="button" onClick={() => setStatus(value)} className={`min-h-[40px] px-4 text-xs rounded-xs border ${status === value ? "bg-[#563568] text-white border-[#563568]" : "bg-white text-[#563568] border-[#D9C9E1]"}`}>{value === "all" ? "All reviews" : value[0].toUpperCase() + value.slice(1)}</button>
          ))}
        </div>

        {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
        {success && <p role="status" className="text-xs text-emerald-700">{success}</p>}

        {loading ? <p className="text-sm text-[#6F6475] py-12 text-center">Loading reviews…</p> : reviews.length === 0 ? (
          <div className="bg-white border border-dashed border-[#D9C9E1] rounded-xs p-10 text-center">
            <MessageSquareText size={26} className="mx-auto text-[#80609A] mb-3" />
            <p className="font-serif text-lg text-[#302438]">No {status === "all" ? "" : status} reviews</p>
            <p className="text-xs text-[#6F6475] mt-1">New customer reviews will appear here after submission.</p>
          </div>
        ) : reviews.map(review => (
          <article key={review.id} className="bg-white border border-[#E7DCEB] rounded-xs p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg text-[#302438]">{review.title}</h2>
                <p className="text-xs text-[#6F6475]">{review.productName} · {review.orderNumber || "Legacy order"}</p>
                <p className="text-[11px] text-[#6F6475] mt-1">{review.customerName} · {review.customerEmail}</p>
              </div>
              <span className="text-xs px-2.5 py-1 border border-[#D9C9E1] bg-[#FAF5FC] text-[#563568]">{review.rating}/5 · {review.status}</span>
            </div>
            <p className="text-sm text-[#302438] whitespace-pre-wrap">{review.comment}</p>
            <label className="block text-xs text-[#6F6475]">Reply to customer (optional)
              <textarea value={replies[review.id] || ""} onChange={event => setReplies(previous => ({ ...previous, [review.id]: event.target.value }))} maxLength={1000} rows={2} className="mt-1 block w-full border border-[#D9C9E1] rounded-xs p-3 text-sm text-[#302438]" />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={savingId === review.id || review.status === "approved"} onClick={() => void moderate(review, "approved")} className="min-h-[42px] px-4 bg-[#563568] text-white text-xs rounded-xs flex items-center gap-2 disabled:opacity-50"><CheckCircle2 size={14} /> Approve & publish</button>
              <button type="button" disabled={savingId === review.id || review.status === "rejected"} onClick={() => void moderate(review, "rejected")} className="min-h-[42px] px-4 border border-red-200 text-red-700 text-xs rounded-xs flex items-center gap-2 disabled:opacity-50"><XCircle size={14} /> Reject</button>
            </div>
          </article>
        ))}
      </div>
    </AdminLayout>
  );
};
