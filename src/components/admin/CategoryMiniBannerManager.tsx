import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Eye, ImagePlus, Save, Send, EyeOff } from 'lucide-react';
import type { Category } from '../../types/category';
import { hostingerMediaService } from '../../services';
import { categoryMiniBannerAdminService, type CategoryMiniBanner, type CategoryMiniBannerStatus } from '../../services/hostinger/hostingerCategoryMiniBannerService';

interface Props { categories: Category[]; }
const IST_FORMATTER = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
const formatIst = (value?: string | null) => {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not recorded' : IST_FORMATTER.format(date) + ' IST';
};
const emptyBanner = (): CategoryMiniBanner => ({
  enabled: false, title: '', description: '', imageUrl: '', status: 'draft',
  createdAt: null, updatedAt: null, publishedAt: null
});

export const CategoryMiniBannerManager: React.FC<Props> = ({ categories }) => {
  const [selectedId, setSelectedId] = useState('');
  const [banners, setBanners] = useState<Record<string, CategoryMiniBanner>>({});
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<'desktop' | 'mobile'>('desktop');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const selectedCategory = useMemo(() => categories.find(item => item.id === selectedId), [categories, selectedId]);
  const current = banners[selectedId] || emptyBanner();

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
      [selectedId]: { ...(previous[selectedId] || emptyBanner()), ...patch }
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
      setNotice('Image uploaded to the existing Hostinger media library. Save it as a draft or publish when ready.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Banner upload failed.');
    } finally { setUploading(false); }
  };

  const save = async (action: 'draft' | 'publish' | 'unpublish') => {
    if (saving || uploading || loading || loadFailed || !selectedId) return;
    if (action === 'publish' && !current.imageUrl.trim()) {
      setError('Upload a banner image before publishing this category banner.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const saved = await categoryMiniBannerAdminService.save(selectedId, current, action);
      setBanners(previous => ({ ...previous, [selectedId]: saved }));
      const label = action === 'draft' ? 'saved as draft' : action === 'publish' ? 'published' : 'unpublished';
      setNotice(`${selectedCategory?.name || 'Category'} banner ${label}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save category banner.');
    } finally { setSaving(false); }
  };

  if (!categories.length) return null;

  const status = current.status || (current.enabled ? 'published' : 'draft');
  const statusLabel: Record<CategoryMiniBannerStatus, string> = {
    draft: 'Draft', published: 'Published', unpublished: 'Unpublished'
  };

  return (
    <section className="rounded-2xl border border-[#EADFF0] bg-white p-4 sm:p-6 space-y-4">
      <div>
        <h2 className="font-serif text-xl font-semibold text-[#2C1838]">Category Mini Banners</h2>
        <p className="mt-1 text-xs text-[#705E7B]">Prepare, preview and publish an independent image-only banner for each category. Existing category artwork remains unchanged.</p>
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
          <div>
            <p className="text-xs font-semibold text-[#2C1838]">Publication status</p>
            <p className="mt-1 text-[10px] text-[#8E769E]">Draft edits stay separate; the currently published image remains live until you publish or unpublish.</p>
          </div>
          <span className={`rounded-full px-3 py-1 text-[11px] font-semibold ${status === 'published' ? 'bg-green-50 text-green-700' : 'bg-[#EEE8F1] text-[#654B70]'}`}>{statusLabel[status]}</span>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-[#493650]">Mini banner image</p>
        {current.imageUrl ? (
          <div className="relative aspect-[16/5] w-full max-w-2xl overflow-hidden rounded-xl border border-[#E7DCEB] bg-[#F8F5F8]">
            <img src={current.imageUrl} alt="Category mini banner preview" className="absolute inset-0 h-full w-full object-cover object-center"/>
            <button type="button" onClick={() => update({ imageUrl: '' })} className="absolute right-2 top-2 rounded-lg bg-white/95 px-3 py-2 text-[11px] text-[#563568] shadow">Remove from draft</button>
          </div>
        ) : (
          <div className="flex h-28 max-w-2xl items-center justify-center rounded-xl border border-dashed border-[#D9C9E0] bg-[#FCFAFD] text-xs text-[#8E769E]"><ImagePlus size={18} className="mr-2"/>No banner image selected</div>
        )}
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#E7DCEB] px-4 py-3 text-xs hover:bg-[#FAF5FC]"><ImagePlus size={15}/>{uploading ? 'Uploading…' : 'Upload banner image'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={event => { void upload(event.target.files?.[0]); event.currentTarget.value = ''; }} className="sr-only"/></label>
        <p className="text-[10px] text-[#8E769E]">JPG, PNG or WebP. Images automatically fill the fixed 16:5 banner frame; tall images are cropped slightly to fit. Uploads use your existing Hostinger media library.</p>
      </div>

      <div className="rounded-xl border border-[#EEE6F0] p-3">
        <p className="mb-3 text-xs font-semibold text-[#493650]">Banner history (India Standard Time)</p>
        <dl className="grid gap-3 text-xs sm:grid-cols-2">
          <div><dt className="text-[#8E769E]">Created</dt><dd className="mt-1 font-medium text-[#2C1838]">{formatIst(current.createdAt)}</dd></div>
          <div><dt className="text-[#8E769E]">Last updated</dt><dd className="mt-1 font-medium text-[#2C1838]">{formatIst(current.updatedAt)}</dd></div>
          <div><dt className="text-[#8E769E]">Last published</dt><dd className="mt-1 font-medium text-[#2C1838]">{formatIst(current.publishedAt)}</dd></div>
        </dl>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={() => setPreviewOpen(true)} disabled={!current.imageUrl} className="inline-flex items-center gap-2 rounded-xl border border-[#E7DCEB] px-4 py-3 text-xs font-semibold text-[#4A1D5C] disabled:opacity-40"><Eye size={14}/>Preview desktop & mobile</button>
        <div className="flex flex-wrap justify-end gap-2">
          {current.enabled && <button type="button" onClick={() => void save('unpublish')} disabled={saving || loading || uploading} className="inline-flex items-center gap-2 rounded-xl border border-[#E7DCEB] px-4 py-3 text-xs font-semibold text-[#4A1D5C] disabled:opacity-50"><EyeOff size={14}/>Unpublish</button>}
          <button type="button" onClick={() => void save('draft')} disabled={loading || loadFailed || saving || uploading} className="inline-flex items-center gap-2 rounded-xl border border-[#E7DCEB] px-4 py-3 text-xs font-semibold text-[#4A1D5C] disabled:opacity-50"><Save size={14}/>Save as Draft</button>
          <button type="button" onClick={() => void save('publish')} disabled={loading || loadFailed || saving || uploading || !current.imageUrl} className="inline-flex items-center gap-2 rounded-xl bg-[#4A1D5C] px-5 py-3 text-xs font-semibold text-white disabled:opacity-50"><Send size={14}/>{saving ? 'Saving…' : 'Publish banner'}</button>
        </div>
      </div>

      {previewOpen && (
        <div role="dialog" aria-modal="true" aria-label="Category banner preview" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-3 sm:p-6">
          <div className="w-full max-w-5xl rounded-2xl bg-white p-4 shadow-2xl sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div><h3 className="font-serif text-lg font-semibold text-[#2C1838]">Storefront preview</h3><p className="text-xs text-[#705E7B]">{selectedCategory?.name} · Image only</p></div>
              <button type="button" onClick={() => setPreviewOpen(false)} className="rounded-lg border border-[#E7DCEB] px-3 py-2 text-xs">Close</button>
            </div>
            <div className="mb-4 flex gap-2">
              <button type="button" onClick={() => setPreviewMode('desktop')} className={`rounded-lg px-3 py-2 text-xs ${previewMode === 'desktop' ? 'bg-[#4A1D5C] text-white' : 'border border-[#E7DCEB] text-[#4A1D5C]'}`}>Desktop</button>
              <button type="button" onClick={() => setPreviewMode('mobile')} className={`rounded-lg px-3 py-2 text-xs ${previewMode === 'mobile' ? 'bg-[#4A1D5C] text-white' : 'border border-[#E7DCEB] text-[#4A1D5C]'}`}>Mobile</button>
            </div>
            <div className={`relative mx-auto aspect-[16/5] w-full overflow-hidden rounded-sm bg-[#F8F3F0] ${previewMode === 'mobile' ? 'max-w-[390px]' : 'max-w-4xl'}`}>
              <img src={current.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover object-center"/>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
