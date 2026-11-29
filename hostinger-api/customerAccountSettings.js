import { Router } from "express";
import crypto from "node:crypto";
import { pool } from "./db.js";
import { getAuthenticatedCustomer } from "./customerAuth.js";
import { requireAdminAuth } from "./adminAuth.js";

const customerRouter = Router();
const adminRouter = Router();
adminRouter.use(requireAdminAuth);
const COOKIE_NAME = "sarine_customer_session";

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}
function currentSessionId(req) {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== COOKIE_NAME) continue;
    try {
      const token = decodeURIComponent(part.slice(separator + 1).trim());
      return /^[a-f0-9]{64}$/i.test(token) ? hashToken(token) : null;
    } catch { return null; }
  }
  return null;
}
function noStore(res) { res.set("Cache-Control", "no-store"); }
function mapPreferences(row) {
  return {
    emailOrderUpdates: row ? Boolean(row.email_order_updates) : true,
    smsOrderUpdates: row ? Boolean(row.sms_order_updates) : false,
    emailPromotions: row ? Boolean(row.email_promotions) : false,
    smsPromotions: row ? Boolean(row.sms_promotions) : false,
    updatedAt: row?.updated_at ? new Date(row.updated_at).toISOString() : null
  };
}
function mapDeletionRequest(row) {
  return {
    id: row.id, reason: row.reason || "", status: row.status,
    adminNotes: row.admin_notes || "",
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null
  };
}


customerRouter.get("/security", async (req, res, next) => {
  try {
    noStore(res);
    const customer = await getAuthenticatedCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in again." });
    const [rows] = await pool.execute(
      "SELECT email_verified_at, phone_normalized, google_sub FROM customers WHERE id = ? AND status = 'active' LIMIT 1",
      [customer.id]
    );
    if (!rows.length) return res.status(403).json({ error: "This customer account is not currently available." });
    return res.json({
      emailVerified: Boolean(rows[0].email_verified_at),
      phoneVerified: Boolean(rows[0].phone_normalized),
      googleLinked: Boolean(rows[0].google_sub)
    });
  } catch (error) { return next(error); }
});

customerRouter.get("/preferences", async (req, res, next) => {
  try {
    noStore(res);
    const customer = await getAuthenticatedCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in again." });
    const [rows] = await pool.execute(
      "SELECT email_order_updates, sms_order_updates, email_promotions, sms_promotions, updated_at FROM customer_communication_preferences WHERE customer_id = ? LIMIT 1",
      [customer.id]
    );
    return res.json({ preferences: mapPreferences(rows[0]) });
  } catch (error) { return next(error); }
});

customerRouter.patch("/preferences", async (req, res, next) => {
  try {
    noStore(res);
    const customer = await getAuthenticatedCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in again." });
    const fields = ["emailOrderUpdates", "smsOrderUpdates", "emailPromotions", "smsPromotions"];
    if (!fields.every((field) => typeof req.body?.[field] === "boolean")) {
      return res.status(400).json({ error: "Choose a valid setting for each communication preference." });
    }
    const values = [
      req.body.emailOrderUpdates ? 1 : 0,
      req.body.smsOrderUpdates ? 1 : 0,
      req.body.emailPromotions ? 1 : 0,
      req.body.smsPromotions ? 1 : 0
    ];
    await pool.execute(
      "INSERT INTO customer_communication_preferences " +
      "(customer_id, email_order_updates, sms_order_updates, email_promotions, sms_promotions, email_promotions_consent_at, sms_promotions_consent_at, updated_at) " +
      "VALUES (?, ?, ?, ?, ?, IF(? = 1, UTC_TIMESTAMP(3), NULL), IF(? = 1, UTC_TIMESTAMP(3), NULL), UTC_TIMESTAMP(3)) " +
      "ON DUPLICATE KEY UPDATE email_order_updates = VALUES(email_order_updates), sms_order_updates = VALUES(sms_order_updates), " +
      "email_promotions = VALUES(email_promotions), sms_promotions = VALUES(sms_promotions), " +
      "email_promotions_consent_at = IF(VALUES(email_promotions) = 1, COALESCE(email_promotions_consent_at, UTC_TIMESTAMP(3)), NULL), " +
      "sms_promotions_consent_at = IF(VALUES(sms_promotions) = 1, COALESCE(sms_promotions_consent_at, UTC_TIMESTAMP(3)), NULL), updated_at = UTC_TIMESTAMP(3)",
      [customer.id, ...values, values[2], values[3]]
    );
    const [rows] = await pool.execute(
      "SELECT email_order_updates, sms_order_updates, email_promotions, sms_promotions, updated_at FROM customer_communication_preferences WHERE customer_id = ? LIMIT 1",
      [customer.id]
    );
    return res.json({ success: true, preferences: mapPreferences(rows[0]) });
  } catch (error) { return next(error); }
});

customerRouter.get("/sessions", async (req, res, next) => {
  try {
    noStore(res);
    const customer = await getAuthenticatedCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in again." });
    const activeId = currentSessionId(req);
    const [rows] = await pool.execute(
      "SELECT id, created_at, last_used_at, expires_at FROM customer_sessions " +
      "WHERE customer_id = ? AND expires_at > UTC_TIMESTAMP(3) ORDER BY last_used_at DESC, created_at DESC",
      [customer.id]
    );
    return res.json({ sessions: rows.map((row) => ({
      id: row.id, isCurrent: Boolean(activeId && row.id === activeId),
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
      lastUsedAt: row.last_used_at ? new Date(row.last_used_at).toISOString() : null,
      expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null
    })) });
  } catch (error) { return next(error); }
});

customerRouter.post("/sessions/revoke-others", async (req, res, next) => {
  try {
    noStore(res);
    const customer = await getAuthenticatedCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in again." });
    const activeId = currentSessionId(req);
    if (!activeId) return res.status(401).json({ error: "Your current session could not be verified. Please sign in again." });
    const [result] = await pool.execute(
      "DELETE FROM customer_sessions WHERE customer_id = ? AND id <> ?",
      [customer.id, activeId]
    );
    return res.json({ success: true, revokedCount: Number(result.affectedRows) || 0 });
  } catch (error) { return next(error); }
});

customerRouter.get("/deletion-request", async (req, res, next) => {
  try {
    noStore(res);
    const customer = await getAuthenticatedCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in again." });
    const [rows] = await pool.execute(
      "SELECT id, reason, status, admin_notes, created_at, updated_at FROM customer_account_deletion_requests " +
      "WHERE customer_id = ? ORDER BY created_at DESC LIMIT 1",
      [customer.id]
    );
    return res.json({ request: rows[0] ? mapDeletionRequest(rows[0]) : null });
  } catch (error) { return next(error); }
});

customerRouter.post("/deletion-request", async (req, res, next) => {
  let connection;
  try {
    noStore(res);
    const customer = await getAuthenticatedCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in again." });
    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 1000) : "";
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [ownerRows] = await connection.execute("SELECT id FROM customers WHERE id = ? AND status = 'active' FOR UPDATE", [customer.id]);
    if (!ownerRows.length) {
      await connection.rollback();
      return res.status(403).json({ error: "This customer account is not currently available." });
    }
    const [existing] = await connection.execute(
      "SELECT id FROM customer_account_deletion_requests WHERE customer_id = ? AND status IN ('pending', 'under_review') LIMIT 1 FOR UPDATE",
      [customer.id]
    );
    if (existing.length) {
      await connection.rollback();
      return res.status(409).json({ error: "You already have an account deletion request under review." });
    }
    const id = crypto.randomUUID();
    await connection.execute(
      "INSERT INTO customer_account_deletion_requests (id, customer_id, reason, status, created_at, updated_at) VALUES (?, ?, ?, 'pending', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))",
      [id, customer.id, reason || null]
    );
    await connection.commit();
    return res.status(201).json({ success: true, request: { id, reason, status: "pending" } });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    return next(error);
  } finally { connection?.release(); }
});

customerRouter.delete("/deletion-request", async (req, res, next) => {
  try {
    noStore(res);
    const customer = await getAuthenticatedCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in again." });
    const [result] = await pool.execute(
      "UPDATE customer_account_deletion_requests SET status = 'cancelled', updated_at = UTC_TIMESTAMP(3) WHERE customer_id = ? AND status = 'pending'",
      [customer.id]
    );
    if (!result.affectedRows) return res.status(409).json({ error: "Only a pending deletion request can be cancelled." });
    return res.json({ success: true });
  } catch (error) { return next(error); }
});

adminRouter.get("/", async (req, res, next) => {
  try {
    noStore(res);
    const status = String(req.query.status || "open");
    const allowed = ["open", "pending", "under_review", "completed", "rejected", "cancelled", "all"];
    if (!allowed.includes(status)) return res.status(400).json({ error: "Invalid request status filter." });
    const where = status === "open" ? "r.status IN ('pending', 'under_review')" : status === "all" ? "1 = 1" : "r.status = ?";
    const values = status === "open" || status === "all" ? [] : [status];
    const [rows] = await pool.execute(
      "SELECT r.id, r.customer_id, r.reason, r.status, r.admin_notes, r.created_at, r.updated_at, " +
      "c.name AS customer_name, c.email AS customer_email, c.phone AS customer_phone " +
      "FROM customer_account_deletion_requests r INNER JOIN customers c ON c.id = r.customer_id " +
      "WHERE " + where + " ORDER BY r.created_at DESC LIMIT 200",
      values
    );
    return res.json({ requests: rows.map((row) => ({
      id: row.id, customerId: row.customer_id, customerName: row.customer_name || "",
      customerEmail: row.customer_email || "", customerPhone: row.customer_phone || "",
      reason: row.reason || "", status: row.status, adminNotes: row.admin_notes || "",
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
      updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null
    })) });
  } catch (error) { return next(error); }
});

adminRouter.patch("/:id", async (req, res, next) => {
  try {
    noStore(res);
    const status = String(req.body?.status || "");
    if (!["under_review", "completed", "rejected"].includes(status)) {
      return res.status(400).json({ error: "Choose a valid request status." });
    }
    const notes = typeof req.body?.adminNotes === "string" ? req.body.adminNotes.trim().slice(0, 2000) : "";
    const [result] = await pool.execute(
      "UPDATE customer_account_deletion_requests SET status = ?, admin_notes = ?, reviewed_by_admin_id = ?, " +
      "reviewed_at = UTC_TIMESTAMP(3), updated_at = UTC_TIMESTAMP(3) WHERE id = ? AND status IN ('pending', 'under_review')",
      [status, notes || null, req.admin?.id || null, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: "Open account request not found." });
    return res.json({ success: true });
  } catch (error) { return next(error); }
});

export { customerRouter as customerAccountSettingsRouter, adminRouter as adminCustomerAccountRequestsRouter };
