import React, { useCallback, useEffect, useState } from "react";
import { Bell, BellOff, Eye, TrendingDown } from "lucide-react";
import { Link } from "react-router-dom";
import { ProductCard } from "../ProductCard";
import { productService } from "../../services";
import { customerAccountService, type CustomerProductAlert } from "../../services/customerAccountService";
import type { Product } from "../../types/product";
import { formatInr } from "../../utils/currency";

const LOCAL_RECENT_KEY = "sarine_recently_viewed_v1";

export const CustomerProductFeaturesSection: React.FC = () => {
  const [recentProducts, setRecentProducts] = useState<Product[]>([]);
  const [alerts, setAlerts] = useState<CustomerProductAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ids, alertRows] = await Promise.all([
        customerAccountService.getRecentlyViewed(),
        customerAccountService.getProductAlerts()
      ]);
      const localIds: string[] = (() => {
        try { const parsed = JSON.parse(localStorage.getItem(LOCAL_RECENT_KEY) || "[]"); return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : []; }
        catch { return []; }
      })();
      const orderedIds = [...new Set([...ids, ...localIds])].slice(0, 12);
      const [artificialProducts, demiFineProducts] = await Promise.all([\n        productService.getProductsByIds(orderedIds, { includeAll: true, productCollection: "artificial" }),\n        productService.getProductsByIds(orderedIds, { includeAll: true, productCollection: "demi-fine" })\n      ]);\n      const products = [...artificialProducts, ...demiFineProducts];
      const byId = new Map(products.map(product => [product.id, product]));
      setRecentProducts(orderedIds.map(id => byId.get(id)).filter((item): item is Product => Boolean(item)));
      setAlerts(alertRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load your product activity.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const removeAlert = async (id: string) => {
    setRemoving(id);
    setError("");
    try {
      await customerAccountService.removeProductAlert(id);
      setAlerts(current => current.filter(alert => alert.id !== id));
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to remove this alert."); }
    finally { setRemoving(""); }
  };

  return (
    <section className="min-w-0 space-y-6">
      <div className="rounded-2xl border border-[#EEE5F1] bg-white p-5 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted)]">Your browsing journey</p>
            <h2 className="mt-1 flex items-center gap-2 font-serif text-2xl text-[var(--plum)]"><Eye size={20}/> Recently Viewed</h2>
            <p className="mt-2 text-sm text-[color:var(--body)]">Pieces you’ve explored recently, saved to your SARINE account.</p>
          </div>
          <button type="button" onClick={() => void load()} disabled={loading} className="min-h-10 border border-[#DCCCE5] px-3 text-xs text-[#563568] hover:bg-[#F7F0FA] disabled:opacity-50">Refresh</button>
        </div>
        {loading && <p className="mt-5 text-sm text-[color:var(--body)]">Loading your recently viewed pieces…</p>}
        {!loading && recentProducts.length === 0 && <div className="mt-5 rounded-xl bg-[#FBF8FC] p-6 text-center"><p className="font-serif text-lg text-[#563568]">Your next favourite is waiting</p><p className="mt-1 text-xs text-[color:var(--body)]">Products you view will appear here.</p><Link to="/shop" className="mt-4 inline-flex min-h-10 items-center bg-[#563568] px-5 text-xs font-semibold text-white hover:bg-[#6A4A7B]">Explore jewellery</Link></div>}
        {!loading && recentProducts.length > 0 && <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">{recentProducts.map(product => <ProductCard key={product.id} product={product}/>)}</div>}
      </div>

      <div className="rounded-2xl border border-[#EEE5F1] bg-white p-5 sm:p-7">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted)]">Stay in the know</p>
          <h2 className="mt-1 flex items-center gap-2 font-serif text-2xl text-[var(--plum)]"><Bell size={20}/> Product Alerts</h2>
          <p className="mt-2 text-sm text-[color:var(--body)]">We’ll show an alert here when a subscribed piece returns to stock or its price drops.</p>
        </div>
        {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
        {!loading && alerts.length === 0 && <div className="mt-5 rounded-xl bg-[#FBF8FC] p-6 text-center"><BellOff size={22} className="mx-auto text-[#8061A0]"/><p className="mt-3 font-serif text-lg text-[#563568]">No active product alerts</p><p className="mt-1 text-xs text-[color:var(--body)]">Use “Notify Me” or “Alert Me When Price Drops” on a product page to subscribe.</p></div>}
        <div className="mt-5 space-y-3">
          {alerts.map(alert => <article key={alert.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[#EEE5F1] p-3 sm:p-4">
            {alert.image ? <img src={alert.image} alt="" className="h-16 w-16 rounded-lg object-cover"/> : <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-[#F7F0FA]"><Bell size={20} className="text-[#8061A0]"/></div>}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[#46334F]">{alert.productName}</p>
              <p className="mt-1 flex items-center gap-1 text-[11px] text-[#806F88]">{alert.type === "back_in_stock" ? <><Bell size={12}/> Back-in-stock alert</> : <><TrendingDown size={12}/> Price-drop alert</>}</p>
              <p className="mt-1 text-xs text-[#563568]">{alert.isTriggered ? (alert.type === "back_in_stock" ? "Back in stock now" : `Price dropped to ${formatInr(alert.currentPrice)}`) : alert.isAvailable ? (alert.type === "price_drop" ? `Watching from ${formatInr(alert.baselinePrice || 0)} · Current ${formatInr(alert.currentPrice)}` : "Waiting for stock") : "Product currently unavailable"}</p>
            </div>
            <button type="button" disabled={removing === alert.id} onClick={() => void removeAlert(alert.id)} className="min-h-9 border border-[#DCCCE5] px-3 text-xs text-[#563568] hover:bg-[#F7F0FA] disabled:opacity-50">{removing === alert.id ? "Removing…" : "Remove"}</button>
          </article>)}
        </div>
        <p className="mt-4 text-[10px] leading-5 text-[color:var(--muted)]">Product alert status is currently shown inside your SARINE account. Email/SMS delivery will be enabled separately after the messaging provider setup is completed.</p>
      </div>
    </section>
  );
};
