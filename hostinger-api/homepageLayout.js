import { Router } from "express";
import { pool } from "./db.js";
import { requireAdminAuth } from "./adminAuth.js";

import { DEFAULT_HOMEPAGE_LAYOUT, validateHomepageLayout } from "./homepageLayoutPolicy.js";
import { createEditorialSchedule, normalizeEditorialSchedule, getEditorialScheduleStatus, getEffectiveEditorial } from "./editorialSchedulePolicy.js";

const admin = Router();
const publicRouter = Router();
const adminOnly = Router();
adminOnly.use(requireAdminAuth);

let schemaReady;
async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = pool.execute(`CREATE TABLE IF NOT EXISTS storefront_settings (
      setting_key VARCHAR(100) NOT NULL PRIMARY KEY,
      setting_value TEXT NOT NULL,
      updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`).catch((error) => {
      schemaReady = undefined;
      throw error;
    });
  }
  await schemaReady;
}

async function readSetting(key, fallback) {
  await ensureSchema();
  const [rows] = await pool.execute("SELECT setting_value FROM storefront_settings WHERE setting_key=? LIMIT 1", [key]);
  if (!rows.length) return fallback;
  try {
    return validateHomepageLayout(JSON.parse(rows[0].setting_value));
  } catch {
    return fallback;
  }
}

function layoutSettingKey(kind, collection) {
  return collection ? "homepage_layout_" + kind + "_" + collection : "homepage_layout_" + kind;
}
async function readLayout(kind, collection) {
  const shared = await readSetting(layoutSettingKey(kind, null), DEFAULT_HOMEPAGE_LAYOUT);
  if (!collection) return shared;
  return readSetting(layoutSettingKey(kind, collection), shared);
}

async function writeSetting(key, value) {
  await ensureSchema();
  await pool.execute(
    "INSERT INTO storefront_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)",
    [key, JSON.stringify(value)]
  );
}

function layoutScheduleKey(collection) {
  return collection ? "homepage_layout_schedule_" + collection : "homepage_layout_schedule";
}
async function readLayoutSchedule(collection) {
  await ensureSchema();
  const [rows] = await pool.execute("SELECT setting_value FROM storefront_settings WHERE setting_key=? LIMIT 1", [layoutScheduleKey(collection)]);
  if (!rows.length) return null;
  try {
    const schedule = normalizeEditorialSchedule(JSON.parse(rows[0].setting_value));
    if (!schedule) return null;
    return {
      ...schedule,
      content: validateHomepageLayout(schedule.content),
      previousPublished: validateHomepageLayout(schedule.previousPublished)
    };
  } catch { return null; }
}
async function writeLayoutSchedule(collection, schedule) {
  await ensureSchema();
  if (!schedule) {
    await pool.execute("DELETE FROM storefront_settings WHERE setting_key=?", [layoutScheduleKey(collection)]);
    return;
  }
  await pool.execute("INSERT INTO storefront_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)", [layoutScheduleKey(collection), JSON.stringify(schedule)]);
}
async function readLayoutRecord(collection) {
  const [draft, published, ownSchedule] = await Promise.all([
    readLayout("draft", collection),
    readLayout("published", collection),
    readLayoutSchedule(collection)
  ]);
  let schedule = ownSchedule;
  let scheduleCollection = collection;
  if (collection) {
    const [overrideRows] = await pool.execute(
      "SELECT setting_key FROM storefront_settings WHERE setting_key=? LIMIT 1",
      [layoutSettingKey("published", collection)]
    );
    if (!overrideRows.length) {
      const sharedSchedule = await readLayoutSchedule(null);
      const ownStatus = getEditorialScheduleStatus(ownSchedule);
      const sharedStatus = getEditorialScheduleStatus(sharedSchedule);
      if ((!ownSchedule || ownStatus === "expired") && sharedSchedule && sharedStatus !== "expired") {
        schedule = sharedSchedule;
        scheduleCollection = null;
      }
    }
  }
  return { draft, published, schedule, scheduleCollection };
}
function mapLayoutRecord(record, collection) {
  return {
    draft: record.draft,
    published: record.published,
    schedule: record.schedule ? { startsAtUtc: record.schedule.startsAtUtc, endsAtUtc: record.schedule.endsAtUtc } : null,
    scheduleStatus: getEditorialScheduleStatus(record.schedule),
    scheduleCollection: record.schedule ? (record.scheduleCollection || "shared") : null,
    collection: collection || "shared"
  };
}

adminOnly.get("/", async (req, res, next) => {
  try {
    const collection = collectionFrom(req.query.productCollection);
    const record = await readLayoutRecord(collection);
    res.set("Cache-Control", "no-store").json(mapLayoutRecord(record, collection));
  } catch (error) { if (error instanceof Error && /product collection/i.test(error.message)) return res.status(400).json({ error: error.message }); next(error); }
});

adminOnly.put("/draft", async (req, res, next) => {
  try {
    const layout = validateHomepageLayout(req.body);
    const collection = collectionFrom(req.body?.productCollection);
    await writeSetting(layoutSettingKey("draft", collection), layout);
    res.set("Cache-Control", "no-store").json({ success: true, draft: layout, collection: collection || "shared" });
  } catch (error) {
    if (error instanceof Error && /homepage|section|position|supported|duplicated|enabled|order|exactly once|cards per view|carousel|product collection/i.test(error.message)) {
      return res.status(400).json({ error: error.message });
    }
    next(error);
  }
});

adminOnly.post("/publish", async (req, res, next) => {
  try {
    const collection = collectionFrom(req.body?.productCollection);
    const draft = await readLayout("draft", collection);
    await writeSetting(layoutSettingKey("published", collection), draft);
    await writeLayoutSchedule(collection, null);
    res.set("Cache-Control", "no-store").json({ success: true, published: draft, schedule: null, scheduleStatus: "none", collection: collection || "shared" });
  } catch (error) { if (error instanceof Error && /product collection/i.test(error.message)) return res.status(400).json({ error: error.message }); next(error); }
});

adminOnly.post("/schedule", async (req, res, next) => {
  try {
    const collection = collectionFrom(req.body?.productCollection);
    const record = await readLayoutRecord(collection);
    if (collection && record.schedule && record.scheduleCollection === null) {
      return res.status(409).json({ error: "A Shared homepage layout schedule is active for both collections. Manage or clear it from the Shared homepage version first." });
    }
    const schedule = createEditorialSchedule(req.body || {}, record.draft, record.published);
    await writeLayoutSchedule(collection, schedule);
    res.set("Cache-Control", "no-store").json({ ...mapLayoutRecord({ ...record, schedule }, collection), success: true });
  } catch (error) {
    if (error instanceof Error && /date|time|future|expiry|end/i.test(error.message)) return res.status(400).json({ error: error.message });
    next(error);
  }
});

adminOnly.post("/schedule/cancel", async (req, res, next) => {
  try {
    const collection = collectionFrom(req.body?.productCollection);
    const current = await readLayoutRecord(collection);
    const scheduleCollection = current.scheduleCollection === "shared" || current.scheduleCollection === null ? null : current.scheduleCollection;
    await writeLayoutSchedule(scheduleCollection, null);
    const record = await readLayoutRecord(collection);
    res.set("Cache-Control", "no-store").json({ ...mapLayoutRecord(record, collection), success: true });
  } catch (error) { next(error); }
});

publicRouter.get("/", async (req, res, next) => {
  try {
    const collection = collectionFrom(req.query.productCollection);
    const record = await readLayoutRecord(collection);
    const layout = getEffectiveEditorial(record);
    res.set("Cache-Control", "no-store").json({ layout, collection: collection || "shared" });
  } catch (error) { if (error instanceof Error && /product collection/i.test(error.message)) return res.status(400).json({ error: error.message }); next(error); }
});

admin.use("/", adminOnly);
export { publicRouter as publicHomepageLayoutRouter };
export default admin;


// Editable copy and artwork for the remaining homepage content sections.
// Kept separately from layout visibility/order so drafts never affect the live homepage.
export const DEFAULT_HOMEPAGE_CONTENT = Object.freeze({
  version: 1,
  price: {
    eyebrow: "PRICE CURATION",
    title: "Shop by Price",
    description: "Find stunning handcrafted jewellery suited to your style and budget.",
    links: [
      { label: "Under ₹999", href: "/shop?price=under-999" },
      { label: "₹1,000 to ₹1,999", href: "/shop?price=1000-2000" },
      { label: "₹2,000 and above", href: "/shop?price=above-2000" },
      { label: "All pieces", href: "/shop" }
    ]
  },
  story: {
    eyebrow: "OUR STORY",
    title: "More Than Just Jewellery",
    paragraphs: [
      "SARINE is a premium Indian fashion jewellery brand created to bring timeless elegance to your everyday moments. We celebrate traditional motifs through modern design, curating versatile pieces that seamlessly elevate both celebrations and daily attire.",
      "We believe in accessible luxury — exquisite craftsmanship, refined finishes, and enduring beauty at honest, direct prices. Every piece is crafted so you can express your personal grace with confidence and ease."
    ],
    imageUrl: "/images/optimized/our-story.webp",
    ctaText: "Our Story",
    ctaLink: "/about",
    pillars: [
      { title: "Thoughtfully Designed", description: "for Everyday Elegance" },
      { title: "Artisanal Heritage", description: "& Modern Craft" },
      { title: "Accessible Luxury", description: "for Every You" }
    ]
  },
  care: {
    eyebrow: "ATELIER CARE PHILOSOPHY",
    title: "The Art of Jewellery Preservation",
    description: "A little everyday care can help your jewellery retain its finish. Keep pieces dry, store them separately, and handle them gently. Care needs may vary by material and finish, so follow any product-specific guidance.",
    steps: [
      { title: "The Last Touch", description: "Put your jewellery on after perfumes, lotions, and hair products have dried completely." },
      { title: "Separate Storage", description: "Keep each piece in a clean, dry pouch or box, away from other jewellery to reduce scratches and tangling." },
      { title: "Gentle Cleaning", description: "After wearing, wipe gently with a soft, dry, lint-free cloth. Avoid harsh cleaners and polishing chemicals." },
      { title: "Keep It Dry", description: "Remove jewellery before bathing, swimming, or exercising, and keep it away from moisture and household chemicals." }
    ]
  },
  contact: {
    eyebrow: "STAY IN TOUCH",
    title: "Connect With SARINE",
    description: "Have questions about styling, care, or your order? Connect with our customer care team on our",
    linkText: "Contact page",
    linkHref: "/contact"
  }
});

function validateHomepageContent(input) {
  if (!input || typeof input !== "object" || input.version !== 1) throw new Error("Homepage content version is invalid.");
  const text = (value, label, max, required = true) => {
    if (typeof value !== "string") throw new Error(label + " must be text.");
    const clean = value.trim();
    if ((required && !clean) || clean.length > max) throw new Error(label + (required ? " is required" : " is too long") + " (maximum " + max + " characters).");
    return clean;
  };
  const internalPath = (value, label) => {
    const path = text(value, label, 500);
    if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\n") || path.includes("\\r")) throw new Error(label + " must be an internal site path.");
    return path;
  };
  const imagePath = text(input.story?.imageUrl, "Our Story image", 2048);
  if (!(imagePath.startsWith("/") && !imagePath.startsWith("//")) && !imagePath.toLowerCase().startsWith("https://")) throw new Error("Our Story image must be an uploaded site image or HTTPS URL.");
  const list = (value, count, label, maxTitle, maxDescription) => {
    if (!Array.isArray(value) || value.length !== count) throw new Error(label + " must contain exactly " + count + " items.");
    return value.map((item, index) => ({
      title: text(item?.title, label + " " + (index + 1) + " title", maxTitle),
      description: text(item?.description, label + " " + (index + 1) + " description", maxDescription)
    }));
  };
  if (!Array.isArray(input.price?.links) || input.price.links.length !== 4) throw new Error("Shop by Price must contain exactly four links.");
  return {
    version: 1,
    price: {
      eyebrow: text(input.price.eyebrow, "Price eyebrow", 80),
      title: text(input.price.title, "Price heading", 120),
      description: text(input.price.description, "Price description", 300),
      links: input.price.links.map((item, index) => ({
        label: text(item?.label, "Price link " + (index + 1) + " label", 60),
        href: internalPath(item?.href, "Price link " + (index + 1) + " destination")
      }))
    },
    story: {
      eyebrow: text(input.story?.eyebrow, "Our Story eyebrow", 80),
      title: text(input.story?.title, "Our Story heading", 140),
      paragraphs: (() => {
        if (!Array.isArray(input.story?.paragraphs) || input.story.paragraphs.length !== 2) throw new Error("Our Story must contain exactly two paragraphs.");
        return input.story.paragraphs.map((item, index) => text(item, "Our Story paragraph " + (index + 1), 700));
      })(),
      imageUrl: imagePath,
      ctaText: text(input.story?.ctaText, "Our Story button label", 60),
      ctaLink: internalPath(input.story?.ctaLink, "Our Story button destination"),
      pillars: list(input.story?.pillars, 3, "Brand pillar", 60, 100)
    },
    care: {
      eyebrow: text(input.care?.eyebrow, "Care eyebrow", 80),
      title: text(input.care?.title, "Care heading", 140),
      description: text(input.care?.description, "Care introduction", 500),
      steps: list(input.care?.steps, 4, "Care step", 60, 300)
    },
    contact: {
      eyebrow: text(input.contact?.eyebrow, "Contact eyebrow", 80),
      title: text(input.contact?.title, "Contact heading", 140),
      description: text(input.contact?.description, "Contact description", 300),
      linkText: text(input.contact?.linkText, "Contact link label", 60),
      linkHref: internalPath(input.contact?.linkHref, "Contact link destination")
    }
  };
}

async function readHomepageContent(key) {
  await ensureSchema();
  const [rows] = await pool.execute("SELECT setting_value FROM storefront_settings WHERE setting_key=? LIMIT 1", [key]);
  if (!rows.length) return DEFAULT_HOMEPAGE_CONTENT;
  try { return validateHomepageContent(JSON.parse(rows[0].setting_value)); }
  catch { return DEFAULT_HOMEPAGE_CONTENT; }
}
async function writeHomepageContent(key, content) {
  await ensureSchema();
  await pool.execute(
    "INSERT INTO storefront_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)",
    [key, JSON.stringify(content)]
  );
}

function collectionFrom(value) { const v = String(value || "").trim().toLowerCase(); if (!v) return null; if (v !== "artificial" && v !== "demi-fine") throw new Error("Product collection must be artificial or demi-fine."); return v; }
function collectionKey(base, collection) { return collection ? base + "_" + collection : base; }
function contentScheduleKey(collection) { return collection ? "homepage_content_schedule_" + collection : "homepage_content_schedule"; }
async function readContentSchedule(collection) {
  await ensureSchema();
  const [rows] = await pool.execute("SELECT setting_value FROM storefront_settings WHERE setting_key=? LIMIT 1", [contentScheduleKey(collection)]);
  if (!rows.length) return null;
  try { return normalizeEditorialSchedule(JSON.parse(rows[0].setting_value)); } catch { return null; }
}
async function writeContentSchedule(collection, schedule) {
  await ensureSchema();
  if (!schedule) {
    await pool.execute("DELETE FROM storefront_settings WHERE setting_key=?", [contentScheduleKey(collection)]);
    return;
  }
  await pool.execute("INSERT INTO storefront_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)", [contentScheduleKey(collection), JSON.stringify(schedule)]);
}
async function readContentRecord(collection) {
  const [draft, published, schedule] = await Promise.all([
    readHomepageContent(collectionKey("homepage_content_draft", collection)),
    readHomepageContent(collectionKey("homepage_content_published", collection)),
    readContentSchedule(collection)
  ]);
  return { draft, published, schedule };
}
function mapContentRecord(record) {
  return { draft: record.draft, published: record.published,
    schedule: record.schedule ? { startsAtUtc: record.schedule.startsAtUtc, endsAtUtc: record.schedule.endsAtUtc } : null,
    scheduleStatus: getEditorialScheduleStatus(record.schedule) };
}
adminOnly.get("/content", async (req, res, next) => {
  try {
    const record = await readContentRecord(collectionFrom(req.query.productCollection));
    res.set("Cache-Control", "no-store").json(mapContentRecord(record));
  } catch (error) { next(error); }
});
adminOnly.put("/content/draft", async (req, res, next) => {
  try {
    const content = validateHomepageContent(req.body);
    await writeHomepageContent(collectionKey("homepage_content_draft", collectionFrom(req.body?.productCollection)), content);
    res.set("Cache-Control", "no-store").json({ success: true, draft: content });
  } catch (error) {
    if (error instanceof Error && /must|is required|maximum|exactly|destination|image|version|characters|path/i.test(error.message)) return res.status(400).json({ error: error.message });
    next(error);
  }
});
adminOnly.post("/content/publish", async (req, res, next) => {
  try {
    const collection = collectionFrom(req.body?.productCollection);
    const draft = await readHomepageContent(collectionKey("homepage_content_draft", collection));
    await writeHomepageContent(collectionKey("homepage_content_published", collection), draft);
    await writeContentSchedule(collection, null);
    res.set("Cache-Control", "no-store").json({ success: true, published: draft, schedule: null, scheduleStatus: "none" });
  } catch (error) { next(error); }
});
adminOnly.post("/content/schedule", async (req, res, next) => {
  try {
    const collection = collectionFrom(req.body?.productCollection);
    const record = await readContentRecord(collection);
    const schedule = createEditorialSchedule(req.body || {}, record.draft, record.published);
    await writeContentSchedule(collection, schedule);
    res.set("Cache-Control", "no-store").json({ ...mapContentRecord({ ...record, schedule }), success: true });
  } catch (error) { next(error); }
});
adminOnly.post("/content/schedule/cancel", async (req, res, next) => {
  try {
    const collection = collectionFrom(req.body?.productCollection);
    await writeContentSchedule(collection, null);
    const record = await readContentRecord(collection);
    res.set("Cache-Control", "no-store").json({ ...mapContentRecord(record), success: true });
  } catch (error) { next(error); }
});
publicRouter.get("/content", async (req, res, next) => {
  try {
    const collection = collectionFrom(req.query.productCollection);
    const record = await readContentRecord(collection);
    const content = getEffectiveEditorial(record);
    res.set("Cache-Control", "no-store").json({ content });
  } catch (error) { next(error); }
});
