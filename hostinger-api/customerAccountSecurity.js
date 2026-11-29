import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import rateLimit from "express-rate-limit";
import { pool } from "./db.js";

const router = Router();
const COOKIE_NAME = "sarine_customer_session";
const passwordLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: "draft-8", legacyHeaders: false });

function readSessionToken(req) {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === COOKIE_NAME) {
      try { return decodeURIComponent(part.slice(separator + 1).trim()); } catch { return null; }
    }
  }
  return null;
}
function hashToken(token) { return crypto.createHash("sha256").update(token).digest("hex"); }
async function getCustomer(req) {
  const token = readSessionToken(req);
  if (!token || !/^[a-f0-9]{64}$/i.test(token)) return null;
  const sessionId = hashToken(token);
  const [rows] = await pool.execute(
    "SELECT c.id, c.name, c.email, c.phone, c.password_hash, s.id AS session_id FROM customer_sessions s INNER JOIN customers c ON c.id = s.customer_id WHERE s.id = ? AND s.expires_at > UTC_TIMESTAMP(3) AND c.status = 'active' LIMIT 1",
    [sessionId]
  );
  if (!rows.length) return null;
  await pool.execute("UPDATE customer_sessions SET last_used_at = UTC_TIMESTAMP(3) WHERE id = ?", [sessionId]);
  return rows[0];
}

router.get("/auth/security/sessions", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");
    const customer = await getCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in again." });
    const [rows] = await pool.execute(
      "SELECT id, last_used_at, expires_at FROM customer_sessions WHERE customer_id = ? AND expires_at > UTC_TIMESTAMP(3) ORDER BY last_used_at DESC LIMIT 20",
      [customer.id]
    );
    return res.json({ sessions: rows.map(row => ({
      id: row.id,
      isCurrent: row.id === customer.session_id,
      lastUsedAt: row.last_used_at,
      expiresAt: row.expires_at
    })) });
  } catch (error) { return next(error); }
});

router.delete("/auth/security/sessions/:id", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");
    const customer = await getCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in again." });
    const sessionId = String(req.params.id || "");
    if (!/^[a-f0-9]{64}$/i.test(sessionId)) return res.status(400).json({ error: "Invalid session reference." });
    if (sessionId === customer.session_id) return res.status(400).json({ error: "Use Sign Out to end the current session." });
    const [result] = await pool.execute("DELETE FROM customer_sessions WHERE id = ? AND customer_id = ?", [sessionId, customer.id]);
    if (!result.affectedRows) return res.status(404).json({ error: "This session is no longer active." });
    return res.json({ success: true });
  } catch (error) { return next(error); }
});

router.post("/auth/security/sessions/revoke-others", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");
    const customer = await getCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in again." });
    const [result] = await pool.execute("DELETE FROM customer_sessions WHERE customer_id = ? AND id <> ?", [customer.id, customer.session_id]);
    return res.json({ success: true, revokedCount: Number(result.affectedRows) || 0 });
  } catch (error) { return next(error); }
});

router.post("/auth/security/password", passwordLimiter, async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");
    const customer = await getCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in again." });
    const currentPassword = String(req.body?.currentPassword || "");
    const newPassword = String(req.body?.newPassword || "");
    if (currentPassword.length > 128 || newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({ error: "Your new password must be between 8 and 128 characters." });
    }
    if (!customer.password_hash) return res.status(409).json({ error: "This account does not have a password yet. Use the verified password-recovery flow to create one." });
    const matches = await bcrypt.compare(currentPassword, customer.password_hash);
    if (!matches) return res.status(400).json({ error: "Your current password is incorrect." });
    if (await bcrypt.compare(newPassword, customer.password_hash)) {
      return res.status(400).json({ error: "Choose a new password different from your current password." });
    }
    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(newPassword, salt);
    await pool.execute(
      "UPDATE customers SET password_hash = ?, password_salt = ?, password_scheme = 'bcrypt', updated_at = UTC_TIMESTAMP(3) WHERE id = ?",
      [passwordHash, salt, customer.id]
    );
    await pool.execute("DELETE FROM customer_sessions WHERE customer_id = ? AND id <> ?", [customer.id, customer.session_id]);
    return res.json({ success: true, message: "Password updated. Other signed-in devices have been signed out." });
  } catch (error) { return next(error); }
});

const preferenceColumns = ["marketingEmail", "marketingSms", "productAlertsEmail", "productAlertsSms"];
const defaults = { marketingEmail: false, marketingSms: false, productAlertsEmail: false, productAlertsSms: false };
function mapPreferences(row) {
  return row ? {
    marketingEmail: Boolean(row.marketing_email),
    marketingSms: Boolean(row.marketing_sms),
    productAlertsEmail: Boolean(row.product_alerts_email),
    productAlertsSms: Boolean(row.product_alerts_sms),
    updatedAt: row.updated_at || null
  } : { ...defaults, updatedAt: null };
}

router.get("/account/preferences", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");
    const customer = await getCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in again." });
    const [rows] = await pool.execute(
      "SELECT marketing_email, marketing_sms, product_alerts_email, product_alerts_sms, updated_at FROM customer_communication_preferences WHERE customer_id = ? LIMIT 1",
      [customer.id]
    );
    return res.json({ preferences: mapPreferences(rows[0]) });
  } catch (error) { return next(error); }
});

router.patch("/account/preferences", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");
    const customer = await getCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in again." });
    const input = req.body?.preferences;
    if (!input || typeof input !== "object" || Array.isArray(input) ||
        preferenceColumns.some(key => typeof input[key] !== "boolean")) {
      return res.status(400).json({ error: "Choose a setting for each communication preference." });
    }
    const values = [
      input.marketingEmail ? 1 : 0,
      input.marketingSms ? 1 : 0,
      input.productAlertsEmail ? 1 : 0,
      input.productAlertsSms ? 1 : 0
    ];
    await pool.execute(
      `INSERT INTO customer_communication_preferences
       (customer_id, marketing_email, marketing_sms, product_alerts_email, product_alerts_sms, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))
       ON DUPLICATE KEY UPDATE marketing_email = VALUES(marketing_email),
         marketing_sms = VALUES(marketing_sms), product_alerts_email = VALUES(product_alerts_email),
         product_alerts_sms = VALUES(product_alerts_sms), updated_at = UTC_TIMESTAMP(3)`,
      [customer.id, ...values]
    );
    const [rows] = await pool.execute(
      "SELECT marketing_email, marketing_sms, product_alerts_email, product_alerts_sms, updated_at FROM customer_communication_preferences WHERE customer_id = ? LIMIT 1",
      [customer.id]
    );
    return res.json({ success: true, preferences: mapPreferences(rows[0]) });
  } catch (error) { return next(error); }
});

export async function ensureCustomerCommunicationPreferencesSchema() {
  await pool.execute(`CREATE TABLE IF NOT EXISTS customer_communication_preferences (
    customer_id VARCHAR(191) NOT NULL,
    marketing_email TINYINT(1) NOT NULL DEFAULT 0,
    marketing_sms TINYINT(1) NOT NULL DEFAULT 0,
    product_alerts_email TINYINT(1) NOT NULL DEFAULT 0,
    product_alerts_sms TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (customer_id),
    INDEX idx_customer_communication_preferences_updated (updated_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
}

export default router;
