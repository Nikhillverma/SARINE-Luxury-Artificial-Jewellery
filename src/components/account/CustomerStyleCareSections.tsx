import React, { useCallback, useEffect, useState } from "react";
import { BookOpen, Check, Gem, ShieldCheck, Sparkles } from "lucide-react";
import { customerAccountService, type CustomerStylePreferences } from "../../services/customerAccountService";

type PreferenceKey = "categories" | "styles" | "occasions" | "finishes";

const preferenceGroups: Array<{ key: PreferenceKey; title: string; description: string; options: string[] }> = [
  { key: "categories", title: "Jewellery you love", description: "Choose the pieces you naturally reach for.", options: ["Necklaces", "Earrings", "Rings", "Bracelets", "Bangles", "Pendants", "Sets", "Anklets"] },
  { key: "styles", title: "Your style", description: "Select the looks that feel most like you.", options: ["Minimal", "Statement", "Traditional", "Contemporary", "Everyday", "Festive"] },
  { key: "occasions", title: "Your occasions", description: "When do you most often wear jewellery?", options: ["Daily wear", "Work", "Festive", "Wedding", "Party", "Gifting"] },
  { key: "finishes", title: "Finishes & details", description: "Pick the finishes and craftsmanship details you prefer.", options: ["Gold tone", "Rose-gold tone", "Silver tone", "Antique gold tone", "Pearl", "Kundan", "Polki"] }
];

const emptyPreferences: CustomerStylePreferences = { categories: [], styles: [], occasions: [], finishes: [], updatedAt: null };

export const CustomerStylePreferencesSection: React.FC = () => {
  const [preferences, setPreferences] = useState<CustomerStylePreferences>(emptyPreferences);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { setPreferences(await customerAccountService.getStylePreferences()); }
    catch (err) { setError(err instanceof Error ? err.message : "Unable to load your style preferences."); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const toggle = (key: PreferenceKey, option: string) => {
    setPreferences(current => ({
      ...current,
      [key]: current[key].includes(option) ? current[key].filter(item => item !== option) : [...current[key], option]
    }));
    setNotice("");
  };

  const save = async () => {
    setSaving(true); setError(""); setNotice("");
    try {
      const saved = await customerAccountService.saveStylePreferences(preferences);
      setPreferences(saved);
      setNotice("Your style preferences have been saved to your SARINE account.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save your preferences."); }
    finally { setSaving(false); }
  };

  return (
    <section className="min-w-0 rounded-2xl border border-[#EEE5F1] bg-white p-5 sm:p-7">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3ECF8] text-[#563568]"><Sparkles size={20}/></div>
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted)]">A little more personal</p>
          <h2 className="mt-1 font-serif text-2xl text-[var(--plum)]">My Style Preferences</h2>
          <p className="mt-2 text-sm leading-6 text-[color:var(--body)]">Tell us what you love. Your selections are saved to your account and can be updated whenever your style evolves.</p>
        </div>
      </div>

      {error && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">{error}</p>}
      {notice && <p role="status" className="mt-5 rounded-lg border border-[#E5D9EA] bg-[#FBF8FC] p-3 text-xs text-[#563568]">{notice}</p>}
      {loading ? <p className="mt-6 text-sm text-[color:var(--body)]">Loading your preferences…</p> : (
        <div className="mt-7 space-y-7">
          {preferenceGroups.map(group => (
            <fieldset key={group.key}>
              <legend className="font-serif text-lg text-[var(--plum)]">{group.title}</legend>
              <p className="mt-1 text-xs text-[color:var(--body)]">{group.description}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {group.options.map(option => {
                  const selected = preferences[group.key].includes(option);
                  return <button key={option} type="button" aria-pressed={selected} onClick={() => toggle(group.key, option)} className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-xs transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8061A0] ${selected ? "border-[#563568] bg-[#F3ECF8] text-[#563568]" : "border-[#E5D9EA] bg-white text-[#5A4F5E] hover:border-[#BFA9CB] hover:bg-[#FBF8FC]"}`}>
                    {selected && <Check size={13}/>} {option}
                  </button>;
                })}
              </div>
            </fieldset>
          ))}
          <div className="flex flex-wrap items-center gap-3 border-t border-[#EEE5F1] pt-5">
            <button type="button" disabled={saving} onClick={() => void save()} className="min-h-11 rounded-lg bg-[#563568] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#6A4A7B] disabled:opacity-50">{saving ? "Saving…" : "Save my preferences"}</button>
            <button type="button" disabled={saving} onClick={() => { setPreferences(emptyPreferences); setNotice(""); }} className="min-h-11 rounded-lg border border-[#DCCCE5] px-4 text-xs text-[#563568] hover:bg-[#FBF8FC] disabled:opacity-50">Clear selections</button>
            <span className="text-[11px] text-[color:var(--muted)]">You can select more than one option in each group.</span>
          </div>
        </div>
      )}
    </section>
  );
};

const careTopics = [
  { title: "Before you get ready", items: ["Put your jewellery on after perfume, hairspray, lotion and makeup have dried.", "Avoid direct contact with water, cosmetics, sanitiser and household cleaning products.", "Remove jewellery before bathing, swimming, exercising or sleeping."] },
  { title: "After each wear", items: ["Gently wipe the piece with a clean, soft, dry cloth to remove surface oils and residue.", "Do not scrub, polish aggressively or use chemical jewellery cleaners unless the care instructions for that specific piece say they are suitable.", "Make sure the piece is completely dry before storing it."] },
  { title: "Store with care", items: ["Keep each piece in its own soft pouch or a separate compartment to reduce scratches and tangling.", "Store in a cool, dry place away from direct sunlight and humidity.", "Keep chains clasped and lay them flat where possible."] },
  { title: "Pearls, stones & delicate details", items: ["Handle pearl and stone settings gently; avoid pulling, twisting or pressing on embellishments.", "Use a soft dry cloth only around delicate settings. Do not soak or use ultrasonic cleaners.", "Check clasps and fastenings gently before wearing; stop using a piece if a setting becomes loose."] }
];

export const JewelleryCareGuideSection: React.FC = () => (
  <section className="min-w-0 space-y-5">
    <div className="rounded-2xl border border-[#EEE5F1] bg-white p-5 sm:p-7">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F3ECF8] text-[#563568]"><BookOpen size={20}/></div>
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-[color:var(--muted)]">Keep every detail beautiful</p>
          <h2 className="mt-1 font-serif text-2xl text-[var(--plum)]">Jewellery Care Guide</h2>
          <p className="mt-2 text-sm leading-6 text-[color:var(--body)]">A few gentle habits can help preserve the finish and keep your favourite pieces ready to wear.</p>
        </div>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-[#FBF8FC] p-4"><Gem size={18} className="text-[#8061A0]"/><h3 className="mt-2 font-serif text-lg text-[#563568]">Gentle handling</h3><p className="mt-1 text-xs leading-5 text-[color:var(--body)]">Artificial and plated jewellery can be delicate. Handle clasps, chains and settings with care.</p></div>
        <div className="rounded-xl bg-[#FBF8FC] p-4"><ShieldCheck size={18} className="text-[#8061A0]"/><h3 className="mt-2 font-serif text-lg text-[#563568]">Keep it dry</h3><p className="mt-1 text-xs leading-5 text-[color:var(--body)]">Limiting moisture, fragrance and chemical contact helps reduce avoidable wear to plated finishes and embellishments.</p></div>
      </div>
    </div>
    {careTopics.map(topic => (
      <article key={topic.title} className="rounded-2xl border border-[#EEE5F1] bg-white p-5 sm:p-6">
        <h3 className="font-serif text-xl text-[var(--plum)]">{topic.title}</h3>
        <ul className="mt-3 space-y-2.5">
          {topic.items.map(item => <li key={item} className="flex gap-2.5 text-sm leading-6 text-[color:var(--body)]"><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#B8893C]"/><span>{item}</span></li>)}
        </ul>
      </article>
    ))}
    <p className="rounded-xl border border-[#E5D9EA] bg-[#FBF8FC] p-4 text-xs leading-5 text-[color:var(--body)]">Care needs can vary by material and construction. If a product page includes specific care instructions, follow those instructions first. For a delicate or damaged piece, contact SARINE before attempting repairs.</p>
  </section>
);
