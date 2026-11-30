const API_BASE = (
  import.meta.env.VITE_HOSTINGER_API_BASE_URL ||
  (import.meta.env.DEV ? "/api" : "https://lavender-goldfish-844589.hostingersite.com/api")
).replace(/\/+$/, "");

export interface CustomerStylePreferences {
  categories: string[]; styles: string[]; occasions: string[]; finishes: string[]; updatedAt: string | null;
}

export interface CustomerCommunicationPreferences {
  marketingEmail: boolean; marketingSms: boolean; productAlertsEmail: boolean; productAlertsSms: boolean; updatedAt: string | null;
}

export interface CustomerReviewRecord {
  id: string; productId: string; orderId: string; rating: number; title: string;
  comment: string; status: string; adminReply: string | null; imageUrls: string[]; videoUrls: string[];
  createdAt: string | null; editUntil: string | null; editable: boolean;
}
export interface CustomerNotificationRecord {
  id: string; type: string; title: string; message: string; actionUrl: string | null;
  readAt: string | null; createdAt: string | null;
}

export interface CustomerProductAlert {
  id: string; productId: string; type: "back_in_stock" | "price_drop";
  productName: string; productSlug: string | null; image: string | null;
  baselinePrice: number | null; currentPrice: number; currentStock: number;
  isAvailable: boolean; isTriggered: boolean; createdAt: string;
}

async function productFeatureRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}/customer/product-features/${path}`, {
    ...options, credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Customer product request failed.");
  return data as T;
}

export interface CustomerVoucherRecord {
  id: string; source: string; code: string; discountType: "percentage" | "fixed";
  discountValue: number; minimumOrder: number; maximumDiscount: number | null;
  startsAt: string | null; expiresAt: string | null; status: string;
  redeemedOrderNumber: string | null; createdAt: string | null;
}

async function accountRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}/customer/account/${path}`, {
    ...options, credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Customer account request failed.");
  return data as T;
}

export const customerAccountService = {
  async getRecentlyViewed(): Promise<string[]> {
    const result = await productFeatureRequest<{ productIds: string[] }>("recently-viewed");
    return Array.isArray(result.productIds) ? result.productIds : [];
  },
  async recordRecentlyViewed(productId: string): Promise<void> {
    await productFeatureRequest("recently-viewed/" + encodeURIComponent(productId), { method: "POST" });
  },
  async getProductAlerts(): Promise<CustomerProductAlert[]> {
    const result = await productFeatureRequest<{ alerts: CustomerProductAlert[] }>("product-alerts");
    return result.alerts || [];
  },
  async createProductAlert(productId: string, type: "back_in_stock" | "price_drop"): Promise<void> {
    await productFeatureRequest("product-alerts", { method: "POST", body: JSON.stringify({ productId, type }) });
  },
  async removeProductAlert(id: string): Promise<void> {
    await productFeatureRequest("product-alerts/" + encodeURIComponent(id), { method: "DELETE" });
  },
  async getCommunicationPreferences(): Promise<CustomerCommunicationPreferences> {
    const result = await accountRequest<{ preferences: CustomerCommunicationPreferences }>("preferences");
    return result.preferences;
  },
  async saveCommunicationPreferences(preferences: CustomerCommunicationPreferences): Promise<CustomerCommunicationPreferences> {
    const result = await accountRequest<{ preferences: CustomerCommunicationPreferences }>("preferences", {
      method: "PATCH",
      body: JSON.stringify({ preferences: {
        marketingEmail: preferences.marketingEmail,
        marketingSms: preferences.marketingSms,
        productAlertsEmail: preferences.productAlertsEmail,
        productAlertsSms: preferences.productAlertsSms
      } })
    });
    return result.preferences;
  },
  async getStylePreferences(): Promise<CustomerStylePreferences> {
    const result = await accountRequest<{ preferences: CustomerStylePreferences }>("style-preferences");
    return result.preferences;
  },
  async saveStylePreferences(preferences: CustomerStylePreferences): Promise<CustomerStylePreferences> {
    const result = await accountRequest<{ preferences: CustomerStylePreferences }>("style-preferences", {
      method: "PATCH",
      body: JSON.stringify({ preferences: {
        categories: preferences.categories,
        styles: preferences.styles,
        occasions: preferences.occasions,
        finishes: preferences.finishes
      } })
    });
    return result.preferences;
  },
  async getWishlist(): Promise<string[]> {
    const result = await accountRequest<{ productIds: string[] }>("wishlist");
    return Array.isArray(result.productIds) ? result.productIds : [];
  },
  async addWishlistItem(productId: string): Promise<void> {
    await accountRequest("wishlist/" + encodeURIComponent(productId), { method: "POST" });
  },
  async removeWishlistItem(productId: string): Promise<void> {
    await accountRequest("wishlist/" + encodeURIComponent(productId), { method: "DELETE" });
  },
  async syncWishlist(localProductIds: string[]): Promise<string[]> {
    for (const productId of [...new Set(localProductIds)]) await this.addWishlistItem(productId);
    return this.getWishlist();
  },
  async getOrderTimeline(orderNumber: string) {
    return accountRequest<{
      orderNumber: string; currentStatus: string; courier: string | null;
      trackingNumber: string | null; trackingUrl: string | null; shippedAt: string | null;
      deliveredAt: string | null; estimatedDelivery: string | null;
      timeline: Array<{ previousStatus: string | null; status: string; note: string | null; createdAt: string | null }>;
    }>(`orders/${encodeURIComponent(orderNumber)}/timeline`);
  },
  async getReferrals() {
    return accountRequest<{
      referralCode: string;
      referrals: Array<{ status: string; attributedAt: string | null; qualifiedAt: string | null; rewardedAt: string | null }>;
      rewardsEnabled: boolean;
    }>("referrals");
  },
  async applyReferralCode(referralCode: string) {
    return accountRequest<{ success: boolean; message: string }>("referrals/attribute", {
      method: "POST", body: JSON.stringify({ referralCode })
    });
  },
  async getReviews() {
    const result = await accountRequest<{ reviews: CustomerReviewRecord[] }>("reviews");
    const resolve = (url: string) => url.startsWith("/api/media/") ? `${API_BASE}${url.slice(4)}` : url;
    return { reviews: result.reviews.map(review => ({ ...review, imageUrls: (review.imageUrls || []).map(resolve), videoUrls: (review.videoUrls || []).map(resolve) })) };
  },
  async uploadReviewMedia(file: Blob): Promise<{ id: string; url: string; mimeType: string; size: number }> {
    const mimeType = file.type.toLowerCase().split(";")[0];
    if (!["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"].includes(mimeType)) {
      throw new Error("Choose a JPEG, PNG, WebP, MP4 or WebM file.");
    }
    const maxBytes = mimeType.startsWith("image/") ? 2 * 1024 * 1024 : 12 * 1024 * 1024;
    if (!file.size || file.size > maxBytes) throw new Error(mimeType.startsWith("image/") ? "Each photo must be no larger than 2 MB." : "The trimmed 15-second video must be no larger than 12 MB.");
    const response = await fetch(`${API_BASE}/customer/account/reviews/media`, {
      method: "POST", credentials: "include", headers: { "Content-Type": mimeType }, body: file
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : `Review media upload failed (${response.status}).`);
    if (typeof data.media?.id !== "string") throw new Error("The server did not confirm the media upload.");
    return data.media;
  },
  async submitReview(input: { orderNumber: string; productId: string; rating: number; title: string; comment: string; imageIds?: string[]; videoId?: string }) {
    return accountRequest("reviews", { method: "POST", body: JSON.stringify(input) });
  },
  async updateReview(id: string, input: { rating: number; title: string; comment: string }) {
    return accountRequest(`reviews/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
  },
  async getRewards() {
    return accountRequest<{
      balancePoints: number; lifetimeEarned: number; lifetimeRedeemed: number;
      programmeActive: boolean; transactions: Array<{ type: string; points: number; balanceAfter: number; description: string; createdAt: string | null }>;
    }>("rewards");
  },
  async getVouchers() {
    return accountRequest<{ vouchers: CustomerVoucherRecord[] }>("vouchers");
  },
  async getNotifications() {
    return accountRequest<{ unreadCount: number; notifications: CustomerNotificationRecord[] }>("notifications");
  },
  async markNotificationRead(id: string) {
    return accountRequest(`notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" });
  }
};
