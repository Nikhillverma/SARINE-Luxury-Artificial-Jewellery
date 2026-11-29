export type SupportStatus = "open" | "in_progress" | "waiting_customer" | "resolved" | "closed";
export interface SupportMessage {
  id: number;
  senderType: "customer" | "admin";
  message: string;
  createdAt: string | null;
}
export interface SupportTicket {
  id: number;
  ticketNumber: string;
  orderNumber: string | null;
  category: string;
  subject: string;
  status: SupportStatus;
  createdAt: string | null;
  updatedAt: string | null;
  messages: SupportMessage[];
}
const API_BASE = (
  import.meta.env.VITE_HOSTINGER_API_BASE_URL ||
  (import.meta.env.DEV ? "/api" : "https://lavender-goldfish-844589.hostingersite.com/api")
).replace(/\/+$/, "");
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(API_BASE + path, {
    ...options,
    credentials: "include",
    cache: "no-store",
    headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Support request could not be completed.");
  return data as T;
}
export const customerSupportService = {
  getTickets() {
    return request<{ tickets: SupportTicket[] }>("/customer/support");
  },
  createTicket(input: { category: string; subject: string; message: string; orderNumber?: string }) {
    return request<{ success: boolean; ticket: SupportTicket }>("/customer/support", {
      method: "POST", body: JSON.stringify(input)
    });
  },
  reply(ticketId: number, message: string) {
    return request<{ success: boolean }>(`/customer/support/${ticketId}/messages`, {
      method: "POST", body: JSON.stringify({ message })
    });
  }
};
