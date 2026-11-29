import type { SupportStatus, SupportTicket } from "../customerSupportService";
const API_BASE = (
  import.meta.env.VITE_HOSTINGER_API_BASE_URL ||
  (import.meta.env.DEV ? "/api" : "https://lavender-goldfish-844589.hostingersite.com/api")
).replace(/\/+$/, "");
async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(API_BASE + "/admin/support" + path, {
    ...init, credentials: "include", cache: "no-store",
    headers: { Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}), ...init.headers }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Support queue request failed.");
  return data as T;
}
export const hostingerAdminSupportService = {
  getTickets(status = "all", search = "") {
    const params = new URLSearchParams({ status });
    if (search.trim()) params.set("search", search.trim());
    return request<{ tickets: Array<SupportTicket & { customer?: { name: string; email: string; phone: string } }> }>("?" + params.toString());
  },
  updateStatus(id: number, status: SupportStatus) {
    return request<{ success: boolean }>(`/${id}`, { method: "PUT", body: JSON.stringify({ status }) });
  },
  reply(id: number, message: string) {
    return request<{ success: boolean }>(`/${id}/messages`, { method: "POST", body: JSON.stringify({ message }) });
  }
};
