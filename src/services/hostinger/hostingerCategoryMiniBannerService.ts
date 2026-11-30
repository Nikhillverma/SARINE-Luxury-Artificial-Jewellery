export interface CategoryMiniBanner {
  enabled: boolean;
  title: string;
  description: string;
  imageUrl: string;
}
export type CategoryMiniBannerMap = Record<string, CategoryMiniBanner>;

const API_BASE = (import.meta.env.VITE_HOSTINGER_API_BASE_URL || (import.meta.env.DEV ? '/api' : 'https://lavender-goldfish-844589.hostingersite.com/api')).replace(/\/+$/, '');
const ADMIN_PATH = '/admin/storefront/category-mini-banners';
const PUBLIC_PATH = '/storefront/category-mini-banners';

async function request<T>(path: string, options: RequestInit = {}, admin = false): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: admin ? 'include' : 'same-origin',
    headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : `Category banner request failed (${response.status}).`);
  return data as T;
}

export const categoryMiniBannerAdminService = {
  async getAll(): Promise<CategoryMiniBannerMap> {
    const result = await request<{ banners: CategoryMiniBannerMap }>(ADMIN_PATH, {}, true);
    return result.banners || {};
  },
  async saveAll(banners: CategoryMiniBannerMap): Promise<void> {
    await request<{ success: boolean }>(ADMIN_PATH, { method: 'PUT', body: JSON.stringify({ banners }) }, true);
  }
};

export async function getPublishedCategoryMiniBanners(): Promise<CategoryMiniBannerMap> {
  const result = await request<{ banners: CategoryMiniBannerMap }>(PUBLIC_PATH);
  return result.banners || {};
}
