/**
 * Single source of truth for browser-to-Hostinger API routing.
 * Set VITE_HOSTINGER_API_BASE_URL per deployment (including the /api suffix).
 * Local Vite development may use the /api proxy configured in vite.config.ts.
 */
export function getHostingerApiBase(): string {
  const configured = import.meta.env.VITE_HOSTINGER_API_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (import.meta.env.DEV) return "/api";
  throw new Error(
    "SARINE customer services are not configured. Set VITE_HOSTINGER_API_BASE_URL in the frontend deployment environment."
  );
}
