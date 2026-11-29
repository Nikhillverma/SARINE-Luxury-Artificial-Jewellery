import React, { useEffect, useState } from "react";
import { Bell, Check, RefreshCw, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { customerAccountService, CustomerNotificationRecord } from "../../services/customerAccountService";

export const NotificationsSection: React.FC = () => {
  const [notifications, setNotifications] = useState<CustomerNotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await customerAccountService.getNotifications();
      setNotifications(result.notifications);
      setUnreadCount(result.unreadCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load notifications.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void refresh(); }, []);

  const markRead = async (id: string) => {
    try {
      await customerAccountService.markNotificationRead(id);
      setNotifications(previous => previous.map(item => item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
      setUnreadCount(previous => Math.max(0, previous - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update notification.");
    }
  };

  return (
    <section className="bg-white p-6 sm:p-8 border border-[#E7DCEB] rounded-xs shadow-xs space-y-6 animate-fadeIn">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-serif text-xl sm:text-2xl text-[#302438]">Notifications</h3>
          <p className="text-xs sm:text-sm text-[#6F6475] mt-1">{unreadCount} unread notifications</p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="min-h-[44px] px-3 border border-[#E7DCEB] text-[#563568] text-xs flex items-center gap-2 rounded-xs disabled:opacity-50"><RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Refresh</button>
      </div>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
      {loading ? <p className="text-xs text-[#6F6475] py-8 text-center">Loading notifications…</p> : notifications.length === 0 ? (
        <div className="p-8 text-center border border-dashed border-[#D9C9E1] rounded-xs space-y-2">
          <Bell size={22} className="mx-auto text-[#563568]" />
          <h4 className="font-serif text-base text-[#302438]">You're all caught up</h4>
          <p className="text-xs text-[#6F6475]">Order, delivery, voucher and account updates will appear here when SARINE sends them.</p>
        </div>
      ) : notifications.map(item => (
        <article key={item.id} className={`p-4 border rounded-xs flex items-start gap-3 ${item.readAt ? "border-[#E7DCEB]" : "border-[#B69ACF] bg-[#FAF5FC]/60"}`}>
          <Bell size={16} className="text-[#563568] shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-medium text-[#302438]">{item.title}</h4>
              {!item.readAt && <span className="text-[9px] uppercase tracking-wide text-[#563568]">New</span>}
            </div>
            <p className="text-xs text-[#6F6475]">{item.message}</p>
            {item.createdAt && <p className="text-[10px] text-[#6F6475]">{new Date(item.createdAt).toLocaleString("en-IN")}</p>}
            {item.actionUrl && /^\/(?!\/)/.test(item.actionUrl) && <Link to={item.actionUrl} className="text-xs text-[#563568] inline-flex items-center gap-1">View details <ExternalLink size={11} /></Link>}
          </div>
          {!item.readAt && <button type="button" onClick={() => void markRead(item.id)} aria-label="Mark as read" className="min-w-[40px] min-h-[40px] flex items-center justify-center border border-[#D9C9E1] rounded-xs text-[#563568]"><Check size={15} /></button>}
        </article>
      ))}
    </section>
  );
};
