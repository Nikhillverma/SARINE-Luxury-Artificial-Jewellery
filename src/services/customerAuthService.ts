import type { CustomerIdentity } from "../types/customer";
import { getHostingerApiBase } from "./hostingerApiConfig";

type CustomerRecord = Omit<CustomerIdentity, "displayName" | "uid">;
type AuthResult = { customer: CustomerRecord; created?: boolean };
const mapCustomer = (customer: CustomerRecord): CustomerIdentity => ({
  ...customer,
  uid: customer.id,
  displayName: customer.name
});

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${getHostingerApiBase()}/customer/auth/${path}`, {
    ...options,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...options.headers }
  });
  const data: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof data === "object" && data !== null && "error" in data && typeof data.error === "string"
      ? data.error
      : "Customer account request failed.";
    throw new Error(message);
  }
  return data as T;
}
