import test from "node:test";
import assert from "node:assert/strict";
import { validatePersonalVoucherInput } from "./customerVoucherAdminPolicy.js";

const valid = {
  customerEmail: " Customer@Example.com ",
  code: " SARINE-VIP-20 ",
  sourceType: "admin",
  discountType: "percentage",
  discountValue: 20,
  minOrder: 1000,
  maxDiscount: 300,
  startsAt: "2026-11-29T00:00:00.000Z",
  expiresAt: "2026-12-31T23:59:59.000Z"
};

test("normalizes customer email and voucher code and validates terms", () => {
  const result = validatePersonalVoucherInput(valid);
  assert.equal(result.customerEmail, "customer@example.com");
  assert.equal(result.code, "SARINE-VIP-20");
  assert.equal(result.discountValue, 20);
  assert.equal(result.maxDiscount, 300);
});

test("rejects invalid customer email, duplicate-risk malformed code and invalid discounts", () => {
  assert.throws(() => validatePersonalVoucherInput({ ...valid, customerEmail: "not-an-email" }), /email/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, code: "x" }), /Voucher code/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, discountValue: 101 }), /between 1 and 100/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, discountType: "fixed", maxDiscount: 50 }), /only used for percentage/);
});

test("rejects invalid dates and reversed validity windows", () => {
  assert.throws(() => validatePersonalVoucherInput({ ...valid, expiresAt: "bad-date" }), /valid expiry/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, startsAt: "2027-01-01", expiresAt: "2026-12-31" }), /later than/);
});
