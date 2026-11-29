import { Router } from "express";
import crypto from "node:crypto";
import { pool } from "./db.js";
import { getAuthenticatedCustomer } from "./customerAuth.js";

const router = Router();
let schemaReady;

async function ensureCustomerProductFeatureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await pool.execute(`CREATE TABLE IF NOT EXISTS customer_recently_viewed (
        customer_id VARCHAR(191) NOT NULL,
        product_id VARCHAR(191) NOT NULL,
        viewed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        PRIMARY KEY (customer_id, product_id),
        INDEX idx_customer_recently_viewed_order (customer_id, viewed_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
      await pool.execute(`CREATE TABLE IF NOT EXISTS customer_product_alerts (
        id VARCHAR(36) NOT NULL PRIMARY KEY,
        customer_id VARCHAR(191) NOT NULL,
        product_id VARCHAR(191) NOT NULL,
        alert_type ENUM('back_in_stock', 'price_drop') NOT NULL,
        baseline_price DECIMAL(10,2) NULL,
        created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        UNIQUE KEY uq_customer_product_alert (customer_id, product_id, alert_type),
        INDEX idx_customer_product_alert_customer (customer_id, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    })().catch(error => { schemaReady = null; throw error; });
  }
  await schemaReady;
}

async function requireCustomer(req, res) {
  res.set("Cache-Control", "no-store");
  const customer = await getAuthenticatedCustomer(req);
  if (!customer) {
    res.status(401).json({ error: "Please sign in again." });
    return null;
  }
  await ensureCustomerProductFeatureSchema();
  return customer;
}

// Cross-device recently viewed history for signed-in customers.
router.get("/recently-viewed", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const [rows] = await pool.execute(
      `SELECT rv.product_id, rv.viewed_at
       FROM customer_recently_viewed rv
       INNER JOIN products p ON p.id = rv.product_id AND p.status = 'active'
       WHERE rv.customer_id = ?
       ORDER BY rv.viewed_at DESC LIMIT 12`,
      [customer.id]
    );
    return res.json({ productIds: rows.map(row => row.product_id) });
  } catch (error) { return next(error); }
});

router.post("/recently-viewed/:productId", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const productId = String(req.params.productId || "").trim();
    if (!productId || productId.length > 191) return res.status(400).json({ error: "Invalid product." });
    const [products] = await pool.execute(
      "SELECT id FROM products WHERE id = ? AND status = 'active' LIMIT 1",
      [productId]
    );
    if (!products.length) return res.status(404).json({ error: "Product is unavailable." });
    await pool.execute(
      `INSERT INTO customer_recently_viewed (customer_id, product_id, viewed_at)
       VALUES (?, ?, UTC_TIMESTAMP(3))
       ON DUPLICATE KEY UPDATE viewed_at = UTC_TIMESTAMP(3)`,
      [customer.id, productId]
    );
    await pool.execute(
      `DELETE FROM customer_recently_viewed
       WHERE customer_id = ? AND product_id NOT IN (
         SELECT product_id FROM (
           SELECT product_id FROM customer_recently_viewed
           WHERE customer_id = ? ORDER BY viewed_at DESC LIMIT 12
         ) recent_items
       )`,
      [customer.id, customer.id]
    );
    return res.json({ success: true });
  } catch (error) { return next(error); }
});

// Alert state is derived from the live catalogue price/stock at read time.
// Delivery channels are deliberately not claimed here; MSG91 activation is separate.
router.get("/product-alerts", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const [rows] = await pool.execute(
      `SELECT a.id, a.product_id, a.alert_type, a.baseline_price, a.created_at,
              p.name AS product_name, p.slug AS product_slug, p.price AS current_price,
              p.stock AS current_stock, p.status AS product_status,
              p.images AS product_images
       FROM customer_product_alerts a
       LEFT JOIN products p ON p.id = a.product_id
       WHERE a.customer_id = ?
       ORDER BY a.created_at DESC LIMIT 100`,
      [customer.id]
    );
    return res.json({ alerts: rows.map(row => {
      let images = [];
      try { images = Array.isArray(row.product_images) ? row.product_images : JSON.parse(row.product_images || "[]"); } catch {}
      const currentPrice = Number(row.current_price) || 0;
      const currentStock = Number(row.current_stock) || 0;
      const active = row.product_status === "active";
      const triggered = active && (row.alert_type === "back_in_stock" ? currentStock > 0 :
        row.baseline_price !== null && currentPrice < Number(row.baseline_price));
      return {
        id: row.id, productId: row.product_id, type: row.alert_type,
        productName: row.product_name || "Unavailable product",
        productSlug: row.product_slug || null,
        image: images[0] || null,
        baselinePrice: row.baseline_price === null ? null : Number(row.baseline_price),
        currentPrice, currentStock, isAvailable: active, isTriggered: triggered,
        createdAt: row.created_at
      };
    }) });
  } catch (error) { return next(error); }
});

router.post("/product-alerts", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const productId = String(req.body?.productId || "").trim();
    const type = String(req.body?.type || "");
    if (!productId || productId.length > 191 || !["back_in_stock", "price_drop"].includes(type)) {
      return res.status(400).json({ error: "Choose a valid product and alert type." });
    }
    const [products] = await pool.execute(
      "SELECT id, price, stock, status FROM products WHERE id = ? LIMIT 1",
      [productId]
    );
    if (!products.length || products[0].status !== "active") return res.status(404).json({ error: "This product is no longer available." });
    const product = products[0];
    if (type === "back_in_stock" && Number(product.stock) > 0) {
      return res.status(409).json({ error: "This product is already in stock." });
    }
    const [existing] = await pool.execute(
      "SELECT id FROM customer_product_alerts WHERE customer_id = ? AND product_id = ? AND alert_type = ? LIMIT 1",
      [customer.id, productId, type]
    );
    if (existing.length) return res.json({ success: true, alreadySubscribed: true, alertId: existing[0].id });
    const id = crypto.randomUUID();
    await pool.execute(
      "INSERT INTO customer_product_alerts (id, customer_id, product_id, alert_type, baseline_price) VALUES (?, ?, ?, ?, ?)",
      [id, customer.id, productId, type, type === "price_drop" ? Number(product.price) : null]
    );
    return res.status(201).json({ success: true, alertId: id });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") return res.json({ success: true, alreadySubscribed: true });
    return next(error);
  }
});

router.delete("/product-alerts/:id", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const id = String(req.params.id || "");
    const [result] = await pool.execute(
      "DELETE FROM customer_product_alerts WHERE id = ? AND customer_id = ?",
      [id, customer.id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: "Alert subscription not found." });
    return res.json({ success: true });
  } catch (error) { return next(error); }
});

export default router;
