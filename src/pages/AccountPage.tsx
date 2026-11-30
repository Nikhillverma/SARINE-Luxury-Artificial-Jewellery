import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, CheckCircle2, Clock3, Package, RefreshCw, ShieldCheck, Truck } from "lucide-react";
import { CustomerAuthPanel } from "../components/CustomerAuthPanel";
import { CustomerIdentityLink } from "../components/account/CustomerIdentityLink";
import { CustomerAddressBook } from "../components/account/CustomerAddressBook";
import { CustomerAccountCentrePanel } from "../components/account/CustomerAccountCentrePanel";
import { customerAuthService, type CustomerAccountOrder } from "../services/customerAuthService";
import type { CustomerIdentity } from "../types/customer";
import { formatInr } from "../utils/currency";
import { AccountSidebar } from "../components/account/AccountSidebar";
import { MySupportSection } from "../components/account/MySupportSection";
import { ReturnsExchangesSection } from "../components/account/ReturnsExchangesSection";
import { CustomerSecuritySection } from "../components/account/CustomerSecuritySection";
import { CommunicationPreferencesSection } from "../components/account/CommunicationPreferencesSection";
import { CustomerProfileSection } from "../components/account/CustomerProfileSection";
import { CustomerProductFeaturesSection } from "../components/account/CustomerProductFeaturesSection";
import { CustomerStylePreferencesSection, JewelleryCareGuideSection } from "../components/account/CustomerStyleCareSections";
import { productService } from "../services";
import { useCart } from "../context/CartContext";
import { useWishlist } from "../context/WishlistContext";

type ReturnType = "return" | "exchange";

const statusLabel = (status: string) => status.replace(/_/g, " ").replace(/\b\w/g, letter => letter.toUpperCase());
const formatDate = (value?: string) => {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

export const AccountPage: React.FC = () => {
  const [customer, setCustomer] = useState<CustomerIdentity | null>(null);
  const { addItem, openDrawer } = useCart();
  const { syncWithAccount, disconnectAccount } = useWishlist();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [orders, setOrders] = useState<CustomerAccountOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");
  const [busyOrder, setBusyOrder] = useState("");
  const [returnOrder, setReturnOrder] = useState("");
  const [returnType, setReturnType] = useState<ReturnType>("return");
  const [returnReason, setReturnReason] = useState("Item arrived damaged or scratched");
  const [returnNotes, setReturnNotes] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  type AccountSection = "overview" | "profile" | "orders" | "addresses" | "wishlist" | "tracking" | "reviews" | "rewards" | "vouchers" | "notifications" | "returns" | "support" | "security" | "preferences" | "product-tools" | "style-preferences" | "care-guide";
  const [activeSection, setActiveSection] = useState<AccountSection>("overview");

  useEffect(() => {
    const syncSection = () => {
      const match = window.location.hash.match(/^#account-page-(overview|profile|orders|addresses|wishlist|tracking|reviews|rewards|vouchers|notifications|returns|support|security|preferences|product-tools|style-preferences|care-guide)$/);
      setActiveSection((match?.[1] as AccountSection) || "overview");
    };
    syncSection();
    window.addEventListener("hashchange", syncSection);
    return () => window.removeEventListener("hashchange", syncSection);
  }, []);

  useEffect(() => {
    let active = true;
    customerAuthService.getSession().then(session => { if (active) setCustomer(session); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError("");
    try {
      const result = await customerAuthService.getOrders();
      setOrders(result);
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : "Unable to load your orders.");
    } finally {
      setOrdersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (customer?.id) void loadOrders();
    else setOrders([]);
  }, [customer?.id, loadOrders]);

  // Keep account wishlist synchronization tied to authentication, not to
  // whichever account tab happens to be mounted.
  useEffect(() => {
    if (!customer?.id) {
      disconnectAccount();
      return;
    }
    let active = true;
    syncWithAccount().catch(err => {
      if (active) setError(err instanceof Error ? err.message : "Unable to sync your wishlist.");
    });
    return () => { active = false; };
  }, [customer?.id, syncWithAccount, disconnectAccount]);

  const handleAuthenticated = useCallback((identity: CustomerIdentity) => {
    setCustomer(identity);
    setError("");
  }, []);

  const handleLogout = async () => {
    setError("");
    try {
      await customerAuthService.logout();
      setCustomer(null);
      setOrders([]);
      setActionMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to sign out. Please try again.");
    }
  };

  const handleReorder = async (order: CustomerAccountOrder) => {
    setBusyOrder(`reorder-${order.orderNumber}`);
    setActionMessage("");
    setOrdersError("");
    try {
      const productIds = [...new Set(order.lines.map(line => line.productId).filter(Boolean))];
      const [artificialProducts, demiFineProducts] = await Promise.all([
        productService.getProductsByIds(productIds, { includeAll: true, productCollection: "artificial" }),
        productService.getProductsByIds(productIds, { includeAll: true, productCollection: "demi-fine" })
      ]);
      const products = [...artificialProducts, ...demiFineProducts];
      const byId = new Map(products.map(product => [product.id, product]));
      let added = 0;
      let skipped = 0;
      for (const line of order.lines) {
        const product = byId.get(line.productId);
        if (!product || product.status !== "active") { skipped += 1; continue; }
        if (product.variants?.length) {
          const variant = product.variants.find(item => item.id === line.variantId && item.status === "active");
          if (!variant || variant.stock <= 0) { skipped += 1; continue; }
          addItem(product, Math.min(line.quantity, variant.stock), variant);
          added += 1;
        } else if (!line.variantId && product.stock > 0) {
          addItem(product, Math.min(line.quantity, product.stock));
          added += 1;
        } else { skipped += 1; }
      }
      if (added > 0) { openDrawer(); setActionMessage(`${added} item line(s) added to your bag${skipped ? `; ${skipped} unavailable or changed item line(s) were skipped` : ""}.`); }
      else setActionMessage("None of the items in this order are currently available to reorder.");
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : "Unable to reorder this purchase.");
    } finally { setBusyOrder(""); }
  };

  const handleDownloadInvoice = (order: CustomerAccountOrder) => {
    const popup = window.open("", "_blank");
    if (!popup) { setOrdersError("Your browser blocked the invoice window. Allow pop-ups for SARINE and try again."); return; }
    const escapeHtml = (value: unknown) => { const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }; return String(value ?? "").replace(/[&<>"']/g, character => entities[character] || character); };
    const money = (value: number) => escapeHtml(formatInr(Number(value) || 0));
    const placed = order.createdAt && Number.isFinite(new Date(order.createdAt).getTime()) ? new Date(order.createdAt).toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "Date unavailable";
    const address = [order.shippingAddress.line1, order.shippingAddress.line2, order.shippingAddress.city, order.shippingAddress.state, order.shippingAddress.pincode].filter(Boolean).join(", ");
    const rows = order.lines.map(line => `<tr><td><strong>${escapeHtml(line.name)}</strong>${line.variantLabel ? `<small>${escapeHtml(line.variantLabel)}</small>` : ""}</td><td>${escapeHtml(line.quantity)}</td><td>${money(line.unitPrice)}</td><td>${money(line.unitPrice * line.quantity)}</td></tr>`).join("");
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>SARINE Order ${escapeHtml(order.orderNumber)}</title><style>body{font-family:Arial,sans-serif;color:#302438;margin:40px;line-height:1.45}header{border-bottom:2px solid #563568;padding-bottom:18px;display:flex;justify-content:space-between}h1{font-family:Georgia,serif;color:#563568;font-size:28px;margin:0}small{display:block;color:#786d7d;margin-top:4px}section{margin:24px 0}.grid{display:grid;grid-template-columns:1fr 1fr;gap:24px}table{width:100%;border-collapse:collapse;margin-top:18px}th,td{padding:12px 8px;border-bottom:1px solid #e8e0eb;text-align:left;font-size:13px}th{background:#f7f0fa;color:#563568}.totals{margin-left:auto;width:min(320px,100%)}.totals div{display:flex;justify-content:space-between;padding:6px 0}.grand{font-size:18px;font-weight:bold;border-top:1px solid #563568;margin-top:8px;padding-top:12px}.note{margin-top:30px;padding:12px;background:#fbf8fc;color:#6f6475;font-size:11px}.actions{margin:24px 0;display:flex;gap:10px}.actions button{padding:10px 18px;border:0;background:#563568;color:white;cursor:pointer}@media print{body{margin:16mm}.actions{display:none}}</style></head><body><header><div><h1>SARINE</h1><small>LUXURY ARTIFICIAL JEWELLERY</small></div><div style="text-align:right"><strong>ORDER INVOICE / RECEIPT</strong><small>${escapeHtml(order.orderNumber)}</small><small>${escapeHtml(placed)}</small></div></header><section class="grid"><div><strong>Customer</strong><p>${escapeHtml(order.customer.name)}<br>${escapeHtml(order.customer.email)}<br>${escapeHtml(order.customer.phone)}</p></div><div><strong>Delivery address</strong><p>${escapeHtml(order.shippingAddress.fullName)}<br>${escapeHtml(address)}<br>Phone: ${escapeHtml(order.shippingAddress.phone)}</p></div></section><section><table><thead><tr><th>Item</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table></section><section class="totals"><div><span>Subtotal</span><strong>${money(order.subtotal)}</strong></div>${Number(order.discountAmount) > 0 ? `<div><span>Discount${order.couponCode ? ` (${escapeHtml(order.couponCode)})` : ""}</span><strong>−${money(order.discountAmount ?? 0)}</strong></div>` : ""}<div><span>Shipping</span><strong>${money(order.shippingFee)}</strong></div><div class="grand"><span>Total</span><strong>${money(order.total)}</strong></div><div><span>Payment</span><strong>${escapeHtml(order.paymentMethod.toUpperCase())} · ${escapeHtml(order.paymentStatus)}</strong></div></section><div class="note">This is an order receipt generated from SARINE’s saved order record. It is not a GST tax invoice. GSTIN, HSN and item-wise tax details are not available in the current order record.</div><div class="actions"><button onclick="window.print()">Print / Save as PDF</button><button onclick="window.close()">Close</button></div></body></html>`;
    popup.document.open(); popup.document.write(html); popup.document.close(); popup.focus();
  };

  const handleCancel = async (order: CustomerAccountOrder) => {
    if (!window.confirm(`Cancel order ${order.orderNumber}? This action cannot be undone.`)) return;
    setBusyOrder(order.orderNumber);
    setActionMessage("");
    setOrdersError("");
    try {
      const result = await customerAuthService.cancelOrder(order.orderNumber, "Cancelled by customer from My Account");
      setActionMessage(result.message || `Order ${order.orderNumber} was cancelled.`);
      await loadOrders();
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : "Unable to cancel this order.");
    } finally {
      setBusyOrder("");
    }
  };

  const handleReturnSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!returnOrder) return;
    setBusyOrder(returnOrder);
    setActionMessage("");
    setOrdersError("");
    try {
      const result = await customerAuthService.requestReturn(returnOrder, returnType, returnReason, returnNotes);
      setActionMessage(result.message || `Your ${returnType} request has been submitted.`);
      setReturnOrder("");
      setReturnNotes("");
      await loadOrders();
    } catch (err) {
      setOrdersError(err instanceof Error ? err.message : "Unable to submit your request.");
    } finally {
      setBusyOrder("");
    }
  };

  if (loading) return <main className="min-h-[60vh] flex items-center justify-center bg-[var(--tint)] text-[var(--plum)]">Loading your SARINE account…</main>;

  return (
    <main id="account-top" className="min-h-screen bg-[#FBF8FC] text-[var(--heading)] font-sans py-7 sm:py-10">
      <div className="site-container max-w-6xl">
        <div className="max-w-6xl mx-auto text-left mb-7 px-1">
          <span className="block text-[10px] uppercase tracking-[0.25em] text-[color:var(--body)] font-medium mb-2">YOUR SARINE SPACE</span>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-[var(--plum)]">My Account</h1>
          <p className="mt-2 text-sm text-[color:var(--body)]">Your jewellery, orders and personal benefits — beautifully organised.</p>
        </div>

        {customer ? (
          <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)] items-start">
            <AccountSidebar customer={customer} orderCount={orders.length} onLogout={handleLogout} error={error} />

            {activeSection === "overview" && <section className="min-w-0 rounded-2xl border border-[#EEE5F1] bg-white p-6 sm:p-8"><p className="text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted)]">Welcome back</p><h2 className="mt-2 font-serif text-2xl text-[var(--plum)]">{customer.name}</h2><p className="mt-2 text-sm text-[color:var(--body)]">Choose a section from the account menu to view your orders, saved details and personal benefits.</p><div className="mt-6 grid gap-3 sm:grid-cols-2"><a href="#account-page-orders" className="rounded-xl border border-[#EEE5F1] bg-[#FBF8FC] p-4 text-sm font-medium text-[#563568] hover:bg-[#F1E8F5]">My Orders <span className="block mt-1 text-xs font-normal text-[#806F88]">{orders.length} orders</span></a><a href="#account-page-wishlist" className="rounded-xl border border-[#EEE5F1] bg-[#FBF8FC] p-4 text-sm font-medium text-[#563568] hover:bg-[#F1E8F5]">My Wishlist <span className="block mt-1 text-xs font-normal text-[#806F88]">View your saved pieces</span></a><a href="#account-page-addresses" className="rounded-xl border border-[#EEE5F1] bg-[#FBF8FC] p-4 text-sm font-medium text-[#563568] hover:bg-[#F1E8F5]">Saved Addresses <span className="block mt-1 text-xs font-normal text-[#806F88]">Manage delivery details</span></a><a href="#account-page-vouchers" className="rounded-xl border border-[#EEE5F1] bg-[#FBF8FC] p-4 text-sm font-medium text-[#563568] hover:bg-[#F1E8F5]">My Vouchers <span className="block mt-1 text-xs font-normal text-[#806F88]">See your personal vouchers</span></a></div></section>}
            {activeSection === "orders" && <section id="orders" className="min-w-0 scroll-mt-24">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted)]">Your purchases</p>
                  <h2 className="font-serif text-2xl text-[var(--plum)]">Order History</h2>
                </div>
                <button type="button" onClick={() => void loadOrders()} disabled={ordersLoading} className="inline-flex items-center gap-2 min-h-10 px-3 border border-[#DCCCE5] bg-white text-xs text-[var(--plum)] transition-colors hover:bg-[#E9DDF0] hover:border-[#B69ACF] hover:text-[#563568] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8061A0] disabled:opacity-50"><RefreshCw size={13} className={ordersLoading ? "animate-spin" : ""}/> Refresh orders</button>
              </div>

              {actionMessage && <div role="status" className="mb-4 p-3 border border-emerald-200 bg-emerald-50 text-sm text-emerald-800">{actionMessage}</div>}
              {ordersError && <div role="alert" className="mb-4 p-3 border border-red-200 bg-red-50 text-sm text-red-700">{ordersError}</div>}

              {ordersLoading && !orders.length ? (
                <div className="bg-white border border-[var(--border)] p-10 text-center text-sm text-[color:var(--body)]">Loading your orders…</div>
              ) : orders.length === 0 ? (
                <div className="bg-white border border-[var(--border)] p-8 sm:p-12 text-center">
                  <Package size={30} className="mx-auto text-[var(--gold)]"/>
                  <h3 className="mt-4 font-serif text-xl text-[var(--plum)]">Your story with SARINE starts here</h3>
                  <p className="mt-2 text-sm text-[color:var(--body)]">Orders placed while signed in will appear here.</p>
                  <Link to="/shop" className="inline-flex items-center gap-2 mt-5 px-6 min-h-11 bg-[var(--plum)] text-white text-xs uppercase tracking-wider">Explore jewellery <ArrowRight size={14}/></Link>
                  <p className="mt-4 text-[11px] text-[color:var(--muted)]">If you checked out as a guest, use Track Your Order with your order number and mobile number.</p>
                  <Link to="/track-order" className="text-xs text-[var(--plum)] underline underline-offset-4">Track a guest order</Link>
                </div>
              ) : (
                <div className="space-y-4">
                  {orders.map(order => {
                    const canCancel = ["placed", "confirmed", "processing", "packed", "awaiting_payment"].includes(order.orderStatus);
                    const canRequestReturn = order.orderStatus === "delivered" && order.returnStatus !== "pending" && order.returnStatus !== "approved";
                    return (
                      <article key={order.orderNumber} className="bg-white border border-[var(--border)] p-5 sm:p-6">
                        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border)]">
                          <div>
                            <p className="text-[10px] uppercase tracking-[0.16em] text-[color:var(--muted)]">Order reference</p>
                            <h3 className="font-serif text-xl text-[var(--plum)]">{order.orderNumber}</h3>
                            <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[color:var(--body)]"><CalendarDays size={12}/>{formatDate(order.createdAt)}</p>
                          </div>
                          <div className="text-right">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[var(--tint)] text-[var(--plum)] text-[11px]">{order.orderStatus === "delivered" ? <CheckCircle2 size={12}/> : order.orderStatus === "shipped" ? <Truck size={12}/> : <Clock3 size={12}/>} {statusLabel(order.orderStatus)}</span>
                            <p className="mt-2 font-medium text-sm text-[var(--heading)]">{formatInr(order.total)}</p>
                            <p className="text-[10px] text-[color:var(--muted)]">{order.paymentStatus === "paid" ? "Paid" : statusLabel(order.paymentStatus)} · {order.paymentMethod.toUpperCase()}</p>
                          </div>
                        </div>

                        <div className="py-4 space-y-3">
                          {order.lines.map((line, index) => (
                            <div key={`${order.orderNumber}-${line.productId}-${index}`} className="flex items-center gap-3">
                              {line.image ? <img src={line.image} alt={line.name} className="w-14 h-16 object-cover bg-[var(--tint)]"/> : <div className="w-14 h-16 bg-[var(--tint)] flex items-center justify-center"><Package size={17} className="text-[var(--gold)]"/></div>}
                              <div className="min-w-0 flex-1"><p className="text-sm text-[var(--heading)]">{line.name}</p>{line.variantLabel && <p className="text-[11px] text-[color:var(--muted)]">{line.variantLabel}</p>}<p className="text-xs text-[color:var(--body)] mt-1">Qty {line.quantity} · {formatInr(line.unitPrice)}</p></div>
                            </div>
                          ))}
                        </div>

                        <div className="pt-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
                          <div className="text-xs text-[color:var(--body)]">
                            {order.trackingNumber ? <span>Tracking: {order.trackingNumber}</span> : order.refundNeeded ? <span>Refund review pending: {formatInr(order.refundAmount)}</span> : <span>{order.lines.length} item line(s)</span>}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button type="button" onClick={() => handleDownloadInvoice(order)} className="min-h-9 px-3 border border-[#DCCCE5] text-xs text-[#563568] hover:bg-[#F7F0FA]">Download Invoice</button>
                            <button type="button" disabled={busyOrder === `reorder-${order.orderNumber}`} onClick={() => void handleReorder(order)} className="min-h-9 px-3 border border-[#DCCCE5] text-xs text-[#563568] hover:bg-[#F7F0FA] disabled:opacity-50">{busyOrder === `reorder-${order.orderNumber}` ? "Adding…" : "Reorder"}</button>
                            {order.trackingUrl && <a href={order.trackingUrl} target="_blank" rel="noreferrer" className="min-h-9 px-3 border border-[var(--gold)] inline-flex items-center text-xs text-[var(--plum)]">Courier tracking</a>}
                            {canCancel && <button type="button" disabled={busyOrder === order.orderNumber} onClick={() => void handleCancel(order)} className="min-h-9 px-3 border border-[var(--border)] text-xs text-[color:var(--body)] disabled:opacity-50">{busyOrder === order.orderNumber ? "Please wait…" : "Cancel order"}</button>}
                            {canRequestReturn && <button type="button" onClick={() => { setReturnOrder(order.orderNumber); setReturnType("return"); setReturnReason("Item arrived damaged or scratched"); setReturnNotes(""); }} className="min-h-9 px-3 bg-[var(--plum)] text-white text-xs inline-flex items-center gap-1"><RefreshCw size={12}/> Return / Exchange</button>}
                          </div>
                        </div>
                        {order.cancellationReason && <p className="mt-3 text-xs text-[color:var(--body)]">Cancellation reason: {order.cancellationReason}</p>}
                        {order.returnStatus && order.returnStatus !== "none" && <p className="mt-2 text-xs text-[color:var(--body)]">Return status: {statusLabel(order.returnStatus)}</p>}
                      </article>
                    );
                  })}
                </div>
              )}
              <div className="mt-6">
                <CustomerAccountCentrePanel customer={customer} orders={orders} activeTab="reviews" standalone showReviewComposer />
              </div>
            </section>}
            {activeSection === "profile" && <CustomerProfileSection customer={customer} onUpdated={setCustomer} />}
            {activeSection === "style-preferences" && <CustomerStylePreferencesSection />}
            {activeSection === "care-guide" && <JewelleryCareGuideSection />}
            {activeSection === "addresses" && <section className="min-w-0"><CustomerAddressBook /></section>}
            {activeSection === "returns" && <ReturnsExchangesSection orders={orders} onRefreshOrders={loadOrders} />}
            {activeSection === "support" && <MySupportSection orders={orders} />}
            {activeSection === "security" && <div className="min-w-0 space-y-5"><CustomerIdentityLink customer={customer} onUpdated={setCustomer} /><CustomerSecuritySection /></div>}
            {activeSection === "preferences" && <CommunicationPreferencesSection />}
            {activeSection === "product-tools" && <CustomerProductFeaturesSection />}
            {["wishlist", "tracking", "reviews", "rewards", "vouchers", "notifications"].includes(activeSection) && <CustomerAccountCentrePanel customer={customer} orders={orders} activeTab={activeSection as "wishlist" | "tracking" | "reviews" | "rewards" | "vouchers" | "notifications"} standalone /> }
          </div>
        ) : (
          <section className="max-w-xl mx-auto bg-white border border-[var(--border)] shadow-sm p-6 sm:p-10">
            <CustomerAuthPanel onAuthenticated={handleAuthenticated}/>
          </section>
        )}

        {returnOrder && customer && (
          <div className="fixed inset-0 z-[80] bg-black/40 p-4 flex items-center justify-center" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setReturnOrder(""); }}>
            <form onSubmit={handleReturnSubmit} className="w-full max-w-md bg-white p-6 sm:p-8 shadow-xl" role="dialog" aria-modal="true" aria-labelledby="return-dialog-title">
              <h2 id="return-dialog-title" className="font-serif text-2xl text-[var(--plum)]">Return or exchange</h2>
              <p className="mt-1 text-xs text-[color:var(--body)]">Order {returnOrder}. Requests are accepted within 7 days of delivery.</p>
              <label className="block mt-5 text-xs text-[color:var(--body)]">Request type
                <select value={returnType} onChange={event => setReturnType(event.target.value as ReturnType)} className="mt-1 w-full min-h-11 border border-[var(--border)] px-3 bg-white text-sm text-[var(--heading)]"><option value="return">Return</option><option value="exchange">Exchange</option></select>
              </label>
              <label className="block mt-3 text-xs text-[color:var(--body)]">Reason
                <select value={returnReason} onChange={event => setReturnReason(event.target.value)} className="mt-1 w-full min-h-11 border border-[var(--border)] px-3 bg-white text-sm text-[var(--heading)]"><option>Item arrived damaged or scratched</option><option>Wrong item received</option><option>Item differs from description</option><option>Quality concern</option><option>Other</option></select>
              </label>
              <label className="block mt-3 text-xs text-[color:var(--body)]">Additional details (optional)
                <textarea value={returnNotes} onChange={event => setReturnNotes(event.target.value)} maxLength={2000} rows={3} className="mt-1 w-full border border-[var(--border)] p-3 text-sm text-[var(--heading)] resize-y"/>
              </label>
              <div className="mt-5 flex gap-2">
                <button type="button" onClick={() => setReturnOrder("")} className="flex-1 min-h-11 border border-[#DCCCE5] bg-white text-xs text-[var(--plum)] transition-colors hover:bg-[#E9DDF0] hover:border-[#B69ACF] hover:text-[#563568] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8061A0]">Go back</button>
                <button type="submit" disabled={Boolean(busyOrder)} className="flex-1 min-h-11 border border-[#563568] bg-[#563568] text-white text-xs transition-colors hover:bg-[#6A4A7B] hover:border-[#6A4A7B] hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B69ACF] disabled:opacity-50">{busyOrder ? "Submitting…" : "Submit request"}</button>
              </div>
            </form>
          </div>
        )}
        <p className="mt-7 text-center text-xs text-[color:var(--body)]">Need help? <Link to="/contact" className="text-[var(--plum)] underline">Contact SARINE</Link></p>
      </div>
    </main>
  );
};
