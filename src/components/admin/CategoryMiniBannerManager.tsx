import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ImagePlus, Save } from 'lucide-react';
import type { Category } from '../../types/category';
import { hostingerMediaService } from '../../services';
import { categoryMiniBannerAdminService, type CategoryMiniBanner } from '../../services/hostinger/hostingerCategoryMiniBannerService';

interface Props { categories: Category[]; }

export const CategoryMiniBannerManager: React.FC<Props> = ({ categories }) => {
  const [selectedId, setSelectedId] = useState('');
  const [banners, setBanners] = useState<Record<string, CategoryMiniBanner>>({});
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const selectedCategory = useMemo(() => categories.find(item => item.id === selectedId), [categories, selectedId]);
  const current = banners[selectedId] || { enabled: false, title: '', description: '', imageUrl: '' };

  useEffect(() => {
    if (!selectedId && categories.length) setSelectedId(categories[0].id);
  }, [categories, selectedId]);

  useEffect(() => {
    let active = true;
    categoryMiniBannerAdminService.getAll().then(value => {
      if (active) setBanners(value);
    }).catch(err => {
      if (active) {
        setLoadFailed(true);
        setError(err instanceof Error ? err.message : 'Could not load category banners. Refresh this page before saving.');
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const update = (patch: Partial<CategoryMiniBanner>) => {
    setBanners(previous => ({
      ...previous,
      [selectedId]: { ...(previous[selectedId] || { enabled: false, title: '', description: '', imageUrl: '' }), ...patch }
    }));
    setNotice('');
  };

  const upload = async (file?: File) => {
    if (!file || uploading) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPG, PNG or WebP image.');
      return;
    }
    setUploading(true);
    setError('');
    try {
      const imageUrl = await hostingerMediaService.uploadImage(file);
      update({ imageUrl });
      setNotice('Banner image uploaded. Save changes to publish it.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Banner upload failed.');
    } finally { setUploading(false); }
  };

  const save = async () => {
    if (saving || uploading || loading || loadFailed || !selectedId) return;
    if (current.enabled && !current.imageUrl.trim()) {
      setError('Upload a banner image before enabling this category banner.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await categoryMiniBannerAdminService.saveAll(banners);
      setNotice(`${selectedCategory?.name || 'Category'} banner settings saved.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save category banner.');
    } finally { setSaving(false); }
  };

  if (!categories.length) return null;

  return (
    <section className="rounded-2xl border border-[#EADFF0] bg-white p-4 sm:p-6 space-y-4">
      <div>
        <h2 className="font-serif text-xl font-semibold text-[#2C1838]">Category Mini Banners</h2>
        <p className="mt-1 text-xs text-[#705E7B]">Configure an independent compact banner for each category. Existing category artwork remains unchanged.</p>
      </div>
      {error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</div>}
      {notice && <div role="status" className="flex items-center gap-2 rounded-lg bg-[#F2FBF5] p-3 text-xs text-[#166534]"><CheckCircle2 size={14}/>{notice}</div>}
      <div className="grid gap-4 md:grid-cols-[minmax(180px,0.7fr)_1.3fr]">
        <label className="block text-xs font-medium text-[#493650]">Choose category
          <select value={selectedId} onChange={event => { setSelectedId(event.target.value); setNotice(''); setError(''); }} className="mt-1 w-full rounded-xl border border-[#E7DCEB] bg-[#FAF5FC] p-3">
            {categories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
        </label>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#FAF5FC] p-3">
          <div><p className="text-xs font-semibold text-[#2C1838]">Show banner on storefront</p><p className="mt-1 text-[10px] text-[#8E769E]">Disabled banners are hidden for this category.</p></div>
          <button type="button" role="switch" aria-checked={current.enabled} onClick={() => update({ enabled: !current.enabled })} className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${current.enabled ? 'bg-[#4A1D5C]' : 'bg-[#C9C0CD]'}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-transform ${current.enabled ? 'translate-x-6' : 'translate-x-1'}`}/></button>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block text-xs font-medium text-[#493650]">Banner heading
          <input maxLength={100} value={current.title} onChange={event => update({ title: event.target.value })} placeholder={selectedCategory?.name || 'Discover the collection'} className="mt-1 w-full rounded-xl border border-[#E7DCEB] bg-[#FAF5FC] p-3"/>
        </label>
        <label className="block text-xs font-medium text-[#493650]">Short description
          <textarea rows={2} maxLength={220} value={current.description} onChange={event => update({ description: event.target.value })} placeholder="A short line to introduce this category." className="mt-1 w-full resize-y rounded-xl border border-[#E7DCEB] bg-[#FAF5FC] p-3"/>
        </label>
      </div>
      <div className="space-y-2">
        <p className="text-xs font-medium text-[#493650]">Mini banner image</p>
        {current.imageUrl ? <div className="relative max-w-2xl overflow-hidden rounded-xl border border-[#E7DCEB]"><img src={current.imageUrl} alt="Category mini banner preview" className="h-36 w-full object-cover sm:h-44"/><button type="button" onClick={() => update({ imageUrl: '' })} className="absolute right-2 top-2 rounded-lg bg-white/95 px-3 py-2 text-[11px] text-[#563568] shadow">Remove image</button></div> : <div className="flex h-28 max-w-2xl items-center justify-center rounded-xl border border-dashed border-[#D9C9E0] bg-[#FCFAFD] text-xs text-[#8E769E]"><ImagePlus size={18} className="mr-2"/>No banner image selected</div>}
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#E7DCEB] px-4 py-3 text-xs hover:bg-[#FAF5FC]"><ImagePlus size={15}/>{uploading ? 'Uploading…' : 'Upload banner image'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={event => { void upload(event.target.files?.[0]); event.currentTarget.value = ''; }} className="sr-only"/></label>
        <p className="text-[10px] text-[#8E769E]">JPG, PNG or WebP. A wide landscape image works best. Uploaded to your existing Hostinger media library.</p>
      </div>
      <div className="flex justify-end"><button type="button" onClick={() => void save()} disabled={loading || loadFailed || saving || uploading} className="inline-flex items-center gap-2 rounded-xl bg-[#4A1D5C] px-5 py-3 text-xs font-semibold text-white disabled:opacity-50"><Save size={14}/>{loading ? 'Loading…' : saving ? 'Saving…' : 'Save category banner'}</button></div>
    </section>
  );
};
