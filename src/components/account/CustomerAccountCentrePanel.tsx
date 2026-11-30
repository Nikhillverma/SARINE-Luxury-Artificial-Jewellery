import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, Check, Clock3, Copy, Gem, Heart, MessageSquareText, RefreshCw, Sparkles, Star, TicketPercent, Truck, Users } from "lucide-react";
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

type VoucherState = "available" | "used" | "expired" | "upcoming" | "inactive";
const getVoucherState = (voucher: CustomerVoucherRecord): VoucherState => {
  const status = String(voucher.status || "").toLowerCase();
  if (voucher.redeemedOrderNumber || /redeemed|used/.test(status)) return "used";
  if (/expired/.test(status) || (voucher.expiresAt && new Date(voucher.expiresAt).getTime() < Date.now())) return "expired";
  if (/cancelled|canceled|revoked|void|disabled/.test(status)) return "inactive";
  if (voucher.startsAt && new Date(voucher.startsAt).getTime() > Date.now()) return "upcoming";
  return "available";
};
const voucherDateLabel = (value?: string | null) => value
  ? new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
  : "No expiry";
const voucherDiscountLabel = (voucher: CustomerVoucherRecord) => voucher.discountType === "percentage"
  ? `${voucher.discountValue}% off`
  : `₹${voucher.discountValue.toLocaleString("en-IN")} off`;

async function trimReviewVideo(file: File): Promise<Blob> {
  const sourceUrl = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.preload = "auto";
  video.playsInline = true;
  video.src = sourceUrl;
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error("This video could not be opened. Try an MP4 or WebM file."));
    });
    const duration = Math.min(15, Number.isFinite(video.duration) ? video.duration : 0);
    if (!duration) throw new Error("The selected video has no readable duration.");
    const capture = (video as HTMLVideoElement & { captureStream?: () => MediaStream; mozCaptureStream?: () => MediaStream }).captureStream
      || (video as HTMLVideoElement & { mozCaptureStream?: () => MediaStream }).mozCaptureStream;
    if (!capture) throw new Error("Automatic video trimming is not supported in this browser. Please use a recent Chrome or Edge browser.");
    const stream = capture.call(video);
    const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
      .find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) throw new Error("This browser cannot create a supported trimmed video. Please use Chrome or Edge.");
    const recorder = new MediaRecorder(stream, { mimeType });
    const chunks: BlobPart[] = [];
    const result = new Promise<Blob>((resolve, reject) => {
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      recorder.onerror = () => reject(new Error("The video could not be trimmed. Try a smaller source video."));
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        const blob = new Blob(chunks, { type: recorder.mimeType || "video/webm" });
        if (!blob.size) reject(new Error("The trimmed video is empty. Please choose another file."));
        else resolve(blob);
      };
    });
    video.currentTime = 0;
    await new Promise<void>((resolve, reject) => {
      if (video.currentTime === 0 || video.readyState >= 2) resolve();
      else { video.onseeked = () => resolve(); video.onerror = () => reject(new Error("Unable to seek this video.")); }
    });
    recorder.start(250);
    await video.play();
    await new Promise<void>((resolve, reject) => {
      const finish = () => { video.pause(); if (recorder.state !== "inactive") recorder.stop(); resolve(); };
      const onTime = () => { if (video.currentTime >= duration - 0.08) { video.removeEventListener("timeupdate", onTime); finish(); } };
      video.addEventListener("timeupdate", onTime);
      video.onended = finish;
      video.onerror = () => reject(new Error("Video playback failed while trimming."));
    });
    return await result;
  } finally {
    video.pause();
    URL.revokeObjectURL(sourceUrl);
  }
}

export const CustomerAccountCentrePanel: React.FC<{ customer: CustomerIdentity; orders: CustomerAccountOrder[]; activeTab?: PanelTab; standalone?: boolean; showReviewComposer?: boolean }> = ({ customer, orders, activeTab = "wishlist", standalone = false, showReviewComposer = false }) => {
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
  const { wishlistIds, wishlistProducts, loading: wishlistLoading, removeFromWishlist } = useWishlist();
  const [reviews, setReviews] = useState<CustomerReviewRecord[]>([]);
  const [vouchers, setVouchers] = useState<CustomerVoucherRecord[]>([]);
  const [voucherFilter, setVoucherFilter] = useState<"all" | "available" | "used" | "expired">("all");
  const [notifications, setNotifications] = useState<CustomerNotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [rewards, setRewards] = useState<{ balancePoints: number; lifetimeEarned: number; lifetimeRedeemed: number; programmeActive: boolean; transactions: Array<{ type: string; points: number; balanceAfter: number; description: string; createdAt: string | null }> } | null>(null);
  const [referrals, setReferrals] = useState<{ referralCode: string; referrals: Array<{ status: string; attributedAt: string | null; qualifiedAt?: string | null; rewardedAt?: string | null }>; rewardsEnabled: boolean } | null>(null);
  const [referralInput, setReferralInput] = useState("");
  const [reviewKey, setReviewKey] = useState("");
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewImages, setReviewImages] = useState<File[]>([]);
  const [trimmedVideo, setTrimmedVideo] = useState<Blob | null>(null);
  const [trimmedVideoPreview, setTrimmedVideoPreview] = useState("");
  const [mediaProcessing, setMediaProcessing] = useState(false);
  const [editingReviewId, setEditingReviewId] = useState("");
  const [saving, setSaving] = useState(false);
  const [timelineOrder, setTimelineOrder] = useState("");
  const [timeline, setTimeline] = useState<Awaited<ReturnType<typeof customerAccountService.getOrderTimeline>> | null>(null);
  const [timelineLoading, setTimelineLoading] = useState(false);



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

  const resetReviewComposer = () => {
    if (trimmedVideoPreview) URL.revokeObjectURL(trimmedVideoPreview);
    setReviewKey(""); setReviewTitle(""); setReviewComment(""); setRating(5);
    setReviewImages([]); setTrimmedVideo(null); setTrimmedVideoPreview(""); setEditingReviewId("");
  };

  const chooseReviewVideo = async (file?: File) => {
    if (!file) return;
    setMediaProcessing(true); setError("");
    try {
      const trimmed = await trimReviewVideo(file);
      if (trimmed.size > 12 * 1024 * 1024) throw new Error("The first 15 seconds are larger than 12 MB. Choose a lower-resolution or lower-bitrate source video.");
      if (trimmedVideoPreview) URL.revokeObjectURL(trimmedVideoPreview);
      setTrimmedVideo(trimmed);
      setTrimmedVideoPreview(URL.createObjectURL(trimmed));
      setNotice("The video has been trimmed from the beginning to a maximum of 15 seconds. Shorter videos keep their original duration.");
    } catch (err) { setTrimmedVideo(null); setTrimmedVideoPreview(""); setError(err instanceof Error ? err.message : "Unable to trim this video."); }
    finally { setMediaProcessing(false); }
  };

  const submitReview = async (order: CustomerAccountOrder, productId: string) => {
    setSaving(true); setError(""); setNotice("");
    try {
      const imageIds: string[] = [];
      for (const file of reviewImages) imageIds.push((await customerAccountService.uploadReviewMedia(file)).id);
      const videoId = trimmedVideo ? (await customerAccountService.uploadReviewMedia(trimmedVideo)).id : undefined;
      await customerAccountService.submitReview({ orderNumber: order.orderNumber, productId, rating, title: reviewTitle.trim(), comment: reviewComment.trim(), imageIds, videoId });
      setNotice("Your verified-purchase review is now published.");
      resetReviewComposer();
      await refreshReviews();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to submit your review."); }
    finally { setSaving(false); }
  };

  const beginEditReview = (review: CustomerReviewRecord) => {
    setEditingReviewId(review.id); setRating(review.rating); setReviewTitle(review.title); setReviewComment(review.comment);
    setReviewKey("edit:" + review.id);
  };

  const saveReviewEdit = async (reviewId: string) => {
    setSaving(true); setError(""); setNotice("");
    try {
      await customerAccountService.updateReview(reviewId, { rating, title: reviewTitle.trim(), comment: reviewComment.trim() });
      setNotice("Your review has been updated. The original 15-day editing deadline remains unchanged.");
      resetReviewComposer(); await refreshReviews();
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to update your review."); }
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

  const shareReferral = async () => {
    if (!referrals?.referralCode) return;
    const message = `Share SARINE with someone you love. Use my referral code ${referrals.referralCode} when you create your SARINE account, then apply it under My Account → Rewards & Referrals. When your first qualifying purchase is delivered and clears the 7-day return window, I receive a ₹200 SARINE voucher valid for 30 days.`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "A little SARINE treat", text: message });
        setNotice("Referral invitation shared.");
      } else {
        await navigator.clipboard.writeText(message);
        setNotice("Referral invitation copied.");
      }
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError("Unable to share right now. Please copy your referral code instead.");
    }
  };

  const referralStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      pending: "Waiting for first qualifying purchase",
      qualified: "Purchase qualified · reward pending",
      rewarded: "Reward issued",
      rejected: "Not eligible"
    };
    return labels[status] || "In progress";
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
        {reviews.map(review => <article key={review.id} className="border border-[var(--border)] p-4">
          <div className="flex justify-between gap-2"><strong className="text-sm">{review.title}</strong><span className="text-xs">{review.status === "approved" ? "Published" : "Not published"}</span></div>
          <p className="mt-1 text-xs">{review.comment}</p>
          <div className="mt-2 flex items-center gap-1 text-[var(--gold)]">{Array.from({length:review.rating},(_,i)=><Star key={i} size={12} fill="currentColor"/>)}</div>
          {review.imageUrls?.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{review.imageUrls.map(url => <img key={url} src={url.startsWith("/api/") ? url : url} alt="Your review upload" className="h-20 w-20 rounded object-cover"/>)}</div>}
          {review.videoUrls?.map(url => <video key={url} src={url} controls playsInline className="mt-3 max-h-56 w-full rounded bg-black"/>)}
          {review.adminReply && <p className="mt-2 text-xs">SARINE reply: {review.adminReply}</p>}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[color:var(--muted)]">
            <span>{review.editable ? "Editable until " + dateLabel(review.editUntil) : "Editing period ended"}</span>
            {review.editable && <button type="button" onClick={() => beginEditReview(review)} className="underline">Edit review</button>}
          </div>
          {editingReviewId === review.id && reviewKey === "edit:" + review.id && <div className="mt-3 space-y-2">
            <select value={rating} onChange={e => setRating(Number(e.target.value))} className="w-full border p-2 text-sm">{[5,4,3,2,1].map(v=><option key={v} value={v}>{v} / 5 stars</option>)}</select>
            <input value={reviewTitle} onChange={e => setReviewTitle(e.target.value)} maxLength={160} className="w-full border p-2 text-sm" aria-label="Review title"/>
            <textarea value={reviewComment} onChange={e => setReviewComment(e.target.value)} minLength={10} maxLength={4000} className="w-full border p-2 text-sm" aria-label="Review text"/>
            <div className="flex gap-2"><button type="button" disabled={saving || reviewTitle.trim().length < 3 || reviewComment.trim().length < 10} onClick={() => void saveReviewEdit(review.id)} className="px-4 py-2 bg-[var(--plum)] text-white text-xs disabled:opacity-50">{saving ? "Saving…" : "Save changes"}</button><button type="button" onClick={resetReviewComposer} className="px-4 py-2 border text-xs">Cancel</button></div>
          </div>}
        </article>)}
        {showReviewComposer && <>
        <h4 className="font-serif text-base">Delivered products eligible for review</h4>
        {eligibleItems.map(({order,line,key}) => {
          const existing = reviews.some(review => review.orderId === order.id && review.productId === line.productId);
          return <article key={key} className="border border-[var(--border)] p-4">
            <div className="flex justify-between gap-2"><div><p className="text-sm">{line.name}</p><p className="text-[11px]">Order {order.orderNumber}</p></div>{existing ? <span className="text-xs">Review submitted</span> : <button type="button" onClick={() => { resetReviewComposer(); setReviewKey(key); }} className="text-xs underline">Rate & Review</button>}</div>
            {reviewKey === key && !existing && <div className="mt-3 space-y-2">
              <select value={rating} onChange={e => setRating(Number(e.target.value))} className="w-full border p-2 text-sm">{[5,4,3,2,1].map(v=><option key={v} value={v}>{v} / 5 stars</option>)}</select>
              <input value={reviewTitle} onChange={e => setReviewTitle(e.target.value)} placeholder="Review title" maxLength={160} className="w-full border p-2 text-sm"/>
              <textarea value={reviewComment} onChange={e => setReviewComment(e.target.value)} placeholder="Your experience" minLength={10} maxLength={4000} className="w-full border p-2 text-sm"/>
              <div><label className="block text-xs mb-1">Photos (up to 3, 2 MB each)</label><input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={e => { const files = Array.from(e.target.files || []); if (files.length + reviewImages.length > 3) setError("You can add up to 3 photos."); else if (files.some(file => file.size > 2 * 1024 * 1024)) setError("Each photo must be no larger than 2 MB."); else setReviewImages(current => [...current, ...files]); e.currentTarget.value = ""; }} className="w-full text-xs"/></div>
              {reviewImages.length > 0 && <p className="text-[11px]">{reviewImages.map(file => file.name).join(", ")}</p>}
              <div><label className="block text-xs mb-1">Video (first 15 seconds are trimmed automatically)</label><input type="file" accept="video/mp4,video/webm" disabled={mediaProcessing || saving} onChange={e => { void chooseReviewVideo(e.target.files?.[0]); e.currentTarget.value = ""; }} className="w-full text-xs"/>{mediaProcessing && <p className="text-[11px]">Trimming video from the beginning…</p>}</div>
              {trimmedVideoPreview && <div><video src={trimmedVideoPreview} controls playsInline className="max-h-56 w-full rounded bg-black"/><button type="button" onClick={() => { URL.revokeObjectURL(trimmedVideoPreview); setTrimmedVideoPreview(""); setTrimmedVideo(null); }} className="mt-1 text-xs underline">Remove video</button><p className="text-[11px]">Preview the trimmed clip before submitting. Maximum trimmed file size: 12 MB.</p></div>}
              <button type="button" disabled={saving || mediaProcessing || reviewTitle.trim().length < 3 || reviewComment.trim().length < 10} onClick={() => void submitReview(order,line.productId)} className="px-4 py-2 bg-[var(--plum)] text-white text-xs disabled:opacity-50">{saving ? "Publishing…" : "Submit review"}</button>
            </div>}
          </article>;
        })}
        <p className="text-[11px] text-[color:var(--muted)]">Only products in delivered orders can be reviewed. New reviews publish immediately. You can edit your review for 15 days from its original submission.</p>
        </>}
      </div>}

      {tab === "rewards" && <div className="pt-5 space-y-5">
        <div className="rounded-2xl border border-[#E7DCEB] bg-gradient-to-br from-[#FBF8FC] via-white to-[#F7F0FA] p-5 sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted)]">The SARINE loyalty experience</p>
              <h3 className="mt-1 font-serif text-2xl text-[var(--plum)]">SARINE Privileges</h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[color:var(--body)]">A place to follow your rewards journey, earned points and future member benefits.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E8DCC8] bg-[#FFFCF7] px-3 py-1.5 text-[10px] font-medium uppercase tracking-[0.12em] text-[#8A642F]"><Gem size={12}/> SARINE Member</span>
              <span className="inline-flex items-center rounded-full border border-[#DCCCE5] bg-white px-3 py-1.5 text-[10px] font-medium uppercase tracking-wider text-[#6B5675]">{rewards?.programmeActive ? "Active" : "Coming soon"}</span>
            </div>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="group relative overflow-hidden rounded-xl border border-[#E8DDEB] bg-white p-4 sm:p-5 shadow-[0_3px_14px_rgba(74,29,92,0.035)]">
              <span className="absolute inset-x-0 top-0 h-[2px] bg-[#B8893C]"/>
              <p className="text-[10px] uppercase tracking-[0.13em] text-[color:var(--muted)]">Available points</p>
              <p className="mt-3 font-serif text-3xl tabular-nums text-[var(--plum)]">{(rewards?.balancePoints ?? 0).toLocaleString("en-IN")}</p>
              <p className="mt-1.5 text-[11px] text-[color:var(--muted)]">Not redeemable yet</p>
            </div>
            <div className="group relative overflow-hidden rounded-xl border border-[#E8DDEB] bg-white p-4 sm:p-5 shadow-[0_3px_14px_rgba(74,29,92,0.035)]">
              <span className="absolute inset-x-0 top-0 h-[2px] bg-[#D8C6DF]"/>
              <p className="text-[10px] uppercase tracking-[0.13em] text-[color:var(--muted)]">Lifetime earned</p>
              <p className="mt-3 font-serif text-3xl tabular-nums text-[var(--plum)]">{(rewards?.lifetimeEarned ?? 0).toLocaleString("en-IN")}</p>
              <p className="mt-1.5 text-[11px] text-[color:var(--muted)]">Since joining SARINE</p>
            </div>
            <div className="group relative overflow-hidden rounded-xl border border-[#E8DDEB] bg-white p-4 sm:p-5 shadow-[0_3px_14px_rgba(74,29,92,0.035)]">
              <span className="absolute inset-x-0 top-0 h-[2px] bg-[#D8C6DF]"/>
              <p className="text-[10px] uppercase tracking-[0.13em] text-[color:var(--muted)]">Lifetime redeemed</p>
              <p className="mt-3 font-serif text-3xl tabular-nums text-[var(--plum)]">{(rewards?.lifetimeRedeemed ?? 0).toLocaleString("en-IN")}</p>
              <p className="mt-1.5 text-[11px] text-[color:var(--muted)]">Points used</p>
            </div>
          </div>
          {!rewards?.programmeActive && <p className="mt-4 rounded-lg border border-[#EEE5F1] bg-white/80 p-3 text-xs leading-relaxed text-[color:var(--body)]">The rewards programme is not active yet. Points earning, redemption and member benefits will only begin after SARINE publishes the programme rules. No purchases currently earn points.</p>}
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3"><h4 className="font-serif text-lg text-[var(--plum)]">Points activity</h4><span className="text-[10px] text-[color:var(--muted)]">Latest 50 entries</span></div>
          {!rewards?.transactions?.length ? <div className="mt-4 flex flex-col items-center rounded-lg border border-dashed border-[#E6DCE9] bg-[#FCFAFD] px-5 py-8 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F2EAF5] text-[#765B83]"><Clock3 size={19}/></span>
            <p className="mt-3 text-sm font-medium text-[var(--plum)]">Your rewards story starts here</p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-[color:var(--body)]">Points activity will appear here once the SARINE Privileges programme launches.</p>
          </div> : <div className="mt-3 divide-y divide-[var(--border)]">{rewards.transactions.map((item, index) => <div key={String(item.createdAt || index) + "-" + index} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0 flex-1"><p className="text-sm text-[var(--heading)]">{item.description || "Points adjustment"}</p><p className="mt-1 text-[11px] text-[color:var(--muted)]">{dateLabel(item.createdAt)}</p></div><div className="text-right"><p className={`text-sm font-semibold ${item.points >= 0 ? "text-emerald-700" : "text-[var(--heading)]"}`}>{item.points > 0 ? "+" : ""}{item.points.toLocaleString("en-IN")} pts</p><p className="text-[10px] text-[color:var(--muted)]">Balance {item.balanceAfter.toLocaleString("en-IN")}</p></div></div>)}</div>}
        </div>
        {referrals && <div className="overflow-hidden rounded-xl border border-[#E8DDEB] bg-white">
          <div className="border-b border-[#F0E9F2] bg-gradient-to-r from-[#FCFAFD] to-[#FFFCF7] px-4 py-4 sm:px-5">
            <div className="flex items-center gap-2"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F1EAF4] text-[#6B4D79]"><Users size={15}/></span><div><h4 className="font-serif text-lg text-[var(--plum)]">Refer & Earn</h4><p className="text-[11px] text-[color:var(--body)]">Share a little SARINE with someone you love.</p></div></div>
          </div>
          <div className="p-4 sm:p-5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[color:var(--muted)]">Your personal referral code</p>
            <div className="mt-2 flex flex-col gap-2 rounded-lg border border-[#E9E0EC] bg-[#FCFAFD] p-2 sm:flex-row sm:items-center sm:justify-between">
              <code className="break-all px-2 py-2 text-sm font-medium tracking-wide text-[var(--plum)]">{referrals.referralCode}</code>
              <button type="button" onClick={() => void copyCode(referrals.referralCode)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-[#DCCCE5] bg-white px-4 text-xs font-medium text-[#563568] transition-colors hover:bg-[#F4EDF6]"><Copy size={13}/> Copy code</button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-[#E8DDEB] bg-[#FCFAFD] p-3"><p className="text-[9px] uppercase tracking-[0.12em] text-[color:var(--muted)]">Your referral reward</p><p className="mt-1 font-serif text-2xl text-[var(--plum)]">₹200</p><p className="text-[10px] text-[color:var(--muted)]">SARINE voucher · valid for 30 days after issue</p></div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => void shareReferral()} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-[var(--plum)] px-4 text-xs font-medium text-white transition-colors hover:bg-[#6A4A7B]"><Users size={13}/> Share invitation</button>
              <button type="button" onClick={() => void copyCode(referrals.referralCode)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-[#DCCCE5] bg-white px-4 text-xs font-medium text-[#563568] transition-colors hover:bg-[#F4EDF6]"><Copy size={13}/> Copy code</button>
            </div>
            <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-[color:var(--muted)]"><span className="mt-0.5 shrink-0 text-[#A17A42]"><Sparkles size={13}/></span><span>Only you, as the referrer, receive a ₹200 SARINE voucher. Your friend must complete their first eligible purchase; it must be delivered and pass the 7-day return window without cancellation, return or refund. The voucher expires automatically 30 days after issue. Reward issuance and checkout redemption remain inactive until SARINE completes the programme setup.</span></p>
            <div className="mt-5 border-t border-[#F0E9F2] pt-4">
              <div className="flex items-center justify-between gap-3"><h5 className="text-xs font-medium text-[var(--plum)]">Your referral activity</h5><span className="text-[10px] text-[color:var(--muted)]">{referrals.referrals.length} invited</span></div>
              {referrals.referrals.length === 0 ? <p className="mt-3 rounded-lg border border-dashed border-[#E6DCE9] bg-[#FCFAFD] px-4 py-5 text-center text-xs text-[color:var(--muted)]">Your accepted referrals and their progress will appear here.</p> : <div className="mt-2 divide-y divide-[#F0E9F2]">{referrals.referrals.map((item, index) => <div key={`${item.attributedAt || "referral"}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-xs font-medium text-[var(--heading)]">Referral {referrals.referrals.length - index}</p><p className="mt-1 text-[10px] text-[color:var(--muted)]">Joined {dateLabel(item.attributedAt)}</p>{item.qualifiedAt && <p className="mt-1 text-[10px] text-[color:var(--muted)]">Qualified {dateLabel(item.qualifiedAt)}</p>}{item.rewardedAt && <p className="mt-1 text-[10px] text-[color:var(--muted)]">Rewarded {dateLabel(item.rewardedAt)}</p>}</div><span className="max-w-[220px] rounded-full border border-[#E8DDEB] bg-[#FCFAFD] px-3 py-1.5 text-right text-[10px] text-[#6B5675]">{referralStatusLabel(item.status)}</span></div>)}</div>}
            </div>
          </div>
        </div>}
        <div className="rounded-xl border border-[var(--border)] bg-white p-4 sm:p-5">
          <h4 className="font-serif text-base text-[var(--plum)]">Have a referral code?</h4>
          <p className="mt-1 text-xs text-[color:var(--body)]">Enter a code shared with you.</p>
          <label className="mt-3 block text-xs text-[color:var(--body)]"><span className="sr-only">Referral code</span><input value={referralInput} onChange={e=>setReferralInput(e.target.value.toUpperCase())} placeholder="SARINE-XXXXXXXX" maxLength={40} className="min-h-11 w-full rounded-md border border-[var(--border)] bg-white px-3 py-2.5 text-sm tracking-wide outline-none transition focus:border-[#9A7BA6] focus:ring-2 focus:ring-[#E9DDF0]"/></label>
          <button type="button" disabled={saving || !referralInput.trim()} onClick={()=>void applyReferral()} className="mt-3 min-h-11 w-full rounded-md bg-[var(--plum)] px-4 text-xs font-medium text-white transition-colors hover:bg-[#6A4A7B] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">Apply code</button>
        </div>
      </div>}

      {tab === "vouchers" && (() => {
        const grouped = vouchers.map(voucher => ({ voucher, state: getVoucherState(voucher) }));
        const availableCount = grouped.filter(item => item.state === "available").length;
        const usedCount = grouped.filter(item => item.state === "used").length;
        const expiredCount = grouped.filter(item => item.state === "expired" || item.state === "inactive").length;
        const visible = grouped.filter(item => voucherFilter === "all"
          || (voucherFilter === "expired" ? item.state === "expired" || item.state === "inactive" : item.state === voucherFilter));
        const filters: Array<{ id: typeof voucherFilter; label: string; count: number }> = [
          { id: "all", label: "All vouchers", count: vouchers.length },
          { id: "available", label: "Available", count: availableCount },
          { id: "used", label: "Used", count: usedCount },
          { id: "expired", label: "Expired", count: expiredCount }
        ];
        return <div className="pt-5 space-y-5">
          <div className="rounded-2xl border border-[#E8DDEB] bg-gradient-to-br from-[#FCFAFD] via-white to-[#FFFCF7] p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="max-w-xl">
                <p className="text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted)]">A little something, just for you</p>
                <h3 className="mt-1 font-serif text-2xl text-[var(--plum)]">Your voucher wallet</h3>
                <p className="mt-2 text-sm leading-relaxed text-[color:var(--body)]">Personal offers issued to your SARINE account, gathered in one place.</p>
              </div>
              <span className="inline-flex items-center gap-2 rounded-full border border-[#E8DCC8] bg-[#FFFCF7] px-3 py-2 text-[10px] font-medium uppercase tracking-[0.12em] text-[#8A642F]"><TicketPercent size={14}/> My vouchers</span>
            </div>
            <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
              <div className="rounded-xl border border-[#E8DDEB] bg-white p-3 sm:p-4">
                <p className="text-[9px] uppercase tracking-[0.12em] text-[color:var(--muted)] sm:text-[10px]">Available</p>
                <p className="mt-2 font-serif text-2xl tabular-nums text-[var(--plum)]">{availableCount}</p>
              </div>
              <div className="rounded-xl border border-[#E8DDEB] bg-white p-3 sm:p-4">
                <p className="text-[9px] uppercase tracking-[0.12em] text-[color:var(--muted)] sm:text-[10px]">Used</p>
                <p className="mt-2 font-serif text-2xl tabular-nums text-[var(--plum)]">{usedCount}</p>
              </div>
              <div className="rounded-xl border border-[#E8DDEB] bg-white p-3 sm:p-4">
                <p className="text-[9px] uppercase tracking-[0.12em] text-[color:var(--muted)] sm:text-[10px]">Expired</p>
                <p className="mt-2 font-serif text-2xl tabular-nums text-[var(--plum)]">{expiredCount}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter vouchers">
            {filters.map(filter => <button key={filter.id} type="button" aria-pressed={voucherFilter === filter.id} onClick={() => setVoucherFilter(filter.id)}
              className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8061A0] ${voucherFilter === filter.id ? "border-[#563568] bg-[#563568] text-white" : "border-[#E2D6E7] bg-white text-[#563568] hover:bg-[#F7F2F9]"}`}>
              {filter.label}<span className={`rounded-full px-1.5 py-0.5 text-[10px] ${voucherFilter === filter.id ? "bg-white/15" : "bg-[#F2ECF5]"}`}>{filter.count}</span>
            </button>)}
          </div>

          {visible.length === 0 ? <div className="rounded-xl border border-dashed border-[#E4D9E8] bg-[#FCFAFD] px-5 py-10 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F1EAF4] text-[#765B83]"><TicketPercent size={20}/></span>
            <h4 className="mt-3 font-serif text-lg text-[var(--plum)]">{vouchers.length === 0 ? "Your voucher wallet is ready" : `No ${voucherFilter === "all" ? "" : voucherFilter + " "}vouchers`}</h4>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[color:var(--body)]">{vouchers.length === 0
              ? "Personal vouchers issued to you by SARINE will appear here. There are no personal vouchers on this account yet."
              : "There are no vouchers in this category at the moment. Choose another filter to see your voucher history."}</p>
          </div> : <div className="grid gap-3 lg:grid-cols-2">
            {visible.map(({ voucher, state }) => <article key={voucher.id} className="relative overflow-hidden rounded-xl border border-[#E7DCEB] bg-white shadow-[0_3px_14px_rgba(74,29,92,0.035)]">
              <div className="flex min-h-[124px]">
                <div className="flex w-[108px] shrink-0 flex-col items-center justify-center border-r border-dashed border-[#E4D9E8] bg-gradient-to-br from-[#F8F3FA] to-[#FFFCF7] px-2 text-center sm:w-[124px]">
                  <span className="text-[9px] uppercase tracking-[0.12em] text-[#806A8B]">{voucher.discountType === "percentage" ? "Save" : "Get"}</span>
                  <strong className="mt-1 font-serif text-2xl leading-none text-[var(--plum)]">{voucher.discountType === "percentage" ? `${voucher.discountValue}%` : `₹${voucher.discountValue.toLocaleString("en-IN")}`}</strong>
                  <span className="mt-1 text-[9px] uppercase tracking-[0.12em] text-[#806A8B]">off</span>
                </div>
                <div className="min-w-0 flex-1 p-3 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`rounded-full border px-2.5 py-1 text-[9px] font-medium uppercase tracking-[0.1em] ${state === "available" ? "border-[#D9E9DC] bg-[#F5FAF5] text-[#426B49]" : state === "used" ? "border-[#E5DDE9] bg-[#F7F4F8] text-[#705C79]" : state === "upcoming" ? "border-[#E8DCC8] bg-[#FFFCF7] text-[#8A642F]" : "border-[#E8E1E7] bg-[#F7F5F6] text-[#827780]"}`}>{state === "available" ? "Available" : state === "used" ? "Used" : state === "upcoming" ? "Coming soon" : state === "inactive" ? "Inactive" : "Expired"}</span>
                    <span className="text-[10px] text-[color:var(--muted)]">{voucher.source === "personal" ? "Personal offer" : "SARINE offer"}</span>
                  </div>
                  <p className="mt-2 break-all font-mono text-sm font-semibold tracking-wide text-[var(--plum)]">{voucher.code}</p>
                  <p className="mt-1 text-[11px] text-[color:var(--body)]">Minimum order ₹{voucher.minimumOrder.toLocaleString("en-IN")}{voucher.maximumDiscount ? ` · Max discount ₹${voucher.maximumDiscount.toLocaleString("en-IN")}` : ""}</p>
                  <p className="mt-1 text-[10px] text-[color:var(--muted)]">{voucher.startsAt ? `Valid from ${voucherDateLabel(voucher.startsAt)}` : "Validity"} · {voucher.expiresAt ? `Expires ${voucherDateLabel(voucher.expiresAt)}` : "No expiry"}</p>
                  {voucher.redeemedOrderNumber && <p className="mt-1 text-[10px] text-[color:var(--muted)]">Used on order {voucher.redeemedOrderNumber}</p>}
                  {state === "available" && <button type="button" onClick={() => void copyCode(voucher.code)} className="mt-3 inline-flex min-h-8 items-center gap-1.5 rounded-md border border-[#DCCCE5] bg-white px-3 text-[11px] font-medium text-[#563568] transition-colors hover:bg-[#F4EDF6]"><Copy size={12}/> Copy code</button>}
                </div>
              </div>
            </article>)}
          </div>}

          <p className="rounded-lg border border-[#EEE5F1] bg-[#FCFAFD] p-3 text-[11px] leading-relaxed text-[color:var(--muted)]">This wallet is for personal vouchers issued to your account. Personal voucher redemption at checkout is not enabled yet. Public promotional coupon codes are separate and continue to follow their own checkout terms.</p>
        </div>;
      })()}

      {tab === "notifications" && <div className="pt-5 space-y-3">
        <div className="flex justify-between gap-2"><h3 className="font-serif text-xl text-[var(--plum)]">Notifications</h3><span className="text-xs">{unreadCount} unread</span></div>
        {notifications.length === 0 ? <p className="text-sm text-[color:var(--body)]">No account notifications yet.</p> : notifications.map(item => <article key={item.id} className="border border-[var(--border)] p-4"><div className="flex justify-between gap-2"><strong className="text-sm">{item.title}</strong>{!item.readAt && <button type="button" onClick={() => void markRead(item.id)} className="text-xs underline"><Check size={12} className="inline"/> Mark read</button>}</div><p className="mt-1 text-xs">{item.message}</p><p className="mt-1 text-[11px] text-[color:var(--muted)]">{dateLabel(item.createdAt)}</p>{item.actionUrl && item.actionUrl.startsWith("/") && <Link to={item.actionUrl} className="mt-2 inline-block text-xs underline">View details</Link>}</article>)}
      </div>}
    </section>
  );
};
