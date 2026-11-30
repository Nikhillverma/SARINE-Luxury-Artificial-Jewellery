/**
 * Build the browser-origin allowlist from deployment configuration.
 * Storefront domains are deployment settings, never application constants.
 */
export function normalizeBrowserOrigin(value) {
  return String(value || "").trim().replace(/\/+$/, "");
}

export function buildAllowedOrigins(configuredOrigins = process.env.FRONTEND_ORIGIN) {
  const allowed = new Set([
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173"
  ]);

  for (const value of String(configuredOrigins || "").split(",")) {
    const origin = normalizeBrowserOrigin(value);
    if (origin) allowed.add(origin);
  }

  return allowed;
}
