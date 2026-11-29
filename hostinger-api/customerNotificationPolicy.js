import crypto from "node:crypto";

/**
 * Write an idempotent customer-facing order notification inside the caller's
 * existing transaction. Notifications are keyed by customer, order and event,
 * so retries cannot create duplicate feed entries.
 */
export async function createCustomerOrderNotification(connection, {
  customerId,
  orderNumber,
  event,
  title,
  message
}) {
  if (!customerId || !orderNumber || !event || !title || !message) return;
  const digest = crypto.createHash("sha256")
    .update(`sarine:customer-order-notification:${customerId}:${orderNumber}:${event}`)
    .digest("hex");
  const id = `${digest.slice(0, 8)}-${digest.slice(8, 12)}-4${digest.slice(13, 16)}-a${digest.slice(17, 20)}-${digest.slice(20, 32)}`;
  await connection.execute(
    `INSERT IGNORE INTO customer_notifications
     (id, customer_id, notification_type, title, message, action_url, created_at)
     VALUES (?, ?, 'order', ?, ?, '/account', UTC_TIMESTAMP(3))`,
    [id, String(customerId), String(title).slice(0, 160), String(message).slice(0, 1000)]
  );
}
