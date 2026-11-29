import { Router } from "express";
import crypto from "node:crypto";
import rateLimit from "express-rate-limit";
import { pool } from "./db.js";
import { getAuthenticatedCustomer } from "./customerAuth.js";
import { requireAdminAuth } from "./adminAuth.js";

const customerRouter = Router();
const adminRouter = Router();
const ticketLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many support requests. Please try again later." }
});
const CATEGORIES = new Set(["general", "order", "delivery", "payment", "return", "product", "other"]);
const STATUSES = new Set(["open", "in_progress", "waiting_customer", "resolved", "closed"]);
let schemaReady;

async function ensureSupportSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS customer_support_tickets (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
          ticket_number VARCHAR(32) NOT NULL UNIQUE,
          customer_id VARCHAR(191) NOT NULL,
          order_id VARCHAR(191) NULL,
          order_number VARCHAR(32) NULL,
          category VARCHAR(32) NOT NULL,
          subject VARCHAR(120) NOT NULL,
          status VARCHAR(24) NOT NULL DEFAULT 'open',
          created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          INDEX idx_customer_support_customer (customer_id, updated_at),
          INDEX idx_customer_support_status (status, updated_at),
          INDEX idx_customer_support_order (order_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS customer_support_messages (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
          ticket_id BIGINT UNSIGNED NOT NULL,
          sender_type VARCHAR(16) NOT NULL,
          sender_id VARCHAR(191) NOT NULL,
          message TEXT NOT NULL,
          created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
          INDEX idx_support_messages_ticket (ticket_id, created_at),
          CONSTRAINT fk_support_messages_ticket FOREIGN KEY (ticket_id)
            REFERENCES customer_support_tickets(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);
    })().catch(error => { schemaReady = null; throw error; });
  }
  return schemaReady;
}

function ticketNumber(id) {
  return `SAR-SUP-${String(id).padStart(6, "0")}`;
}
function mapTicket(row) {
  return {
    id: Number(row.id),
    ticketNumber: row.ticket_number,
    orderNumber: row.order_number || null,
    category: row.category,
    subject: row.subject,
    status: row.status,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
    customer: row.customer_name ? { name: row.customer_name, email: row.customer_email, phone: row.customer_phone || "" } : undefined
  };
}
function mapMessage(row) {
  return {
    id: Number(row.id),
    senderType: row.sender_type,
    message: row.message,
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : null
  };
}
async function readMessages(ticketIds) {
  if (!ticketIds.length) return new Map();
  const placeholders = ticketIds.map(() => "?").join(",");
  const [rows] = await pool.query(
    `SELECT id, ticket_id, sender_type, message, created_at
     FROM customer_support_messages WHERE ticket_id IN (${placeholders})
     ORDER BY created_at ASC, id ASC`,
    ticketIds
  );
  const grouped = new Map();
  for (const row of rows) {
    const key = Number(row.ticket_id);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(mapMessage(row));
  }
  return grouped;
}

// Customer routes: every read/write is scoped to the authenticated customer.
customerRouter.get("/", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");
    const customer = await getAuthenticatedCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in to view your support requests." });
    await ensureSupportSchema();
    const [rows] = await pool.execute(
      `SELECT id, ticket_number, order_number, category, subject, status, created_at, updated_at
       FROM customer_support_tickets WHERE customer_id = ?
       ORDER BY updated_at DESC, id DESC LIMIT 50`,
      [customer.id]
    );
    const messages = await readMessages(rows.map(row => Number(row.id)));
    return res.json({ tickets: rows.map(row => ({ ...mapTicket(row), messages: messages.get(Number(row.id)) || [] })) });
  } catch (error) { return next(error); }
});

customerRouter.post("/", ticketLimiter, async (req, res, next) => {
  let connection;
  try {
    res.set("Cache-Control", "no-store");
    const customer = await getAuthenticatedCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in to contact SARINE support." });
    await ensureSupportSchema();
    const category = String(req.body?.category || "").trim().toLowerCase();
    const subject = String(req.body?.subject || "").trim();
    const message = String(req.body?.message || "").trim();
    const orderNumber = String(req.body?.orderNumber || "").trim().toUpperCase();
    if (!CATEGORIES.has(category)) return res.status(400).json({ error: "Choose a valid support topic." });
    if (subject.length < 5 || subject.length > 120) return res.status(400).json({ error: "Subject must be between 5 and 120 characters." });
    if (message.length < 10 || message.length > 3000) return res.status(400).json({ error: "Message must be between 10 and 3,000 characters." });
    connection = await pool.getConnection();
    await connection.beginTransaction();
    let orderId = null;
    if (orderNumber) {
      const [orders] = await connection.execute(
        "SELECT id FROM orders WHERE order_number = ? AND customer_id = ? LIMIT 1 FOR UPDATE",
        [orderNumber, customer.id]
      );
      if (!orders.length) {
        await connection.rollback();
        return res.status(404).json({ error: "That order could not be found in your account." });
      }
      orderId = orders[0].id;
    }
    const [insert] = await connection.execute(
      "INSERT INTO customer_support_tickets (ticket_number, customer_id, order_id, order_number, category, subject, status) VALUES ('PENDING', ?, ?, ?, ?, ?, 'open')",
      [customer.id, orderId, orderNumber || null, category, subject]
    );
    const id = Number(insert.insertId);
    const number = ticketNumber(id);
    await connection.execute("UPDATE customer_support_tickets SET ticket_number = ? WHERE id = ?", [number, id]);
    await connection.execute(
      "INSERT INTO customer_support_messages (ticket_id, sender_type, sender_id, message) VALUES (?, 'customer', ?, ?)",
      [id, customer.id, message]
    );
    await connection.commit();
    return res.status(201).json({ success: true, ticket: { id, ticketNumber: number, orderNumber: orderNumber || null, category, subject, status: "open" } });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    return next(error);
  } finally { connection?.release(); }
});

customerRouter.post("/:id/messages", ticketLimiter, async (req, res, next) => {
  let connection;
  try {
    res.set("Cache-Control", "no-store");
    const customer = await getAuthenticatedCustomer(req);
    if (!customer) return res.status(401).json({ error: "Please sign in to reply." });
    await ensureSupportSchema();
    const id = Number.parseInt(String(req.params.id), 10);
    const message = String(req.body?.message || "").trim();
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: "Invalid support ticket." });
    if (message.length < 2 || message.length > 3000) return res.status(400).json({ error: "Reply must be between 2 and 3,000 characters." });
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [tickets] = await connection.execute(
      "SELECT id, status FROM customer_support_tickets WHERE id = ? AND customer_id = ? FOR UPDATE",
      [id, customer.id]
    );
    if (!tickets.length) {
      await connection.rollback();
      return res.status(404).json({ error: "Support ticket not found." });
    }
    if (["resolved", "closed"].includes(tickets[0].status)) {
      await connection.rollback();
      return res.status(409).json({ error: "This ticket is closed. Open a new support request if you need more help." });
    }
    await connection.execute(
      "INSERT INTO customer_support_messages (ticket_id, sender_type, sender_id, message) VALUES (?, 'customer', ?, ?)",
      [id, customer.id, message]
    );
    await connection.execute(
      "UPDATE customer_support_tickets SET status = 'open', updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
      [id]
    );
    await connection.commit();
    return res.status(201).json({ success: true });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    return next(error);
  } finally { connection?.release(); }
});

// Admin routes are protected by the existing Hostinger admin session middleware.
adminRouter.use(requireAdminAuth);
adminRouter.get("/", async (req, res, next) => {
  try {
    res.set("Cache-Control", "no-store");
    await ensureSupportSchema();
    const status = typeof req.query.status === "string" ? req.query.status : "all";
    const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
    const conditions = [];
    const values = [];
    if (status !== "all") {
      if (!STATUSES.has(status)) return res.status(400).json({ error: "Invalid ticket status filter." });
      conditions.push("t.status = ?");
      values.push(status);
    }
    if (search) {
      const term = `%${search.toLowerCase()}%`;
      conditions.push("(LOWER(t.ticket_number) LIKE ? OR LOWER(t.subject) LIKE ? OR LOWER(t.order_number) LIKE ? OR LOWER(c.name) LIKE ? OR LOWER(c.email) LIKE ?)");
      values.push(term, term, term, term, term);
    }
    const where = conditions.length ? "WHERE " + conditions.join(" AND ") : "";
    const [rows] = await pool.execute(
      `SELECT t.id, t.ticket_number, t.order_number, t.category, t.subject, t.status, t.created_at, t.updated_at,
              c.name AS customer_name, c.email AS customer_email, c.phone AS customer_phone
       FROM customer_support_tickets t INNER JOIN customers c ON c.id = t.customer_id
       ${where} ORDER BY t.updated_at DESC, t.id DESC LIMIT 100`,
      values
    );
    const messages = await readMessages(rows.map(row => Number(row.id)));
    return res.json({ tickets: rows.map(row => ({ ...mapTicket(row), messages: messages.get(Number(row.id)) || [] })) });
  } catch (error) { return next(error); }
});

adminRouter.put("/:id", async (req, res, next) => {
  try {
    await ensureSupportSchema();
    const id = Number.parseInt(String(req.params.id), 10);
    const status = String(req.body?.status || "").trim();
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: "Invalid support ticket." });
    if (!STATUSES.has(status)) return res.status(400).json({ error: "Choose a valid ticket status." });
    const [result] = await pool.execute(
      "UPDATE customer_support_tickets SET status = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
      [status, id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: "Support ticket not found." });
    return res.json({ success: true, id, status });
  } catch (error) { return next(error); }
});

adminRouter.post("/:id/messages", async (req, res, next) => {
  let connection;
  try {
    await ensureSupportSchema();
    const id = Number.parseInt(String(req.params.id), 10);
    const message = String(req.body?.message || "").trim();
    if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: "Invalid support ticket." });
    if (message.length < 2 || message.length > 3000) return res.status(400).json({ error: "Reply must be between 2 and 3,000 characters." });
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [tickets] = await connection.execute("SELECT id FROM customer_support_tickets WHERE id = ? FOR UPDATE", [id]);
    if (!tickets.length) {
      await connection.rollback();
      return res.status(404).json({ error: "Support ticket not found." });
    }
    await connection.execute(
      "INSERT INTO customer_support_messages (ticket_id, sender_type, sender_id, message) VALUES (?, 'admin', ?, ?)",
      [id, String(req.admin?.id || req.admin?.email || "admin"), message]
    );
    await connection.execute(
      "UPDATE customer_support_tickets SET status = 'waiting_customer', updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
      [id]
    );
    await connection.commit();
    return res.status(201).json({ success: true });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    return next(error);
  } finally { connection?.release(); }
});

export { customerRouter as customerSupportRouter, adminRouter as adminSupportRouter };
