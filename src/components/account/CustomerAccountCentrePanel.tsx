import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, Check, Copy, Heart, MessageSquareText, RefreshCw, Star, TicketPercent, Truck, Users } from "lucide-react";
import { useWishlist } from "../../context/WishlistContext";
import { customerAccountService, type CustomerNotificationRecord, type CustomerReviewRecord, type CustomerVoucherRecord } from "../../services/customerAccountService";
import type { CustomerAccountOrder } from "../../services/customerAuthService";
import type { CustomerIdentity } from "../../types/customer";

type PanelTab = "wishlist" | "tracking" | "reviews" | "rewards" | "vouchers" | "notifications";
const tabs: Array<{ id: PanelTab; label: string }> = [
  { id: "wishlist", label: "Wishlist" }, { id: "tracking", label: "Order tracking" },
  { id: "reviews", label: "My reviews" }, { id: "rewards", label: "Rewards & referrals" },
  { id: "vouchers", label: "Vouchers" }, { id: "notifications", label: "Notifications" }
];
const dateLabel = (value?: string | null) => value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";

export const CustomerAccountCentrePanel: React.FC<{ customer: CustomerIdentity; orders: CustomerAccountOrder[]; activeTab?: PanelTab; standalone?: boolean }> = ({ customer, orders, activeTab = "wishlist", standalone = false }) => {
  const [tab, setTab] = useState<PanelTab>(activeTab);

  useEffect(() => {
    const syncTabFromHash = () => {
      const match = window.location.hash.match(/^#account-page-(wishlist|tracking|reviews|rewards|vouchers|notifications)$/);
      if (match) setTab(match[1] as PanelTab);
    };
    syncTabFromHash();
    window.addEventListener("hashchange", syncTabFromHash);
    return () => window.removeEventListener("hashchange", syncTabFromHash);
  }, []);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { wishlistIds, wishlistProducts, loading: wishlistLoading, removeFromWishlist, syncWithAccount, disconnectAccount } = useWishlist();
  const [reviews, setReviews] = useState<CustomerReviewRecord[]>([]);
  const [vouchers, setVouchers] = useState<CustomerVoucherRecord[]>([]);
  const [notifications, setNotifications] = useState<CustomerNotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [rewards, setRewards] = useState<{ balancePoints: number; lifetimeEarned: number; lifetimeRedeemed: number; programmeActive: boolean } | null>(null);
  const [referrals, setReferrals] = useState<{ referralCode: string; referrals: Array<{ status: string; attributedAt: string | null }>; rewardsEnabled: boolean } | null>(null);
  const [referralInput, setReferralInput] = useState("");
  const [reviewKey, setReviewKey] = useState("");
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [saving, setSaving] = useState(false);
  const [timelineOrder, setTimelineOrder] = useState("");
  const [timeline, setTimeline] = useState<Awaited<ReturnType<typeof customerAccountService.getOrderTimeline>> | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);

  useEffect(() => {
    let active = true;
    syncWithAccount().catch((err) => { if (active) setError(err instanceof Error ? err.message : "Unable to sync your wishlist."); });
    return () => { active = false; disconnectAccount(); };
  }, [customer.id, syncWithAccount, disconnectAccount]);

  const refreshReviews = async () => { const result = await customerAccountService.getReviews(); setReviews(result.reviews); };
  const refreshVouchers = async () => { const result = await customerAccountService.getVouchers(); setVouchers(result.vouchers); };
  const refreshNotifications = async () => {
    const result = await customerAccountService.getNotifications();
    setNotifications(result.notifications); setUnreadCount(result.unreadCount);
  };
  const refreshRewards = async () => {
    const [r, f] = await Promise.all([customerAccountService.getRewards(), customerAccountService.getReferrals()]);
    setRewards(r); setReferrals(f);
  };

  useEffect(() => {
    setError(""); setNotice("");
    const load = async () => {
      try {
        if (tab === "reviews") await refreshReviews();
        if (tab === "vouchers") await refreshVouchers();
        if (tab === "notifications") await refreshNotifications();
        if (tab === "rewards") await refreshRewards();
      } catch (err) { setError(err instanceof Error ? err.message : "Unable to load this account section."); }
    };
    void load();
  }, [tab]);

  const eligibleItems = orders.filter(order => order.orderStatus === "delivered" && Boolean(order.deliveredAt))
    .flatMap(order => order.lines.filter(line => Boolean(line.productId)).map(line => ({ order, line, key: order.id + ":" + line.productId })));

  const submitReview = async (order: CustomerAccountOrder, productId: string) => {
    setSaving(true); setError(""); setNotice("");
    try {
      await customerAccountService.submitReview({ orderNumber: order.orderNumber, productId, rating, title: reviewTitle.trim(), comment: reviewComment.trim() });
      setNotice("Your verified-purchase review has been submitted for moderation.");
      setReviewKey(""); setReviewTitle(""); setReviewComment(""); setRating(5);
      await refreshReviews();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to submit your review."); }
    finally { setSaving(false); }
  };

  const loadTimeline = async (orderNumber: string) => {
    setTimelineOrder(orderNumber); setTimeline(null); setTimelineLoading(true); setError("");
    try { setTimeline(await customerAccountService.getOrderTimeline(orderNumber)); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to load order tracking."); }
    finally { setTimelineLoading(false); }
  };

  const applyReferral = async () => {
    setSaving(true); setError(""); setNotice("");
    try {
      const result = await customerAccountService.applyReferralCode(referralInput.trim());
      setNotice(result.message); setReferralInput(""); await refreshRewards();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to apply referral code."); }
    finally { setSaving(false); }
  };

  const markRead = async (id: string) => {
    try {
      await customerAccountService.markNotificationRead(id);
      setNotifications(items => items.map(item => item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
      setUnreadCount(count => Math.max(0, count - 1));
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to mark notification as read."); }
  };

  const copyCode = async (code: string) => {
    try { await navigator.clipboard.writeText(code); setNotice("Copied to clipboard."); }
    catch { setError("Copy failed. Please select and copy the code manually."); }
  };

  return (
    <section className="border border-[var(--border)] bg-white p-5 sm:p-7">
      <div className="mb-5">
        <p className="text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted)]">Your SARINE space</p>
        <h2 className="mt-1 font-serif text-2xl text-[var(--plum)]">{tabs.find(item => item.id === tab)?.label || "Account details"}</h2>
      </div>
      {!standalone && <div className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-4" role="tablist" aria-label="Customer account sections">
        {tabs.map(item => <button key={item.id} type="button" role="tab" aria-selected={tab === item.id} id={`account-tab-${item.id}`} onClick={() => { setTab(item.id); window.history.replaceState(null, "", `#account-page-${item.id}`); }} className={`min-h-10 px-3 text-xs border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8061A0] ${tab === item.id ? "bg-[#563568] text-white border-[#563568] hover:bg-[#6A4A7B] hover:text-white" : "bg-white border-[#DCCCE5] text-[#563568] hover:bg-[#E9DDF0] hover:text-[#563568]"}`}>{item.label}</button>)}
      </div>}
      {error && <p role="alert" className="mt-4 text-xs text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-4 text-xs text-emerald-700">{notice}</p>}

      {tab === "wishlist" && <div className="pt-5">
        <div className="flex items-center justify-between gap-3"><h3 className="font-serif text-xl text-[var(--plum)]">Your saved pieces</h3><span className="text-xs text-[color:var(--body)]">{wishlistIds.length} saved</span></div>
        {wishlistLoading ? <p className="py-8 text-sm text-[color:var(--body)]">Loading wishlist…</p> : wishlistProducts.length === 0 ? <div className="py-8 text-center border border-dashed border-[var(--border)]"><Heart className="mx-auto text-[var(--gold)]"/><p className="mt-2 text-sm">Your wishlist is empty.</p><Link to="/shop" className="inline-block mt-3 text-xs underline">Explore jewellery</Link></div> :
          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">{wishlistProducts.map(product => <article key={product.id} className="flex gap-3 border border-[var(--border)] p-3">
            <Link to={`/product/${product.slug}`} className="w-20 h-24 shrink-0 bg-[var(--tint)]"><img src={product.images?.[0] || ""} alt={product.name} className="w-full h-full object-cover"/></Link>
            <div className="min-w-0 flex-1"><Link to={`/product/${product.slug}`} className="text-sm text-[var(--plum)]">{product.name}</Link><p className="mt-1 text-xs text-[color:var(--body)]">₹{product.price.toLocaleString("en-IN")}</p><button type="button" onClick={() => removeFromWishlist(product.id)} className="mt-3 text-xs underline text-[var(--plum)]">Remove</button></div>
          </article>)}</div>}
      </div>}

      {tab === "tracking" && <div className="pt-5 space-y-4">
        <h3 className="font-serif text-xl text-[var(--plum)]">Track your orders</h3>
        {orders.length === 0 ? <p className="text-sm text-[color:var(--body)]">Your signed-in orders will appear here.</p> : orders.map(order => <article key={order.id} className="border border-[var(--border)] p-4">
          <div className="flex flex-wrap justify-between gap-2"><div><p className="text-sm font-medium">{order.orderNumber}</p><p className="text-xs text-[color:var(--body)]">{order.lines.length} item line(s)</p></div><span className="text-xs capitalize">{order.orderStatus.replace(/_/g, " ")}</span></div>
          <div className="mt-3 flex flex-wrap gap-2 items-center">
            <button type="button" onClick={() => void loadTimeline(order.orderNumber)} className="min-h-9 px-3 border border-[var(--gold)] text-xs text-[var(--plum)]"><Truck size={13} className="inline mr-1"/>View tracking history</button>
            {order.trackingUrl && <a href={order.trackingUrl} target="_blank" rel="noreferrer" className="text-xs underline">Courier website</a>}
          </div>
          {timelineOrder === order.orderNumber && <div className="mt-3 border-t border-[var(--border)] pt-3">
            {timelineLoading ? <p className="text-xs">Loading tracking…</p> : timeline && <><p className="text-xs">Current status: <strong>{timeline.currentStatus.replace(/_/g, " ")}</strong></p>{timeline.trackingNumber && <p className="text-xs mt-1">Tracking number: {timeline.trackingNumber}</p>}{timeline.timeline.map((event, index) => <div key={index} className="mt-3 pl-3 border-l-2 border-[var(--gold)]"><p className="text-xs font-medium">{event.status.replace(/_/g, " ")}</p><p className="text-[11px] text-[color:var(--muted)]">{dateLabel(event.createdAt)} {event.note ? " · " + event.note : ""}</p></div>)}</>}
          </div>}
        </article>)}
      </div>}

      {tab === "reviews" && <div className="pt-5 space-y-4">
        <div className="flex justify-between items-center gap-3"><h3 className="font-serif text-xl text-[var(--plum)]">Your product reviews</h3><button type="button" onClick={() => void refreshReviews().catch(e => setError(e.message))} className="text-xs underline">Refresh</button></div>
        {reviews.map(review => <article key={review.id} className="border border-[var(--border)] p-4"><div className="flex justify-between gap-2"><strong className="text-sm">{review.title}</strong><span className="text-xs capitalize">{review.status}</span></div><p className="mt-1 text-xs">{review.comment}</p><div className="mt-2 flex items-center gap-1 text-[var(--gold)]">{Array.from({length:review.rating},(_,i)=><Star key={i} size={12} fill="currentColor"/>)}</div>{review.adminReply && <p className="mt-2 text-xs">SARINE reply: {review.adminReply}</p>}</article>)}
        <h4 className="font-serif text-base">Eligible delivered products</h4>
        {eligibleItems.map(({order,line,key}) => {
          const existing = reviews.some(review => review.orderId === order.id && review.productId === line.productId);
          return <article key={key} className="border border-[var(--border)] p-4">
            <div className="flex justify-between gap-2"><div><p className="text-sm">{line.name}</p><p className="text-[11px]">Order {order.orderNumber}</p></div>{existing ? <span className="text-xs">Submitted</span> : <button type="button" onClick={() => setReviewKey(reviewKey === key ? "" : key)} className="text-xs underline">Write review</button>}</div>
            {reviewKey === key && !existing && <div className="mt-3 space-y-2">
              <select value={rating} onChange={e => setRating(Number(e.target.value))} className="w-full border p-2 text-sm">{[5,4,3,2,1].map(v=><option key={v} value={v}>{v} / 5 stars</option>)}</select>
              <input value={reviewTitle} onChange={e => setReviewTitle(e.target.value)} placeholder="Review title" maxLength={160} className="w-full border p-2 text-sm"/>
              <textarea value={reviewComment} onChange={e => setReviewComment(e.target.value)} placeholder="Your experience" minLength={10} maxLength={4000} className="w-full border p-2 text-sm"/>
              <button type="button" disabled={saving || reviewTitle.trim().length < 3 || reviewComment.trim().length < 10} onClick={() => void submitReview(order,line.productId)} className="px-4 py-2 bg-[var(--plum)] text-white text-xs disabled:opacity-50">{saving ? "Submitting…" : "Submit review"}</button>
            </div>}
          </article>;
        })}
        <p className="text-[11px] text-[color:var(--muted)]">Reviews are accepted only after the server confirms delivery and are held for moderation.</p>
      </div>}

      {tab === "rewards" && <div className="pt-5 space-y-4">
        <h3 className="font-serif text-xl text-[var(--plum)]">Rewards & Refer a Friend</h3>
        <div className="border border-[var(--border)] p-4"><p className="text-[10px] uppercase tracking-wide">Points balance</p><p className="font-serif text-2xl">{rewards?.balancePoints ?? "—"} points</p><p className="text-xs">Lifetime earned {rewards?.lifetimeEarned ?? 0} · redeemed {rewards?.lifetimeRedeemed ?? 0}</p><p className="mt-2 text-xs text-[color:var(--muted)]">Points earning and redemption are not active yet.</p></div>
        {referrals && <div className="border border-[var(--border)] p-4"><p className="text-sm font-medium">Your referral code</p><div className="mt-2 flex flex-wrap gap-2 items-center"><code className="bg-[var(--tint)] px-3 py-2">{referrals.referralCode}</code><button type="button" onClick={() => void copyCode(referrals.referralCode)} className="text-xs underline"><Copy size={12} className="inline"/> Copy</button></div><p className="mt-2 text-xs text-[color:var(--body)]">Referral rewards are disabled until the programme rules are approved.</p></div>}
        <div className="border border-[var(--border)] p-4"><label className="block text-xs">Apply a referral code<input value={referralInput} onChange={e=>setReferralInput(e.target.value.toUpperCase())} placeholder="SARINE-XXXXXXXX" maxLength={40} className="mt-2 w-full border p-2"/></label><button type="button" disabled={saving || !referralInput.trim()} onClick={()=>void applyReferral()} className="mt-2 px-4 py-2 bg-[var(--plum)] text-white text-xs disabled:opacity-50">Apply code</button></div>
        <p className="text-xs text-[color:var(--muted)]">Birthday rewards are not part of the programme.</p>
      </div>}

      {tab === "vouchers" && <div className="pt-5 space-y-3">
        <h3 className="font-serif text-xl text-[var(--plum)]">Your personal vouchers</h3>
        {vouchers.length === 0 ? <p className="text-sm text-[color:var(--body)]">No personal vouchers have been issued to this account yet.</p> : vouchers.map(voucher => <article key={voucher.id} className="border border-[var(--border)] p-4"><div className="flex justify-between gap-2"><strong className="text-sm">{voucher.code}</strong><span className="text-xs capitalize">{voucher.status}</span></div><p className="mt-1 text-xs">{voucher.discountType === "percentage" ? voucher.discountValue + "% off" : "₹" + voucher.discountValue + " off"} · Minimum ₹{voucher.minimumOrder}</p><p className="text-[11px] text-[color:var(--muted)]">Expires: {voucher.expiresAt ? dateLabel(voucher.expiresAt) : "No expiry"}</p><button type="button" onClick={() => void copyCode(voucher.code)} className="mt-2 text-xs underline">Copy code</button></article>)}
        <p className="text-[11px] text-[color:var(--muted)]">Personal voucher redemption at checkout is not enabled yet. Public promotional coupons remain separate.</p>
      </div>}

      {tab === "notifications" && <div className="pt-5 space-y-3">
        <div className="flex justify-between gap-2"><h3 className="font-serif text-xl text-[var(--plum)]">Notifications</h3><span className="text-xs">{unreadCount} unread</span></div>
        {notifications.length === 0 ? <p className="text-sm text-[color:var(--body)]">No account notifications yet.</p> : notifications.map(item => <article key={item.id} className="border border-[var(--border)] p-4"><div className="flex justify-between gap-2"><strong className="text-sm">{item.title}</strong>{!item.readAt && <button type="button" onClick={() => void markRead(item.id)} className="text-xs underline"><Check size={12} className="inline"/> Mark read</button>}</div><p className="mt-1 text-xs">{item.message}</p><p className="mt-1 text-[11px] text-[color:var(--muted)]">{dateLabel(item.createdAt)}</p>{item.actionUrl && item.actionUrl.startsWith("/") && <Link to={item.actionUrl} className="mt-2 inline-block text-xs underline">View details</Link>}</article>)}
      </div>}
    </section>
  );
};
