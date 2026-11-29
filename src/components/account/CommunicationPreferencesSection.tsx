import React, { useEffect, useState } from "react";
import { customerAccountService, type CustomerCommunicationPreferences } from "../../services/customerAccountService";

const options: Array<{ key: keyof Omit<CustomerCommunicationPreferences, "updatedAt">; title: string; description: string }> = [
  { key: "marketingEmail", title: "SARINE emails", description: "New collections, launches, offers and selected brand updates." },
  { key: "marketingSms", title: "Promotional SMS", description: "Occasional offers and important promotional announcements by text." },
  { key: "productAlertsEmail", title: "Product alerts by email", description: "Restock and product availability alerts when these services are available." },
  { key: "productAlertsSms", title: "Product alerts by SMS", description: "Restock and product availability alerts by text when available." }
];

export const CommunicationPreferencesSection: React.FC = () => {
  const [preferences, setPreferences] = useState<CustomerCommunicationPreferences>({
    marketingEmail: false, marketingSms: false, productAlertsEmail: false, productAlertsSms: false, updatedAt: null
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    customerAccountService.getCommunicationPreferences()
      .then(value => { if (active) setPreferences(value); })
      .catch(err => { if (active) setError(err instanceof Error ? err.message : "Unable to load your preferences."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const save = async () => {
    setSaving(true); setError(""); setNotice("");
    try {
      const saved = await customerAccountService.saveCommunicationPreferences(preferences);
      setPreferences(saved);
      setNotice("Your communication preferences have been saved.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save your preferences."); }
    finally { setSaving(false); }
  };

  return (
    <section className="min-w-0 rounded-2xl border border-[#EEE5F1] bg-white p-5 sm:p-7">
      <p className="text-[10px] uppercase tracking-[0.2em] text-[#806F88]">Your choices</p>
      <h2 className="mt-1 font-serif text-2xl text-[#4A1D5C]">Communication Preferences</h2>
      <p className="mt-2 text-sm text-[#5A4F5E]">Choose what you would like to receive from SARINE. You can update these choices at any time.</p>

      {loading ? <p className="py-10 text-center text-sm text-[#806F88]">Loading your preferences…</p> : (
        <>
          <div className="mt-6 divide-y divide-[#EEE5F1] border-y border-[#EEE5F1]">
            {options.map(option => <label key={option.key} className="flex cursor-pointer items-start justify-between gap-4 py-5">
              <span className="min-w-0">
                <span className="block text-sm font-medium text-[#2B1A33]">{option.title}</span>
                <span className="mt-1 block text-xs leading-5 text-[#5A4F5E]">{option.description}</span>
              </span>
              <input type="checkbox" checked={preferences[option.key]} onChange={e => setPreferences(previous => ({ ...previous, [option.key]: e.target.checked }))} className="mt-1 h-5 w-5 shrink-0 accent-[#4A1D5C]"/>
            </label>)}
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => void save()} disabled={saving} className="min-h-11 bg-[#4A1D5C] px-6 text-xs font-medium text-white transition-colors hover:bg-[#613775] disabled:opacity-50">{saving ? "Saving…" : "Save preferences"}</button>
            {preferences.updatedAt && <span className="text-[11px] text-[#806F88]">Last updated {new Date(preferences.updatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>}
          </div>
        </>
      )}
      <div className="mt-6 rounded-lg bg-[#F7F0FA] p-4">
        <p className="text-xs font-medium text-[#4A1D5C]">Order and account service messages</p>
        <p className="mt-1 text-xs leading-5 text-[#5A4F5E]">Essential messages about orders, payments, delivery, returns and account security are separate from marketing preferences and may still be sent when needed to provide your service.</p>
      </div>
      <p className="mt-4 text-[11px] leading-5 text-[#806F88]">Promotional and product-alert choices are off by default. Product alerts will only be sent after the relevant alert feature and delivery channel are enabled.</p>
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-4 rounded-lg border border-[#E5D9EA] bg-[#F7F0FA] p-3 text-xs text-[#4A1D5C]">{notice}</p>}
    </section>
  );
};
