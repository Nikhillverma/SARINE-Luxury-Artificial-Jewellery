import React, { useEffect, useMemo, useState } from "react";
import { MessageSquareText, Star, CheckCircle2, RefreshCw, Info } from "lucide-react";
import { Order } from "../../types/order";
import { customerAccountService } from "../../services/customerAccountService";

interface ReviewRecord {
  id: string;
  productId: string;
  orderId: string;
  rating: number;
  title: string;
  comment: string;
  status: string;
  adminReply: string | null;
  createdAt: string | null;
}

interface MyReviewsSectionProps {
  orders: Order[];
}

export const MyReviewsSection: React.FC<MyReviewsSectionProps> = ({ orders }) => {
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadReviews = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await customerAccountService.getReviews();
      setReviews(result.reviews as ReviewRecord[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load your reviews.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void loadReviews(); }, []);

  const eligibleItems = useMemo(() => orders
    .filter(order => order.orderStatus === "delivered" && Boolean(order.deliveredAt))
    .flatMap(order => order.lines.filter(line => Boolean(line.productId)).map(line => ({
      order,
      line,
      key: `${order.id}:${line.productId}`
    }))), [orders]);

  const submit = async (order: Order, productId: string) => {
    setSubmitting(true);
    setNotice(null);
    setError(null);
    try {
      await customerAccountService.submitReview({
        orderNumber: order.orderNumber,
        productId,
        rating,
        title: title.trim(),
        comment: comment.trim()
      });
      setNotice("Your verified-purchase review has been submitted for moderation.");
      setActiveKey(null);
      setTitle("");
      setComment("");
      setRating(5);
      await loadReviews();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit your review.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-white p-6 sm:p-8 border border-[#E7DCEB] rounded-xs shadow-xs space-y-6 animate-fadeIn">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-xl sm:text-2xl text-[#302438]">My Product Reviews</h3>
          <p className="text-xs sm:text-sm text-[#6F6475] mt-1">Reviews are available only for products in orders confirmed delivered to your account.</p>
        </div>
        <button type="button" onClick={() => void loadReviews()} disabled={loading} className="min-h-[44px] px-3 border border-[#E7DCEB] text-[#563568] text-xs flex items-center gap-2 rounded-xs disabled:opacity-50">
          <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh
        </button>
      </div>

      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      {notice && <p role="status" className="text-xs text-emerald-700">{notice}</p>}

      <div className="space-y-3">
        <h4 className="font-serif text-base text-[#302438]">Your submitted reviews</h4>
        {loading ? <p className="text-xs text-[#6F6475]">Loading reviews…</p> : reviews.length === 0 ? (
          <p className="p-5 bg-[#FAF5FC] text-xs text-[#6F6475] rounded-xs">You have not submitted a review yet.</p>
        ) : reviews.map(review => (
          <article key={review.id} className="p-4 border border-[#E7DCEB] rounded-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h5 className="font-medium text-sm text-[#302438]">{review.title}</h5>
              <span className="text-[10px] uppercase tracking-wide px-2 py-1 bg-[#FAF5FC] text-[#563568]">{review.status}</span>
            </div>
            <p className="text-xs text-[#6F6475]">{review.comment}</p>
            <div className="flex items-center gap-1 text-[#563568]">{Array.from({ length: review.rating }, (_, index) => <Star key={index} size={12} fill="currentColor" />)}<span className="ml-2 text-[10px] text-[#6F6475]">Verified purchase</span></div>
            {review.adminReply && <p className="text-xs p-3 bg-[#FAF5FC] rounded-xs"><strong>SARINE reply:</strong> {review.adminReply}</p>}
          </article>
        ))}
      </div>

      <div className="space-y-3">
        <h4 className="font-serif text-base text-[#302438]">Products eligible for review</h4>
        {eligibleItems.length === 0 ? (
          <div className="p-6 border border-dashed border-[#D9C9E1] rounded-xs text-center">
            <MessageSquareText size={22} className="mx-auto text-[#563568] mb-2" />
            <p className="text-sm text-[#302438]">No delivered purchases eligible for review yet.</p>
            <p className="text-xs text-[#6F6475] mt-1">Once an order is marked delivered, its products will appear here.</p>
          </div>
        ) : eligibleItems.map(({ order, line, key }) => {
          const existing = reviews.find(review => review.orderId === order.id && review.productId === line.productId);
          const isActive = activeKey === key;
          return (
            <article key={key} className="p-4 border border-[#E7DCEB] rounded-xs space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#302438] truncate">{line.name}</p>
                  <p className="text-[11px] text-[#6F6475]">Order {order.orderNumber}</p>
                </div>
                {existing ? (
                  <span className="text-xs text-emerald-700 flex items-center gap-1"><CheckCircle2 size={13} /> Submitted</span>
                ) : (
                  <button type="button" onClick={() => { setActiveKey(isActive ? null : key); setError(null); }} className="min-h-[40px] px-4 bg-[#563568] text-white text-xs rounded-xs">{isActive ? "Close" : "Write review"}</button>
                )}
              </div>
              {isActive && !existing && (
                <div className="pt-3 border-t border-[#E7DCEB] space-y-3">
                  <label className="block text-xs text-[#302438]">Your rating
                    <select value={rating} onChange={event => setRating(Number(event.target.value))} className="block mt-1 w-full min-h-[44px] border border-[#D9C9E1] rounded-xs px-3 bg-white">
                      {[5,4,3,2,1].map(value => <option key={value} value={value}>{value} / 5 stars</option>)}
                    </select>
                  </label>
                  <label className="block text-xs text-[#302438]">Review title
                    <input value={title} onChange={event => setTitle(event.target.value)} maxLength={160} minLength={3} className="block mt-1 w-full min-h-[44px] border border-[#D9C9E1] rounded-xs px-3" />
                  </label>
                  <label className="block text-xs text-[#302438]">Your experience
                    <textarea value={comment} onChange={event => setComment(event.target.value)} minLength={10} maxLength={4000} rows={4} className="block mt-1 w-full border border-[#D9C9E1] rounded-xs p-3" />
                  </label>
                  <button type="button" disabled={submitting || title.trim().length < 3 || comment.trim().length < 10} onClick={() => void submit(order, line.productId)} className="min-h-[44px] px-5 bg-[#563568] text-white text-xs rounded-xs disabled:opacity-50">{submitting ? "Submitting…" : "Submit verified review"}</button>
                </div>
              )}
            </article>
          );
        })}
      </div>
      <p className="text-[11px] text-[#6F6475] flex items-start gap-2"><Info size={13} className="shrink-0 mt-0.5" /> Every review is checked against your delivered order by the server and submitted as pending until approved.</p>
    </section>
  );
};
