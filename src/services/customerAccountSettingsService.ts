import type { CustomerIdentity } from "../types/customer";

const API_BASE = (
  import.meta.env.VITE_HOSTINGER_API_BASE_URL ||
  (import.meta.env.DEV ? "/api" : "https://lavender-goldfish-844589.hostingersite.com/api")
).replace(/\/+$/, "");

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(API_BASE + "/customer/account-settings/" + path, {
    ...options, credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers }
  });
  const data: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof data === "object" && data !== null && "error" in data && typeof data.error === "string"
      ? data.error : "Account settings request failed.";
    throw new Error(message);
  }
  return data as T;
}

export interface CustomerPreferences {
  emailOrderUpdates: boolean;
  smsOrderUpdates: boolean;
  emailPromotions: boolean;
  smsPromotions: boolean;
  updatedAt: string | null;
}
export interface CustomerSession {
  id: string;
  isCurrent: boolean;
  createdAt: string | null;
  lastUsedAt: string | null;
  expiresAt: string | null;
}
export interface AccountDeletionRequest {
  id: string;
  reason: string;
  status: string;
  adminNotes: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export const customerAccountSettingsService = {
  getSecurity: () => request<{ emailVerified: boolean; phoneVerified: boolean; googleLinked: boolean }>("security"),
  getSessions: async () => (await request<{ sessions: CustomerSession[] }>("sessions")).sessions || [],
  revokeOtherSessions: () => request<{ success: boolean; revokedCount: number }>("sessions/revoke-others", { method: "POST" }),
  getPreferences: async () => (await request<{ preferences: CustomerPreferences }>("preferences")).preferences,
  savePreferences: async (preferences: CustomerPreferences) => (await request<{ preferences: CustomerPreferences }>("preferences", { method: "PATCH", body: JSON.stringify(preferences) })).preferences,
  getDeletionRequest: async () => (await request<{ request: AccountDeletionRequest | null }>("deletion-request")).request,
  submitDeletionRequest: (reason: string) => request<{ success: boolean; request: AccountDeletionRequest }>("deletion-request", { method: "POST", body: JSON.stringify({ reason }) }),
  cancelDeletionRequest: () => request<{ success: boolean }>("deletion-request", { method: "DELETE" })
};

export interface AdminAccountDeletionRequest extends AccountDeletionRequest {
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
}
export const adminCustomerAccountRequestsService = {
  async list(status = "open"): Promise<AdminAccountDeletionRequest[]> {
    const response = await fetch(API_BASE + "/admin/customers/account-requests?status=" + encodeURIComponent(status), { credentials: "include", cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Unable to load account requests.");
    return data.requests || [];
  },
  async update(id: string, status: string, adminNotes: string): Promise<void> {
    const response = await fetch(API_BASE + "/admin/customers/account-requests/" + encodeURIComponent(id), {
      method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, adminNotes })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Unable to update account request.");
  }
};
