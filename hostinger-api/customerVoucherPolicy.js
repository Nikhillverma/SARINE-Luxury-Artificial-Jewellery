/**
 * Personal voucher validation and reservation.
 *
 * Only vouchers already issued to the authenticated customer are accepted.
 * Voucher discount terms are read from the customer's own MariaDB voucher row;
 * no reward values or issuance rules are created here.
 */
function isMissingVoucherTable(error) {
  return error?.code === "ER_NO_SUCH_TABLE";
}

export async function lockAndValidateCustomerVoucher(connection, codeInput, customerId, subtotal) {
  const code = String(codeInput || "").trim().toUpperCase();
  if (!code) return null;
  if (!customerId) return null;

  let rows;
  try {
    [rows] = await connection.execute(
      "SELECT * FROM customer_vouchers WHERE code = ? LIMIT 1 FOR UPDATE",
      [code]
    );
  } catch (error) {
    // Before the account-centre migration is applied, there cannot be personal
    // vouchers yet. Preserve the existing public-coupon checkout path.
    if (isMissingVoucherTable(error)) return null;
    throw error;
  }
  const voucher = rows[0];
  if (!voucher) return null;
  if (String(voucher.customer_id) !== String(customerId)) {
    throw new Error("This personal voucher belongs to a different customer account.");
  }
  if (voucher.status !== "available") {
    throw new Error("This personal voucher is no longer available.");
  }

  const now = Date.now();
  const startsAt = voucher.starts_at ? new Date(voucher.starts_at).getTime() : 0;
  const expiresAt = voucher.expires_at ? new Date(voucher.expires_at).getTime() : Number.POSITIVE_INFINITY;
  if (!Number.isFinite(startsAt) || startsAt > now) throw new Error("This personal voucher is not active yet.");
  if (expiresAt !== Number.POSITIVE_INFINITY && (!Number.isFinite(expiresAt) || expiresAt <= now)) {
    throw new Error("This personal voucher has expired.");
  }

  const amount = Number(subtotal);
  const minimum = Number(voucher.min_order || 0);
  if (!Number.isSafeInteger(amount) || amount < minimum) {
    throw new Error(`Minimum order value for this voucher is ₹${minimum.toLocaleString("en-IN")}.`);
  }

  const value = Number(voucher.discount_value);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error("This personal voucher has invalid discount settings.");
  let discountAmount = voucher.discount_type === "percentage"
    ? Math.floor(amount * value / 100)
    : value;
  if (voucher.discount_type !== "percentage" && voucher.discount_type !== "fixed") {
    throw new Error("This personal voucher has invalid discount settings.");
  }
  if (voucher.discount_type === "percentage" && value > 100) {
    throw new Error("This personal voucher has invalid discount settings.");
  }
  if (voucher.max_discount !== null && voucher.max_discount !== undefined) {
    const cap = Number(voucher.max_discount);
    if (!Number.isSafeInteger(cap) || cap < 1) throw new Error("This personal voucher has invalid discount settings.");
    discountAmount = Math.min(discountAmount, cap);
  }
  return { voucher, discountAmount: Math.max(0, Math.min(amount, Math.floor(discountAmount))) };
}

export async function reserveCustomerVoucher(connection, voucher, orderNumber, status = "reserved") {
  if (!voucher) return;
  if (!["reserved", "redeemed"].includes(status)) throw new Error("Invalid personal voucher reservation status.");
  const [result] = await connection.execute(
    "UPDATE customer_vouchers SET status = ?, redeemed_order_number = ?, updated_at = UTC_TIMESTAMP(3) WHERE id = ? AND status = 'available'",
    [status, orderNumber, voucher.id]
  );
  if (Number(result.affectedRows) !== 1) {
    throw new Error("This personal voucher has just been used. Please refresh your bag and try again.");
  }
}

export async function confirmCustomerVoucher(connection, orderNumber) {
  try {
    await connection.execute(
      "UPDATE customer_vouchers SET status = 'redeemed', updated_at = UTC_TIMESTAMP(3) WHERE redeemed_order_number = ? AND status = 'reserved'",
      [orderNumber]
    );
  } catch (error) {
    // Existing orders without personal vouchers must still settle before the
    // optional account-centre migration has been installed.
    if (!isMissingVoucherTable(error)) throw error;
  }
}

export async function releaseCustomerVoucherForCancelledOrder(connection, orderNumber) {
  let rows;
  try {
    [rows] = await connection.execute(
      "SELECT id, status FROM customer_vouchers WHERE redeemed_order_number = ? LIMIT 1 FOR UPDATE",
      [orderNumber]
    );
  } catch (error) {
    if (isMissingVoucherTable(error)) return { released: false, migrationPending: true };
    throw error;
  }
  const voucher = rows[0];
  if (!voucher || !["reserved", "redeemed"].includes(voucher.status)) return { released: false };
  await connection.execute(
    "UPDATE customer_vouchers SET status = 'available', redeemed_order_number = NULL, updated_at = UTC_TIMESTAMP(3) WHERE id = ? AND status IN ('reserved','redeemed')",
    [voucher.id]
  );
  return { released: true };
}
