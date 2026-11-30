import { compressForUpload } from '../../utils/imageUpload';
import { getHostingerApiBase } from "../hostingerApiConfig";

interface UploadResponse {
  success: boolean;
  media: {
    id: string;
    fileName: string;
    mimeType: string;
    size: number;
    url: string;
  };
}

export interface HostingerMediaAsset {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedBy: string;
  createdAt: string;
  url: string;
  duplicateCount?: number;
}

function resolveMediaUrl(url: string): string {
  // The API returns paths already prefixed with /api/media, while getHostingerApiBase()
  // itself ends in /api. Strip that duplicate prefix before joining.
  if (/^https?:\/\//i.test(url)) return url;
  const path = url.replace(/^\/?api\//i, "/").replace(/^\/?/, "/");
  return `${getHostingerApiBase()}${path}`;
}

export interface HostingerMediaUsageReference { source: string; location: string; }
export type HostingerMediaUsageStatus = "referenced" | "duplicate-in-use" | "no-recorded-reference" | "needs-verification";
export interface HostingerMediaUsageAsset extends HostingerMediaAsset {
  contentHash: string | null;
  duplicateCopies: number;
  usageCount: number;
  usageStatus: HostingerMediaUsageStatus;
  references: HostingerMediaUsageReference[];
}
export interface HostingerMediaUsageReport {
  media: HostingerMediaUsageAsset[];
  total: number;
  limit: number;
  offset: number;
  coverage: string[];
  coverageWarnings: string[];
  coverageComplete: boolean;
  note: string;
}

export interface HostingerMediaArchivedAsset {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedBy: string;
  createdAt: string;
  archivedAt: string;
  archivedBy: string;
}

export interface HostingerMediaDuplicateGroup {
  contentHash: string;
  copies: number;
  latestUpload: string;
  media: HostingerMediaAsset[];
}

export class HostingerMediaService {
  async listImages(search = "", limit = 40, offset = 0, filters: { mimeType?: string; from?: string; to?: string; sort?: "newest" | "oldest" | "filename" } = {}): Promise<{ media: HostingerMediaAsset[]; total: number; limit: number; offset: number }> {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset), sort: filters.sort || "newest" });
    if (search.trim()) params.set("search", search.trim());
    if (filters.mimeType) params.set("mimeType", filters.mimeType);
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
    const response = await fetch(`${getHostingerApiBase()}/admin/media?${params.toString()}`, {
      credentials: "include",
      headers: { Accept: "application/json" }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : `Media library could not be loaded (${response.status}).`);
    const result = data as { media?: HostingerMediaAsset[]; total?: number; limit?: number; offset?: number };
    return {
      media: (result.media || []).map(asset => ({ ...asset, url: resolveMediaUrl(asset.url) })),
      total: Number(result.total) || 0,
      limit: Number(result.limit) || limit,
      offset: Number(result.offset) || offset
    };
  }

  async listImageUsage(limit = 40, offset = 0): Promise<HostingerMediaUsageReport> {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    const response = await fetch(getHostingerApiBase() + "/admin/media/usage?" + params.toString(), { credentials: "include", headers: { Accept: "application/json" } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Image usage could not be loaded (" + response.status + ").");
    const result = data as HostingerMediaUsageReport;
    return { ...result, media: (result.media || []).map(asset => ({ ...asset, url: resolveMediaUrl(asset.url) })) };
  }
  async listDuplicateGroups(limit = 20, offset = 0): Promise<{ groups: HostingerMediaDuplicateGroup[]; total: number; limit: number; offset: number }> {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    const response = await fetch(`${getHostingerApiBase()}/admin/media/duplicates?${params.toString()}`, {
      credentials: "include",
      headers: { Accept: "application/json" }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : `Duplicate images could not be loaded (${response.status}).`);
    const result = data as { groups?: HostingerMediaDuplicateGroup[]; total?: number; limit?: number; offset?: number };
    return {
      groups: (result.groups || []).map(group => ({ ...group, media: group.media.map(asset => ({ ...asset, url: resolveMediaUrl(asset.url) })) })),
      total: Number(result.total) || 0,
      limit: Number(result.limit) || limit,
      offset: Number(result.offset) || offset
    };
  }
  async archiveImage(id: string, confirmFileName: string): Promise<void> {
    const response = await fetch(`${getHostingerApiBase()}/admin/media/${encodeURIComponent(id)}/archive`, {
      method: "POST", credentials: "include",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ confirmFileName })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const details = Array.isArray(data.references) ? " References: " + data.references.map((item: { source: string; location: string }) => item.source + " — " + item.location).join("; ") : "";
      throw new Error((typeof data.error === "string" ? data.error : "Image could not be archived (" + response.status + ").") + details);
    }
  }

  async listArchivedImages(): Promise<HostingerMediaArchivedAsset[]> {
    const response = await fetch(getHostingerApiBase() + "/admin/media/archived", { credentials: "include", headers: { Accept: "application/json" } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Archived images could not be loaded (" + response.status + ").");
    return Array.isArray(data.media) ? data.media : [];
  }

  async restoreImage(id: string): Promise<void> {
    const response = await fetch(`${getHostingerApiBase()}/admin/media/${encodeURIComponent(id)}/restore`, {
      method: "POST", credentials: "include", headers: { Accept: "application/json" }
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Image could not be restored (" + response.status + ").");
  }

  async uploadImage(file: File): Promise<string> {
    const { base64, mimeType, fileName } = await compressForUpload(file);
    const response = await fetch(`${getHostingerApiBase()}/admin/media`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ fileName, mimeType, base64 })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof data.error === 'string'
          ? data.error
          : `Image upload failed (${response.status}).`
      );
    }

    const result = data as UploadResponse;
    if (!result.media?.id) throw new Error('The server did not confirm the image upload.');
    return `${getHostingerApiBase()}/media/${encodeURIComponent(result.media.id)}`;
  }
}
