import express, { Router } from "express";
import rateLimit from "express-rate-limit";
import crypto from "node:crypto";
import { pool } from "./db.js";
import { getAuthenticatedCustomer } from "./customerAuth.js";

const router = Router();

async function requireCustomer(req, res) {
  res.set("Cache-Control", "no-store");
  const customer = await getAuthenticatedCustomer(req);
  if (!customer) {
    res.status(401).json({ error: "Please sign in again." });
    return null;
  }
  return customer;
}

function parseDate(value) {
  return value ? new Date(value).toISOString() : null;
}

// Customer-owned wishlist. Product IDs are always scoped to the signed-in customer.
router.get("/wishlist", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const [rows] = await pool.execute(
      `SELECT w.product_id, w.created_at
       FROM customer_wishlist_items w
       INNER JOIN products p ON p.id = w.product_id AND p.status = 'active'
       WHERE w.customer_id = ?
       ORDER BY w.created_at DESC
       LIMIT 500`,
      [customer.id]
    );
    return res.json({ productIds: rows.map(row => row.product_id) });
  } catch (error) { return next(error); }
});

router.post("/wishlist/:productId", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const productId = String(req.params.productId || "").trim();
    if (!productId || productId.length > 191) {
      return res.status(400).json({ error: "Invalid product." });
    }
    const [products] = await pool.execute(
      "SELECT id FROM products WHERE id = ? AND status = 'active' LIMIT 1",
      [productId]
    );
    if (!products.length) return res.status(404).json({ error: "Product is unavailable." });
    await pool.execute(
      "INSERT IGNORE INTO customer_wishlist_items (customer_id, product_id) VALUES (?, ?)",
      [customer.id, productId]
    );
    return res.status(200).json({ success: true, productId });
  } catch (error) { return next(error); }
});

router.delete("/wishlist/:productId", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const productId = String(req.params.productId || "").trim();
    if (!productId || productId.length > 191) {
      return res.status(400).json({ error: "Invalid product." });
    }
    await pool.execute(
      "DELETE FROM customer_wishlist_items WHERE customer_id = ? AND product_id = ?",
      [customer.id, productId]
    );
    return res.json({ success: true, productId });
  } catch (error) { return next(error); }
});

// A review can only be created against an order and product owned by this
// authenticated customer after the order has reached confirmed delivery.
// Reviews are available only for products in the signed-in customer's delivered orders.
let reviewMediaSchemaReady;
async function ensureCustomerReviewMediaSchema() {
  if (!reviewMediaSchemaReady) {
    reviewMediaSchemaReady = (async () => {
      await pool.query(`CREATE TABLE IF NOT EXISTS product_reviews (
        id CHAR(36) NOT NULL PRIMARY KEY, product_id VARCHAR(191) NOT NULL, order_id VARCHAR(191) NOT NULL,
        customer_id VARCHAR(191) NULL, customer_name VARCHAR(120) NOT NULL, customer_email VARCHAR(254) NOT NULL,
        rating TINYINT UNSIGNED NOT NULL, title VARCHAR(160) NOT NULL DEFAULT '', comment TEXT NOT NULL,
        status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending', admin_reply VARCHAR(1000) NULL,
        image_urls TEXT NULL, video_urls TEXT NULL,
        created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
        updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
        UNIQUE KEY uq_review_order_product (order_id, product_id),
        INDEX idx_reviews_product_status (product_id, status, created_at),
        INDEX idx_reviews_status_date (status, created_at),
        INDEX idx_reviews_customer_date (customer_id, created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
      const [imageColumns] = await pool.execute(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'product_reviews' AND COLUMN_NAME = 'image_urls'"
      );
      if (!imageColumns.length) {
        try { await pool.query("ALTER TABLE product_reviews ADD COLUMN image_urls TEXT NULL"); }
        catch (error) { if (error.code !== "ER_DUP_FIELDNAME") throw error; }
      }
      const [customerColumns] = await pool.execute(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'product_reviews' AND COLUMN_NAME = 'customer_id'"
      );
      if (!customerColumns.length) {
        try { await pool.query("ALTER TABLE product_reviews ADD COLUMN customer_id VARCHAR(191) NULL"); }
        catch (error) { if (error.code !== "ER_DUP_FIELDNAME") throw error; }
      }
      const [videoColumns] = await pool.execute(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'product_reviews' AND COLUMN_NAME = 'video_urls'"
      );
      if (!videoColumns.length) {
        try { await pool.query("ALTER TABLE product_reviews ADD COLUMN video_urls TEXT NULL"); }
        catch (error) { if (error.code !== "ER_DUP_FIELDNAME") throw error; }
      }
      await pool.query(`CREATE TABLE IF NOT EXISTS media_assets (
        id CHAR(36) NOT NULL PRIMARY KEY, file_name VARCHAR(255) NOT NULL, mime_type VARCHAR(32) NOT NULL,
        file_size INT UNSIGNED NOT NULL, image_data MEDIUMBLOB NOT NULL, uploaded_by VARCHAR(255) NOT NULL,
        created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), KEY idx_media_created_at (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
    })().catch(error => { reviewMediaSchemaReady = undefined; throw error; });
  }
  await reviewMediaSchemaReady;
}

const customerReviewMediaLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 12, standardHeaders: "draft-8", legacyHeaders: false, message: { error: "You have reached the hourly review media upload limit. Please try again later." } });

router.post("/reviews/media", async (req, res, next) => {
  const customer = await requireCustomer(req, res);
  if (!customer) return;
  req.reviewCustomer = customer;
  next();
}, customerReviewMediaLimit, express.raw({
  type: ["image/jpeg", "image/png", "image/webp", "video/mp4", "video/webm"],
  limit: "12mb"
}), async (req, res, next) => {
  try {
    const customer = req.reviewCustomer;
    const mimeType = String(req.headers["content-type"] || "").split(";")[0].toLowerCase();
    const isImage = ["image/jpeg", "image/png", "image/webp"].includes(mimeType);
    const isVideo = ["video/mp4", "video/webm"].includes(mimeType);
    const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    const maxBytes = isImage ? 2 * 1024 * 1024 : 12 * 1024 * 1024;
    const validSignature = mimeType === "image/jpeg" ? buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))
      : mimeType === "image/png" ? buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      : mimeType === "image/webp" ? buffer.subarray(0, 4).toString() === "RIFF" && buffer.subarray(8, 12).toString() === "WEBP"
      : mimeType === "video/mp4" ? buffer.subarray(4, 8).toString() === "ftyp"
      : mimeType === "video/webm" ? buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))
      : false;
    if ((!isImage && !isVideo) || !buffer.length || buffer.length > maxBytes || !validSignature) {
      return res.status(400).json({ error: isImage ? "Photos must be JPEG, PNG or WebP and no larger than 2 MB." : "Upload a supported MP4/WebM video trimmed to 15 seconds and no larger than 12 MB." });
    }
    await ensureCustomerReviewMediaSchema();
    const id = crypto.randomUUID();
    const extension = mimeType === "image/jpeg" ? "jpg" : mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : mimeType === "video/mp4" ? "mp4" : "webm";
    await pool.execute(
      "INSERT INTO media_assets (id, file_name, mime_type, file_size, image_data, uploaded_by) VALUES (?, ?, ?, ?, ?, ?)",
      [id, "customer-review-" + id + "." + extension, mimeType, buffer.length, buffer, String(customer.id)]
    );
    return res.status(201).json({ success: true, media: { id, url: "/api/media/" + id, mimeType, size: buffer.length } });
  } catch (error) {
    if (error.status === 413) return res.status(413).json({ error: "The trimmed media file is too large. Please use a smaller file." });
    return next(error);
  }
});

router.get("/reviews", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    await ensureCustomerReviewMediaSchema();
    const [rows] = await pool.execute(
      `SELECT id, product_id, order_id, rating, title, comment, status,
              admin_reply, image_urls, video_urls, created_at, updated_at
       FROM product_reviews WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100`,
      [customer.id]
    );
    return res.json({ reviews: rows.map(row => {
      let imageUrls = []; let videoUrls = [];
      try { imageUrls = row.image_urls ? JSON.parse(row.image_urls) : []; } catch {}
      try { videoUrls = row.video_urls ? JSON.parse(row.video_urls) : []; } catch {}
      const createdAt = parseDate(row.created_at);
      const editUntil = createdAt ? new Date(new Date(createdAt).getTime() + 15 * 86400000).toISOString() : null;
      return {
        id: row.id, productId: row.product_id, orderId: row.order_id, rating: Number(row.rating),
        title: row.title, comment: row.comment, status: row.status, adminReply: row.admin_reply || null,
        imageUrls, videoUrls, createdAt, editUntil,
        editable: Boolean(editUntil && Date.now() <= new Date(editUntil).getTime()), verifiedPurchase: true
      };
    }) });
  } catch (error) { return next(error); }
});

router.post("/reviews", async (req, res, next) => {
  let connection;
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    await ensureCustomerReviewMediaSchema();
    const orderNumber = String(req.body?.orderNumber || "").trim().toUpperCase();
    const productId = String(req.body?.productId || "").trim();
    const rating = Number(req.body?.rating);
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const comment = typeof req.body?.comment === "string" ? req.body.comment.trim() : "";
    const imageIds = Array.isArray(req.body?.imageIds) ? req.body.imageIds : [];
    const videoId = typeof req.body?.videoId === "string" ? req.body.videoId : "";
    if (!/^SAR-\d{6}$/.test(orderNumber) || !productId || productId.length > 191) return res.status(400).json({ error: "Choose a valid delivered order and product." });
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return res.status(400).json({ error: "Rating must be between 1 and 5." });
    if (title.length < 3 || title.length > 160 || comment.length < 10 || comment.length > 4000) return res.status(400).json({ error: "Enter a review title (3–160 characters) and review (10–4,000 characters)." });
    if (imageIds.length > 3 || imageIds.some(id => typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id)) || new Set(imageIds).size !== imageIds.length) return res.status(400).json({ error: "You can attach up to 3 photos." });
    if (videoId && !/^[a-f0-9-]{36}$/i.test(videoId)) return res.status(400).json({ error: "Invalid review video." });
    const mediaIds = [...imageIds, ...(videoId ? [videoId] : [])];
    if (mediaIds.length) {
      const placeholders = mediaIds.map(() => "?").join(",");
      const [media] = await pool.execute(
        `SELECT id, mime_type FROM media_assets WHERE id IN (${placeholders}) AND uploaded_by = ?`,
        [...mediaIds, String(customer.id)]
      );
      if (media.length !== mediaIds.length) return res.status(400).json({ error: "One or more review uploads are missing. Please upload them again." });
      if (imageIds.some(id => !media.some(item => item.id === id && String(item.mime_type).startsWith("image/"))) ||
          (videoId && !media.some(item => item.id === videoId && String(item.mime_type).startsWith("video/")))) {
        return res.status(400).json({ error: "Review media type does not match the selected upload." });
      }
    }
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [orders] = await connection.execute(
      `SELECT id, order_status, delivered_at FROM orders
       WHERE order_number = ? AND customer_id = ? AND COALESCE(is_test, 0) = 0 LIMIT 1 FOR UPDATE`,
      [orderNumber, customer.id]
    );
    if (!orders.length || orders[0].order_status !== "delivered" || !orders[0].delivered_at) {
      await connection.rollback();
      return res.status(403).json({ error: "Reviews are available only after an order in your account is confirmed delivered." });
    }
    const orderId = orders[0].id;
    const [items] = await connection.execute("SELECT product_name FROM order_items WHERE order_id = ? AND product_id = ? LIMIT 1", [orderId, productId]);
    if (!items.length) { await connection.rollback(); return res.status(403).json({ error: "This product is not part of the selected order." }); }
    const [existing] = await connection.execute("SELECT id FROM product_reviews WHERE customer_id = ? AND order_id = ? AND product_id = ? LIMIT 1", [customer.id, orderId, productId]);
    if (existing.length) { await connection.rollback(); return res.status(409).json({ error: "You have already reviewed this product for this order." }); }
    const id = crypto.randomUUID();
    const imageUrls = imageIds.map(mediaId => "/api/media/" + mediaId);
    const videoUrls = videoId ? ["/api/media/" + videoId] : [];
    await connection.execute(
      `INSERT INTO product_reviews
       (id, product_id, order_id, customer_id, customer_name, customer_email, rating, title, comment, image_urls, video_urls, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')`,
      [id, productId, orderId, customer.id, customer.name, customer.email || "", rating, title, comment, JSON.stringify(imageUrls), JSON.stringify(videoUrls)]
    );
    await connection.commit();
    return res.status(201).json({ success: true, message: "Your review is now published.", review: { id, productId, orderId, rating, title, comment, status: "approved", imageUrls, videoUrls, verifiedPurchase: true } });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "You have already reviewed this product for this order." });
    return next(error);
  } finally { connection?.release(); }
});

router.patch("/reviews/:reviewId", async (req, res, next) => {
  let connection;
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const id = String(req.params.reviewId || "");
    const rating = Number(req.body?.rating);
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const comment = typeof req.body?.comment === "string" ? req.body.comment.trim() : "";
    if (!/^[a-f0-9-]{36}$/i.test(id) || !Number.isInteger(rating) || rating < 1 || rating > 5 ||
        title.length < 3 || title.length > 160 || comment.length < 10 || comment.length > 4000) {
      return res.status(400).json({ error: "Enter a valid rating, title and review." });
    }
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      "SELECT id, created_at FROM product_reviews WHERE id = ? AND customer_id = ? LIMIT 1 FOR UPDATE",
      [id, customer.id]
    );
    if (!rows.length) { await connection.rollback(); return res.status(404).json({ error: "Review not found." }); }
    const deadline = new Date(rows[0].created_at).getTime() + 15 * 86400000;
    if (!Number.isFinite(deadline) || Date.now() > deadline) {
      await connection.rollback();
      return res.status(403).json({ error: "The 15-day review editing period has ended. This review can no longer be changed." });
    }
    await connection.execute(
      "UPDATE product_reviews SET rating = ?, title = ?, comment = ? WHERE id = ? AND customer_id = ?",
      [rating, title, comment, id, customer.id]
    );
    await connection.commit();
    return res.json({ success: true, message: "Your review has been updated. The original 15-day editing deadline has not changed." });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    return next(error);
  } finally { connection?.release(); }
});

// Full tracking history is available only for orders owned by this account.
router.get("/orders/:orderNumber/timeline", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const orderNumber = String(req.params.orderNumber || "").trim().toUpperCase();
    if (!/^SAR-\d{6}$/.test(orderNumber)) return res.status(400).json({ error: "Invalid order number." });
    const [orders] = await pool.execute(
      "SELECT id, order_status, shipped_at, delivered_at, estimated_delivery, courier_name, tracking_number, tracking_url FROM orders WHERE order_number = ? AND customer_id = ? LIMIT 1",
      [orderNumber, customer.id]
    );
    if (!orders.length) return res.status(404).json({ error: "Order not found in your account." });
    const order = orders[0];
    const [history] = await pool.execute(
      "SELECT old_status, new_status, note, created_at FROM order_status_history WHERE order_id = ? ORDER BY created_at ASC, id ASC",
      [order.id]
    );
    return res.json({
      orderNumber,
      currentStatus: order.order_status,
      courier: order.courier_name || null,
      trackingNumber: order.tracking_number || null,
      trackingUrl: order.tracking_url || null,
      shippedAt: parseDate(order.shipped_at),
      deliveredAt: parseDate(order.delivered_at),
      estimatedDelivery: parseDate(order.estimated_delivery),
      timeline: history.map(row => ({
        previousStatus: row.old_status || null,
        status: row.new_status,
        note: row.note || null,
        createdAt: parseDate(row.created_at)
      }))
    });
  } catch (error) { return next(error); }
});

// Read-only wallet endpoints until SARINE's earning/redemption policy is approved.
router.get("/rewards", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const [accounts] = await pool.execute(
      "SELECT balance_points, lifetime_earned, lifetime_redeemed FROM customer_reward_accounts WHERE customer_id = ? LIMIT 1",
      [customer.id]
    );
    const [transactions] = await pool.execute(
      `SELECT transaction_type, points_delta, balance_after, description, created_at
       FROM customer_reward_transactions
       WHERE customer_id = ? ORDER BY created_at DESC LIMIT 50`,
      [customer.id]
    );
    const account = accounts[0] || {};
    return res.json({
      balancePoints: Number(account.balance_points || 0),
      lifetimeEarned: Number(account.lifetime_earned || 0),
      lifetimeRedeemed: Number(account.lifetime_redeemed || 0),
      transactions: transactions.map(row => ({
        type: row.transaction_type,
        points: Number(row.points_delta),
        balanceAfter: Number(row.balance_after),
        description: row.description,
        createdAt: parseDate(row.created_at)
      })),
      programmeActive: false
    });
  } catch (error) { return next(error); }
});

router.get("/vouchers", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    // Expire personal vouchers server-side as soon as their validity ends.
    // Redeemed and administratively revoked vouchers retain their terminal state.
    await pool.execute(
      `UPDATE customer_vouchers
       SET status = 'expired'
       WHERE customer_id = ?
         AND expires_at IS NOT NULL
         AND expires_at <= UTC_TIMESTAMP(3)
         AND status NOT IN ('used', 'redeemed', 'cancelled', 'canceled', 'revoked', 'void', 'expired')`,
      [customer.id]
    );
    const [rows] = await pool.execute(
      `SELECT id, source_type, code, discount_type, discount_value, min_order,
              max_discount, starts_at, expires_at, status, redeemed_order_number, created_at
       FROM customer_vouchers
       WHERE customer_id = ?
       ORDER BY created_at DESC LIMIT 100`,
      [customer.id]
    );
    return res.json({ vouchers: rows.map(row => ({
      id: row.id,
      source: row.source_type,
      code: row.code,
      discountType: row.discount_type,
      discountValue: Number(row.discount_value),
      minimumOrder: Number(row.min_order),
      maximumDiscount: row.max_discount === null ? null : Number(row.max_discount),
      startsAt: parseDate(row.starts_at),
      expiresAt: parseDate(row.expires_at),
      status: row.status,
      redeemedOrderNumber: row.redeemed_order_number || null,
      createdAt: parseDate(row.created_at)
    })) });
  } catch (error) { return next(error); }
});

// A referral qualifies only after the referred customer's first eligible
// non-test purchase is delivered, the 7-day return window has elapsed, and no
// return/refund is recorded. Only the referrer earns one ₹200 voucher reward.
// When issued, that voucher must expire 30 days after its issue timestamp.
// This records a pending reward only; voucher issuance and checkout redemption
// remain disabled until the programme is separately enabled.
async function qualifyMaturedReferrals(customerId) {
  const [pending] = await pool.execute(
    `SELECT id FROM customer_referrals
     WHERE referrer_customer_id = ? AND status = 'pending'
       AND referred_customer_id IS NOT NULL
     ORDER BY created_at ASC LIMIT 100`,
    [customerId]
  );
  for (const item of pending) {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [referralRows] = await connection.execute(
        `SELECT id, referrer_customer_id, referred_customer_id, status
         FROM customer_referrals WHERE id = ? FOR UPDATE`,
        [item.id]
      );
      const referral = referralRows[0];
      if (!referral || referral.status !== "pending" || !referral.referred_customer_id) {
        await connection.rollback();
        continue;
      }
      const [orders] = await connection.execute(
        `SELECT o.id
         FROM orders o
         WHERE o.customer_id = ?
           AND COALESCE(o.is_test, 0) = 0
           AND o.order_status = 'delivered'
           AND o.delivered_at IS NOT NULL
           AND o.delivered_at <= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 7 DAY)
           AND COALESCE(o.refund_needed, 0) = 0
           AND COALESCE(o.refund_amount, 0) = 0
           AND (o.payment_status = 'paid' OR LOWER(COALESCE(o.payment_method, '')) = 'cod')
           AND NOT EXISTS (
             SELECT 1 FROM returns r
             WHERE r.order_id = o.id
               AND LOWER(COALESCE(r.status, 'pending')) <> 'rejected'
           )
         ORDER BY COALESCE(o.created_at, o.delivered_at) ASC, o.id ASC
         LIMIT 1 FOR UPDATE`,
        [referral.referred_customer_id]
      );
      if (!orders.length) {
        await connection.rollback();
        continue;
      }
      const orderId = orders[0].id;
      await connection.execute(
        `UPDATE customer_referrals
         SET status = 'qualified', qualifying_order_id = ?,
             qualified_at = UTC_TIMESTAMP(3), updated_at = UTC_TIMESTAMP(3)
         WHERE id = ? AND status = 'pending'`,
        [orderId, referral.id]
      );
      const referenceKey = `referral:${referral.id}:referrer`;
      await connection.execute(
        `INSERT IGNORE INTO customer_referral_rewards
         (id, referral_id, customer_id, reward_type, reward_amount, status, reference_key)
         VALUES (?, ?, ?, 'voucher', 200, 'pending', ?)`,
        [crypto.randomUUID(), referral.id, referral.referrer_customer_id, referenceKey]
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback().catch(() => {});
      throw error;
    } finally {
      connection.release();
    }
  }
}

// Each customer receives one stable referral code. Qualification is recorded
// automatically; only the referrer earns ₹200, with 30-day voucher validity
// starting on issuance. Issuance remains disabled until separately enabled.
router.get("/referrals", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    let [codes] = await pool.execute(
      "SELECT referral_code FROM customer_referral_codes WHERE customer_id = ? LIMIT 1",
      [customer.id]
    );
    if (!codes.length) {
      for (let attempt = 0; attempt < 3 && !codes.length; attempt += 1) {
        const code = `SARINE-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
        try {
          await pool.execute(
            "INSERT INTO customer_referral_codes (customer_id, referral_code) VALUES (?, ?)",
            [customer.id, code]
          );
        } catch (error) {
          if (error.code !== "ER_DUP_ENTRY") throw error;
        }
        [codes] = await pool.execute(
          "SELECT referral_code FROM customer_referral_codes WHERE customer_id = ? LIMIT 1",
          [customer.id]
        );
      }
    }
    if (!codes.length) throw new Error("Unable to create a referral code. Please try again.");
    await qualifyMaturedReferrals(customer.id);
    const [rows] = await pool.execute(
      `SELECT status, attributed_at, qualified_at, rewarded_at
       FROM customer_referrals
       WHERE referrer_customer_id = ?
       ORDER BY created_at DESC LIMIT 100`,
      [customer.id]
    );
    return res.json({
      referralCode: codes[0].referral_code,
      referrals: rows.map(row => ({
        status: row.status,
        attributedAt: parseDate(row.attributed_at),
        qualifiedAt: parseDate(row.qualified_at),
        rewardedAt: parseDate(row.rewarded_at)
      })),
      rewardAmount: 200,
      rewardType: "voucher",
      voucherValidityDays: 30,
      rewardRecipient: "referrer",
      rewardsEnabled: false
    });
  } catch (error) { return next(error); }
});

router.post("/referrals/attribute", async (req, res, next) => {
  let connection;
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const referralCode = String(req.body?.referralCode || "").trim().toUpperCase();
    if (!/^SARINE-[A-F0-9]{8}$/.test(referralCode)) {
      return res.status(400).json({ error: "Enter a valid SARINE referral code." });
    }
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [referrers] = await connection.execute(
      `SELECT c.id, c.email_normalized, c.phone_normalized
       FROM customer_referral_codes rc
       INNER JOIN customers c ON c.id = rc.customer_id AND c.status = 'active'
       WHERE rc.referral_code = ? LIMIT 1 FOR UPDATE`,
      [referralCode]
    );
    if (!referrers.length) {
      await connection.rollback();
      return res.status(404).json({ error: "Referral code not found." });
    }
    const referrer = referrers[0];
    const [selfRows] = await connection.execute(
      "SELECT email_normalized, phone_normalized FROM customers WHERE id = ? LIMIT 1",
      [customer.id]
    );
    const sameEmail = selfRows[0]?.email_normalized && referrer.email_normalized &&
      String(selfRows[0].email_normalized).toLowerCase() === String(referrer.email_normalized).toLowerCase();
    const samePhone = selfRows[0]?.phone_normalized && referrer.phone_normalized &&
      String(selfRows[0].phone_normalized) === String(referrer.phone_normalized);
    if (referrer.id === customer.id || sameEmail || samePhone) {
      await connection.rollback();
      return res.status(400).json({ error: "You cannot apply your own referral code." });
    }
    const [existingReferral] = await connection.execute(
      "SELECT id FROM customer_referrals WHERE referred_customer_id = ? LIMIT 1",
      [customer.id]
    );
    const [existingOrders] = await connection.execute(
      "SELECT id FROM orders WHERE customer_id = ? LIMIT 1",
      [customer.id]
    );
    if (existingReferral.length || existingOrders.length) {
      await connection.rollback();
      return res.status(409).json({ error: "A referral code can only be applied before your first order and only once." });
    }
    await connection.execute(
      `INSERT INTO customer_referrals
       (id, referrer_customer_id, referred_customer_id, referral_code, status)
       VALUES (?, ?, ?, ?, 'pending')`,
      [crypto.randomUUID(), referrer.id, customer.id, referralCode]
    );
    await connection.commit();
    return res.status(201).json({ success: true, message: "Referral code linked to your account. Reward eligibility will be confirmed under the published programme rules." });
  } catch (error) {
    if (connection) await connection.rollback().catch(() => {});
    if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "A referral code has already been applied to this account." });
    return next(error);
  } finally { connection?.release(); }
});

router.get("/notifications", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const [rows] = await pool.execute(
      `SELECT id, notification_type, title, message, action_url, read_at, created_at
       FROM customer_notifications
       WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100`,
      [customer.id]
    );
    return res.json({
      unreadCount: rows.filter(row => !row.read_at).length,
      notifications: rows.map(row => ({
        id: row.id,
        type: row.notification_type,
        title: row.title,
        message: row.message,
        actionUrl: row.action_url || null,
        readAt: parseDate(row.read_at),
        createdAt: parseDate(row.created_at)
      }))
    });
  } catch (error) { return next(error); }
});

router.patch("/notifications/:id/read", async (req, res, next) => {
  try {
    const customer = await requireCustomer(req, res);
    if (!customer) return;
    const [result] = await pool.execute(
      "UPDATE customer_notifications SET read_at = CURRENT_TIMESTAMP(3) WHERE id = ? AND customer_id = ? AND read_at IS NULL",
      [req.params.id, customer.id]
    );
    if (!result.affectedRows) {
      const [rows] = await pool.execute(
        "SELECT id FROM customer_notifications WHERE id = ? AND customer_id = ? LIMIT 1",
        [req.params.id, customer.id]
      );
      if (!rows.length) return res.status(404).json({ error: "Notification not found." });
    }
    return res.json({ success: true });
  } catch (error) { return next(error); }
});

export default router;
