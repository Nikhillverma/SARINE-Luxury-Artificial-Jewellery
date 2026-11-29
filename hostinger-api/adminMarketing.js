import { Router } from "express";
import { randomUUID } from "node:crypto";
import { requireAdminAuth } from "./adminAuth.js";
import { pool } from "./db.js";
import { ensureMarketingSchema, validateCouponPayload } from "./marketingPolicy.js";
import { validatePersonalVoucherInput, personalVoucherInsertValues } from "./customerVoucherAdminPolicy.js";

const router = Router();
router.use(requireAdminAuth);

function mapCoupon(row) {
  const now = Date.now();
  const startsAt = row.starts_at ? new Date(row.starts_at) : null;
  const expiresAt = new Date(row.expires_at);
  const effectiveStatus = row.status !== "active" ? "paused"
    : startsAt && startsAt.getTime() > now ? "scheduled"
    : expiresAt.getTime() < now ? "expired" : "active";
  return {
    id: row.id, code: row.code, discountType: row.discount_type,
    discountValue: Number(row.discount_value), minOrder: Number(row.min_order),
    maxDiscount: row.max_discount === null ? null : Number(row.max_discount),
    usageLimit: row.usage_limit === null ? null : Number(row.usage_limit),
    usedCount: Number(row.used_count), perCustomerLimit: Number(row.per_customer_limit),
    startsAt: row.starts_at, expiresAt: row.expires_at, status: effectiveStatus,
    enabled: row.status === "active"
  };
}

router.get("/coupons", async (_req, res, next) => {
  try {
    await ensureMarketingSchema();
    const [rows] = await pool.execute("SELECT * FROM marketing_coupons ORDER BY created_at DESC");
    res.set("Cache-Control", "no-store");
    res.json({ coupons: rows.map(mapCoupon) });
  } catch (error) { next(error); }
});

router.post("/coupons", async (req, res, next) => {
  try {
    await ensureMarketingSchema();
    const input = validateCouponPayload(req.body);
    const id = randomUUID();
    await pool.execute(
      "INSERT INTO marketing_coupons (id, code, discount_type, discount_value, min_order, max_discount, usage_limit, per_customer_limit, starts_at, expires_at, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      [id, input.code, input.discountType, input.discountValue, input.minOrder, input.maxDiscount, input.usageLimit, input.perCustomerLimit, input.startsAt, input.expiresAt, input.status]
    );
    const [rows] = await pool.execute("SELECT * FROM marketing_coupons WHERE id = ?", [id]);
    res.status(201).json({ coupon: mapCoupon(rows[0]) });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "A coupon with this code already exists." });
    if (error.message && /coupon|discount|minimum|expiry|start|usage|customer|maximum/i.test(error.message)) return res.status(400).json({ error: error.message });
    next(error);
  }
});

router.put("/coupons/:id", async (req, res, next) => {
  try {
    await ensureMarketingSchema();
    const input = validateCouponPayload(req.body);
    const [existing] = await pool.execute("SELECT id FROM marketing_coupons WHERE id = ?", [req.params.id]);
    if (!existing.length) return res.status(404).json({ error: "Coupon not found." });
    await pool.execute(
      "UPDATE marketing_coupons SET code = ?, discount_type = ?, discount_value = ?, min_order = ?, max_discount = ?, usage_limit = ?, per_customer_limit = ?, starts_at = ?, expires_at = ?, status = ? WHERE id = ?",
      [input.code, input.discountType, input.discountValue, input.minOrder, input.maxDiscount, input.usageLimit, input.perCustomerLimit, input.startsAt, input.expiresAt, input.status, req.params.id]
    );
    const [rows] = await pool.execute("SELECT * FROM marketing_coupons WHERE id = ?", [req.params.id]);
    res.json({ coupon: mapCoupon(rows[0]) });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "A coupon with this code already exists." });
    if (error.message && /coupon|discount|minimum|expiry|start|usage|customer|maximum/i.test(error.message)) return res.status(400).json({ error: error.message });
    next(error);
  }
});

router.patch("/coupons/:id/status", async (req, res, next) => {
  try {
    await ensureMarketingSchema();
    const status = req.body?.status === "active" ? "active" : req.body?.status === "paused" ? "paused" : null;
    if (!status) return res.status(400).json({ error: "Choose active or paused status." });
    const [result] = await pool.execute("UPDATE marketing_coupons SET status = ? WHERE id = ?", [status, req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: "Coupon not found." });
    res.json({ success: true });
  } catch (error) { next(error); }
});

router.delete("/coupons/:id", async (req, res, next) => {
  try {
    await ensureMarketingSchema();
    const [uses] = await pool.execute("SELECT COUNT(*) AS total FROM marketing_coupon_redemptions WHERE coupon_id = ?", [req.params.id]);
    if (Number(uses[0]?.total || 0) > 0) return res.status(409).json({ error: "This coupon has order history. Pause it instead of deleting it." });
    const [result] = await pool.execute("DELETE FROM marketing_coupons WHERE id = ?", [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ error: "Coupon not found." });
    res.json({ success: true });
  } catch (error) { next(error); }
});


function isMissingCustomerVoucherTable(error) {
  return error?.code === "ER_NO_SUCH_TABLE";
}

function mapPersonalVoucher(row) {
  return {
    id: row.id,
    customerEmail: row.customer_email,
    code: row.code,
    sourceType: row.source_type,
    discountType: row.discount_type,
    discountValue: Number(row.discount_value),
    minOrder: Number(row.min_order),
    maxDiscount: row.max_discount === null ? null : Number(row.max_discount),
    startsAt: row.starts_at,
    expiresAt: row.expires_at,
    status: row.status,
    redeemedOrderNumber: row.redeemed_order_number,
    createdAt: row.created_at
  };
}

// Personal vouchers are issued to one existing customer account, never as public coupons.
router.get("/personal-vouchers", async (req, res, next) => {
  try {
    const email = String(req.query.email || "").trim().toLowerCase();
    const values = [];
    let where = "";
    if (email) { where = "WHERE LOWER(c.email_normalized) = ?"; values.push(email); }
    const [rows] = await pool.execute(
      `SELECT v.*, c.email_normalized AS customer_email
       FROM customer_vouchers v
       INNER JOIN customers c ON c.id = v.customer_id
       ${where}
       ORDER BY v.created_at DESC LIMIT 200`,
      values
    );
    res.set("Cache-Control", "no-store");
    return res.json({ vouchers: rows.map(mapPersonalVoucher) });
  } catch (error) {
    if (isMissingCustomerVoucherTable(error)) return res.status(409).json({ error: "Customer Account Centre database migration is required before personal vouchers can be issued." });
    return next(error);
  }
});

router.post("/personal-vouchers", async (req, res, next) => {
  try {
    const input = validatePersonalVoucherInput(req.body);
    const [customers] = await pool.execute(
      "SELECT id, email_normalized FROM customers WHERE LOWER(email_normalized) = ? AND status = 'active' LIMIT 1",
      [input.customerEmail]
    );
    if (!customers.length) return res.status(404).json({ error: "No active customer account was found for this email." });
    const values = personalVoucherInsertValues(customers[0].id, input);
    await pool.execute(
      `INSERT INTO customer_vouchers
       (id, customer_id, source_type, source_reference, code, discount_type, discount_value,
        min_order, max_discount, starts_at, expires_at, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      values
    );
    const [rows] = await pool.execute(
      `SELECT v.*, c.email_normalized AS customer_email
       FROM customer_vouchers v INNER JOIN customers c ON c.id = v.customer_id
       WHERE v.id = ? LIMIT 1`,
      [values[0]]
    );
    return res.status(201).json({ voucher: mapPersonalVoucher(rows[0]) });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "A voucher with this code already exists." });
    if (isMissingCustomerVoucherTable(error)) return res.status(409).json({ error: "Customer Account Centre database migration is required before personal vouchers can be issued." });
    if (error.message && /email|voucher|discount|minimum|expiry|start|source|maximum/i.test(error.message)) return res.status(400).json({ error: error.message });
    return next(error);
  }
});

router.patch("/personal-vouchers/:id/revoke", async (req, res, next) => {
  try {
    const [result] = await pool.execute(
      "UPDATE customer_vouchers SET status = 'revoked', updated_at = UTC_TIMESTAMP(3) WHERE id = ? AND status = 'available'",
      [req.params.id]
    );
    if (!result.affectedRows) return res.status(409).json({ error: "Voucher not found or no longer available to revoke." });
    return res.json({ success: true });
  } catch (error) {
    if (isMissingCustomerVoucherTable(error)) return res.status(409).json({ error: "Customer Account Centre database migration is required before personal vouchers can be managed." });
    return next(error);
  }
});

export default router;
