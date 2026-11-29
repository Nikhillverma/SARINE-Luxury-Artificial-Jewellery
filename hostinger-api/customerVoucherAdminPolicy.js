import { randomUUID } from "node:crypto";

const SOURCES = new Set(["welcome", "loyalty", "referral", "campaign", "admin", "service"]);

export function validatePersonalVoucherInput(input = {}) {
  const customerEmail = String(input.customerEmail || "").trim().toLowerCase();
  const code = String(input.code || "").trim().toUpperCase();
  const sourceType = String(input.sourceType || "admin").trim().toLowerCase();
  const discountType = String(input.discountType || "").trim().toLowerCase();
  const discountValue = Number(input.discountValue);
  const minOrder = Number(input.minOrder ?? 0);
  const maxDiscount = input.maxDiscount === "" || input.maxDiscount === null || input.maxDiscount === undefined ? null : Number(input.maxDiscount);
  const startsAt = input.startsAt ? new Date(input.startsAt) : null;
  const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) || customerEmail.length > 254) throw new Error("Enter a valid customer email address.");
  if (!/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code)) throw new Error("Voucher code must be 3–40 characters using letters, numbers, _ or -.");
  if (!SOURCES.has(sourceType)) throw new Error("Choose a valid voucher source.");
  if (!["percentage", "fixed"].includes(discountType)) throw new Error("Choose a percentage or fixed discount.");
  if (!Number.isSafeInteger(discountValue) || discountValue < 1 || (discountType === "percentage" && discountValue > 100)) throw new Error("Discount must be a whole amount; percentage must be between 1 and 100.");
  if (!Number.isSafeInteger(minOrder) || minOrder < 0 || minOrder > 1000000) throw new Error("Minimum order must be between ₹0 and ₹10,00,000.");
  if (maxDiscount !== null && (!Number.isSafeInteger(maxDiscount) || maxDiscount < 1 || maxDiscount > 1000000)) throw new Error("Maximum discount must be a positive whole amount.");
  if (discountType === "fixed" && maxDiscount !== null) throw new Error("Maximum discount cap is only used for percentage vouchers.");
  if (startsAt && !Number.isFinite(startsAt.getTime())) throw new Error("Enter a valid start date.");
  if (expiresAt && !Number.isFinite(expiresAt.getTime())) throw new Error("Enter a valid expiry date.");
  if (startsAt && expiresAt && startsAt >= expiresAt) throw new Error("Expiry must be later than the start date.");
  return {
    customerEmail, code, sourceType, discountType, discountValue, minOrder, maxDiscount,
    startsAt: startsAt ? startsAt.toISOString().slice(0, 19).replace("T", " ") : null,
    expiresAt: expiresAt ? expiresAt.toISOString().slice(0, 19).replace("T", " ") : null
  };
}

export function personalVoucherInsertValues(customerId, input) {
  return [
    randomUUID(), customerId, input.sourceType, null, input.code, input.discountType,
    input.discountValue, input.minOrder, input.maxDiscount, input.startsAt, input.expiresAt, "available"
  ];
}
