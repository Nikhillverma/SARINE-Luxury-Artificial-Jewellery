import React, { useEffect, useState } from "react";
import { BellRing, Mail, MessageSquare, Save } from "lucide-react";
import { customerAccountSettingsService, type CustomerPreferences } from "../../services/customerAccountSettingsService";

const defaults: CustomerPreferences = { emailOrderUpdates: true, smsOrderUpdates: false, emailPromotions: false, smsPromotions: false, updatedAt: null };

export const CommunicationPreferencesSection: React.FC = () => {
  const [preferences, setPreferences] = useState<CustomerPreferences>(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    customerAccountSettingsService.getPreferences().then(value => { if (active) setPreferences(value); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : "Unable to load communication preferences."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const toggle = (key: keyof CustomerPreferences) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setPreferences(current => ({ ...current, [key]: event.target.checked }));
    setNotice("");
  };
  const save = async () => {
    setSaving(true); setError(""); setNotice("");
    try { setPreferences(await customerAccountSettingsService.savePreferences(preferences)); setNotice("Your communication preferences have been saved."); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to save your preferences."); }
    finally { setSaving(false); }
  };

  const row = (key: keyof CustomerPreferences, title: string, description: string, Icon: React.ComponentType<{size?: number; className?: string}>) =>
    <label className="flex items-start gap-3 border border-[#EEE7F0] p-4 cursor-pointer"><Icon size={18} className="mt-0.5 text-[#8061A0]"/><span className="min-w-0 flex-1"><span className="block text-sm font-medium text-[#2B1A33]">{title}</span><span className="mt-1 block text-xs leading-5 text-[#806F88]">{description}</span></span><input type="checkbox" checked={Boolean(preferences[key])} onChange={toggle(key)} className="mt-1 h-4 w-4 accent-[#563568]"/></label>;

  return <section className="border border-[#E9E0EC] bg-white p-5 sm:p-7">
    <div className="flex items-start gap-3"><BellRing className="mt-1 text-[#8061A0]" size={22}/><div><h2 className="font-serif text-2xl text-[#4A1D5C]">Communication Preferences</h2><p className="mt-1 text-sm text-[#6B5E70]">Choose the updates you would like to receive from SARINE.</p></div></div>
    {error && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="mt-4 text-sm text-emerald-700">{notice}</p>}
    {loading ? <p className="mt-5 text-sm text-[#6B5E70]">Loading your preferences…</p> : <>
      <div className="mt-6"><p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#806F88]">Order & account updates</p><div className="space-y-2">
        {row("emailOrderUpdates", "Email updates", "Order confirmations, dispatch and delivery information by email.", Mail)}
        {row("smsOrderUpdates", "SMS updates", "Order and delivery updates by text message when SMS delivery is enabled.", MessageSquare)}
      </div></div>
      <div className="mt-6"><p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#806F88]">Offers & promotions</p><div className="space-y-2">
        {row("emailPromotions", "Promotional emails", "New collections, launches and selected SARINE offers by email.", Mail)}
        {row("smsPromotions", "Promotional SMS", "Selected launches and offers by text message when SMS delivery is enabled.", MessageSquare)}
      </div></div>
      <p className="mt-4 text-[11px] leading-5 text-[#806F88]">Promotional messages are optional and off by default. Saving a preference records your choice; it does not activate a delivery channel that SARINE has not configured.</p>
      <button type="button" disabled={saving} onClick={() => void save()} className="mt-5 inline-flex min-h-11 items-center gap-2 bg-[#563568] px-5 text-xs font-medium text-white hover:bg-[#6A4A7B] disabled:opacity-50"><Save size={15}/>{saving ? "Saving…" : "Save preferences"}</button>
    </>}
  </section>;
};
