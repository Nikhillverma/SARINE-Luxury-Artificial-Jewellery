import React, { useEffect, useState } from "react";
import { ArrowLeft, Bell, BookOpen, ChevronRight, Eye, Gift, Heart, Headset, LayoutDashboard, LogOut, MapPin, Menu, PackageSearch, RotateCcw, ShieldCheck, SlidersHorizontal, ShoppingBag, Sparkles, Star, Ticket, UserRound, X } from "lucide-react";
import type { CustomerIdentity } from "../../types/customer";

type Props = {
  customer: CustomerIdentity;
  orderCount: number;
  onLogout: () => void | Promise<void>;
  error?: string;
  children?: React.ReactNode;
};

const primaryLinks = [
  { label: "My Orders", href: "#account-page-orders", icon: ShoppingBag },
  { label: "Saved Addresses", href: "#account-page-addresses", icon: MapPin },
  { label: "My Wishlist", href: "#account-page-wishlist", icon: Heart },
  { label: "Order Tracking", href: "#account-page-tracking", icon: PackageSearch },
  { label: "My Reviews", href: "#account-page-reviews", icon: Star },
  { label: "Recently Viewed & Alerts", href: "#account-page-product-tools", icon: Eye },
  { label: "Returns & Exchanges", href: "#account-page-returns", icon: RotateCcw },
];
const profileLinks = [
  { label: "My Profile", href: "#account-page-profile", icon: UserRound },
];
const benefitLinks = [
  { label: "Rewards & Referrals", href: "#account-page-rewards", icon: Gift },
  { label: "My Vouchers", href: "#account-page-vouchers", icon: Ticket },
];
const settingsLinks = [
  { label: "Login & Security", href: "#account-page-security", icon: ShieldCheck },
  { label: "Communication Preferences", href: "#account-page-preferences", icon: SlidersHorizontal },
];
const assistanceLinks = [
  { label: "Notifications", href: "#account-page-notifications", icon: Bell },
  { label: "My Support", href: "#account-page-support", icon: Headset },
  { label: "Style Preferences", href: "#account-page-style-preferences", icon: Sparkles },
  { label: "Jewellery Care Guide", href: "#account-page-care-guide", icon: BookOpen },
];

export const AccountSidebar: React.FC<Props> = ({ customer, orderCount, onLogout, error, children }) => {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const navigateToAccountTop = (event: React.MouseEvent<HTMLAnchorElement>) => {
    // Prevent the browser's native hash jump from overriding the page scroll.
    event.preventDefault();
    const href = event.currentTarget.getAttribute("href");
    if (href) {
      window.history.pushState(null, "", href);
      // AccountPage listens for hashchange to select the requested section.
      window.dispatchEvent(new Event("hashchange"));
    }
    close();
    requestAnimationFrame(() => {
      const accountTop = document.getElementById("account-top");
      if (!accountTop) return;
      const top = accountTop.getBoundingClientRect().top + window.scrollY - 96;
      window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    });
  };

  useEffect(() => {
    if (window.matchMedia("(max-width: 1023px)").matches) setOpen(true);
  }, []);

  const linkClass = "group flex min-h-10 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-[#594B60] transition-colors hover:bg-[#E9DDF0] hover:text-[#563568] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8061A0]";
  const content = (
    <aside className="flex h-auto min-h-full flex-col rounded-2xl border border-[#EEE5F1] bg-[#F7F0FA] p-4 sm:p-5 shadow-[0_8px_30px_rgba(86,53,104,0.05)] lg:h-full lg:min-h-[620px]">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#E4D5EF] font-serif text-xl text-[#563568]">{customer.name.trim().charAt(0).toUpperCase()}</div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-[#46334F]">{customer.name}</p>
          <p className="break-all text-xs text-[#806F88]">{customer.email || customer.phone}</p>
        </div>
        <button type="button" onClick={close} aria-label="Close account menu" className="rounded-lg p-2 text-[#806F88] hover:bg-[#E9DDF0] hover:text-[#563568] lg:hidden"><X size={18}/></button>
      </div>
      {customer.email && customer.phone && <p className="mt-1 pl-14 text-xs text-[#806F88]">{customer.phone}</p>}
      <div className="mt-5 border-t border-[#E5D9EA] pt-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#806F88]">My SARINE</p>
        <div className="mt-3 flex items-center justify-between text-sm"><span className="text-[#806F88]">Orders</span><strong className="text-[#563568]">{orderCount}</strong></div>
        <nav aria-label="My SARINE navigation" className="mt-3">
          <a href="#account-page-overview" onClick={navigateToAccountTop} className={linkClass}><LayoutDashboard size={17} className="shrink-0 text-[#8061A0]"/><span className="flex-1">Overview</span><ChevronRight size={15} className="text-[#A18DAA]"/></a>
        </nav>
      </div>
      {children}
      <div className="mt-3 border-t border-[#E5D9EA] pt-3 lg:mt-5 lg:pt-4">
        <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#806F88]">My Account</p>
        <nav aria-label="Profile navigation" className="space-y-1">
          {profileLinks.map(({ label, href, icon: Icon }) => <a key={label} href={href} onClick={navigateToAccountTop} className={linkClass}><Icon size={17} className="shrink-0 text-[#8061A0]"/><span className="flex-1">{label}</span><ChevronRight size={15} className="text-[#A18DAA]"/></a>)}
        </nav>
      </div>
      <div className="mt-3 border-t border-[#E5D9EA] pt-3 lg:mt-5 lg:pt-4">
        <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#806F88]">My Shopping</p>
        <nav aria-label="Account navigation" className="space-y-1">
          {primaryLinks.map(({ label, href, icon: Icon }) => <a key={label} href={href} onClick={navigateToAccountTop} className={linkClass}><Icon size={17} className="shrink-0 text-[#8061A0]"/><span className="flex-1">{label}</span><ChevronRight size={15} className="text-[#A18DAA]"/></a>)}
        </nav>
      </div>
      {/* Mobile: keep the three requested groups as clear, accessible dropdowns. */}
      <div className="mt-3 space-y-2 lg:hidden">
        {[
          { title: "My Benefits", links: benefitLinks },
          { title: "Account Settings", links: settingsLinks },
          { title: "Assistance", links: assistanceLinks },
        ].map(({ title, links }) => (
          <details key={title} onToggle={event => {
            if (!event.currentTarget.open) return;
            const section = event.currentTarget;
            const sidebar = document.getElementById("mobile-account-sidebar");
            if (!sidebar) return;
            requestAnimationFrame(() => {
              const targetTop = section.getBoundingClientRect().top - sidebar.getBoundingClientRect().top + sidebar.scrollTop - 12;
              sidebar.scrollTo({ top: targetTop, behavior: "smooth" });
            });
          }} className="overflow-hidden rounded-xl border border-[#E5D9EA] bg-[#F7F0FA]">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#563568] marker:hidden [&::-webkit-details-marker]:hidden">
              <span>{title}</span>
              <ChevronRight size={16} className="shrink-0 text-[#8061A0] transition-transform [details[open]_&]:rotate-90"/>
            </summary>
            <nav aria-label={`${title} navigation`} className="space-y-1 border-t border-[#E5D9EA] px-2 py-2">
              {links.map(({ label, href, icon: Icon }) => (
                <a key={label} href={href} onClick={navigateToAccountTop} className="group flex min-h-11 w-full items-center gap-3 rounded-lg bg-[#F7F0FA] px-3 py-2 text-left text-sm font-medium text-[#594B60] opacity-100 transition-colors hover:bg-[#E9DDF0] hover:text-[#563568] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8061A0]">
                  <Icon size={17} className="shrink-0 text-[#8061A0] opacity-100"/>
                  <span className="flex-1 opacity-100">{label}</span>
                  <ChevronRight size={15} className="shrink-0 text-[#A18DAA] opacity-100"/>
                </a>
              ))}
            </nav>
          </details>
        ))}
      </div>
      {/* Desktop: preserve the existing expanded sidebar groups and layout. */}
      <div className="hidden lg:block">
        <div className="mt-5 border-t border-[#E5D9EA] pt-4">
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#806F88]">My Benefits</p>
          <nav aria-label="Rewards and support navigation" className="space-y-1">
            {benefitLinks.map(({ label, href, icon: Icon }) => <a key={label} href={href} onClick={navigateToAccountTop} className={linkClass}><Icon size={17} className="shrink-0 text-[#8061A0]"/><span className="flex-1">{label}</span><ChevronRight size={15} className="text-[#A18DAA]"/></a>)}
          </nav>
        </div>
        <div className="mt-5 border-t border-[#E5D9EA] pt-4">
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#806F88]">Account Settings</p>
          <nav aria-label="Account security and preferences" className="space-y-1">
            {settingsLinks.map(({ label, href, icon: Icon }) => <a key={label} href={href} onClick={navigateToAccountTop} className={linkClass}><Icon size={17} className="shrink-0 text-[#8061A0]"/><span className="flex-1">{label}</span><ChevronRight size={15} className="text-[#A18DAA]"/></a>)}
          </nav>
        </div>
        <div className="mt-5 border-t border-[#E5D9EA] pt-4">
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#806F88]">Assistance</p>
          <nav aria-label="Assistance navigation" className="space-y-1">
            {assistanceLinks.map(({ label, href, icon: Icon }) => <a key={label} href={href} onClick={navigateToAccountTop} className={linkClass}><Icon size={17} className="shrink-0 text-[#8061A0]"/><span className="flex-1">{label}</span><ChevronRight size={15} className="text-[#A18DAA]"/></a>)}
          </nav>
        </div>
      </div>
      <div className="mt-auto pt-5">
        <div className="border-t border-[#E5D9EA] pt-4">
          <button type="button" onClick={() => { close(); void onLogout(); }} className="flex min-h-11 w-full items-center gap-3 rounded-lg bg-[#FCEFF0] px-3 text-sm font-semibold text-[#A45C68] transition-colors hover:bg-[#F7E1E4] hover:text-[#8F4654] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C98D98]"><LogOut size={17}/>Sign Out</button>
          {error && <p role="alert" className="mt-3 text-xs text-red-700">{error}</p>}
        </div>
      </div>
      <button type="button" onClick={close} className="mt-4 flex min-h-11 w-full items-center gap-2 rounded-lg border border-[#DCCCE5] bg-white px-3 text-sm font-semibold text-[#563568] transition-colors hover:bg-[#E9DDF0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8061A0] lg:hidden"><ArrowLeft size={17}/>Back to account</button>
    </aside>
  );
  return (
    <>
      <div className="mb-1 lg:hidden">
        <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="mobile-account-sidebar" className="flex min-h-12 w-full items-center justify-between rounded-xl border border-[#E5D9EA] bg-[#F7F0FA] px-4 text-sm font-semibold text-[#563568] transition-colors hover:bg-[#E9DDF0] hover:text-[#563568] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8061A0]">
          <span className="flex items-center gap-2"><Menu size={18}/> Account menu</span><ChevronRight size={17}/>
        </button>
      </div>
      <div className="hidden lg:block">{content}</div>
      {open && <div className="fixed inset-0 z-[100] lg:hidden">
        <button type="button" aria-label="Close account menu overlay" onClick={close} className="absolute inset-0 bg-[#302337]/35"/>
        <div id="mobile-account-sidebar" className="absolute inset-y-0 left-0 w-[min(88vw,340px)] min-h-full overflow-x-hidden overflow-y-auto bg-[#F7F0FA] shadow-2xl">{content}</div>
      </div>}
    </>
  );
};
