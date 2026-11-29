import { Router } from "express";
import { pool } from "./db.js";
import { getAuthenticatedCustomer } from "./customerAuth.js";

const router = Router();
let schemaReady;

const OPTIONS = {
  categories: ["Necklaces", "Earrings", "Rings", "Bracelets", "Bangles", "Pendants", "Sets", "Anklets"],
  styles: ["Minimal", "Statement", "Traditional", "Contemporary", "Everyday", "Festive"],
  occasions: ["Daily wear", "Work", "Festive", "Wedding", "Party", "Gifting"],
  finishes: ["Gold tone", "Rose-gold tone", "Silver tone", "Antique gold tone", "Pearl", "Kundan", "Polki"]
};

async function ensureStylePreferencesSchema() {
  if (!schemaReady) {
    schemaReady = pool.execute(`CREATE TABLE IF NOT EXISTS customer_style_preferences (
      customer_id VARCHAR(191) NOT NULL PRIMARY KEY,
      categories JSON NOT NULL,
      styles JSON NOT NULL,
      occasions JSON NOT NULL,
      finishes JSON NOT NULL,
      updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`)
      .catch(error => { schemaReady = null; throw error; });
  }
  await schemaReady;
}

function parseList(value, allowed) {
  let parsed = value;
  if (typeof parsed === "string") {
    try { parsed = JSON.parse(parsed); } catch { parsed = []; }
  }
  if (!Array.isArray(parsed)) return [];
  return [...new Set(parsed.filter(item => typeof item === "string" && allowed.includes(item)))].slice(0, allowed.length);
}

function mapPreferences(row) {
  return {
    categories: parseList(row?.categories, OPTIONS.categories),
    styles: parseList(row?.styles, OPTIONS.styles),
    occasions: parseList(row?.occasions, OPTIONS.occasions),
    finishes: parseList(row?.finishes, OPTIONS.finishes),
    updatedAt: row?.updated_at ? new Date(row.updated_at).toISOString() : null
  };
}

async function requireCustomer(req, res) {
  res.set("Cache-Control", "no-store");
  const customer = await getAuthenticatedCustomer(req);
  if (!customer) {
    res.status(401).json({ error: "Please sign in again." });
    return null;
  }
  await ensureStylePreferencesSchema();
  return customer;
}

router.get("/style-preferences", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const [rows] = await pool.execute(
      "SELECT categories, styles, occasions, finishes, updated_at FROM customer_style_preferences WHERE customer_id = ? LIMIT 1",
      [customer.id]
    );
    return res.json({ preferences: mapPreferences(rows[0]) });
  } catch (error) { return next(error); }
});

router.patch("/style-preferences", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const input = req.body?.preferences;
    if (!input || typeof input !== "object" || Array.isArray(input)) {
      return res.status(400).json({ error: "Choose valid style preferences." });
    }
    const preferences = {
      categories: parseList(input.categories, OPTIONS.categories),
      styles: parseList(input.styles, OPTIONS.styles),
      occasions: parseList(input.occasions, OPTIONS.occasions),
      finishes: parseList(input.finishes, OPTIONS.finishes)
    };
    await pool.execute(
      `INSERT INTO customer_style_preferences (customer_id, categories, styles, occasions, finishes)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE categories = VALUES(categories), styles = VALUES(styles),
         occasions = VALUES(occasions), finishes = VALUES(finishes), updated_at = UTC_TIMESTAMP(3)`,
      [customer.id, JSON.stringify(preferences.categories), JSON.stringify(preferences.styles),
        JSON.stringify(preferences.occasions), JSON.stringify(preferences.finishes)]
    );
    const [rows] = await pool.execute(
      "SELECT categories, styles, occasions, finishes, updated_at FROM customer_style_preferences WHERE customer_id = ? LIMIT 1",
      [customer.id]
    );
    return res.json({ success: true, preferences: mapPreferences(rows[0]) });
  } catch (error) { return next(error); }
});

export default router;
