import test from "node:test";
import assert from "node:assert/strict";
import {
  validatePersonalVoucherInput,
  personalVoucherInsertValues
} from "./customerVoucherAdminPolicy.js";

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
  assert.equal(result.startsAt, "2026-11-29 00:00:00");
  assert.equal(result.expiresAt, "2026-12-31 23:59:59");
});

test("accepts a fixed voucher without a percentage cap or a minimum order", () => {
  const result = validatePersonalVoucherInput({
    ...valid,
    discountType: "fixed",
    discountValue: 500,
    minOrder: 0,
    maxDiscount: null,
    startsAt: "",
    expiresAt: ""
  });
  assert.equal(result.discountType, "fixed");
  assert.equal(result.discountValue, 500);
  assert.equal(result.minOrder, 0);
  assert.equal(result.maxDiscount, null);
  assert.equal(result.startsAt, null);
  assert.equal(result.expiresAt, null);
});

test("rejects invalid customer email, malformed codes and unsupported sources", () => {
  assert.throws(() => validatePersonalVoucherInput({ ...valid, customerEmail: "not-an-email" }), /email/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, code: "x" }), /Voucher code/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, code: "SARINE VIP" }), /Voucher code/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, code: "A".repeat(41) }), /Voucher code/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, sourceType: "unknown" }), /source/);
});

test("rejects invalid discount types, percentage values and fixed voucher caps", () => {
  assert.throws(() => validatePersonalVoucherInput({ ...valid, discountType: "cashback" }), /percentage or fixed/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, discountValue: 0 }), /Discount must/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, discountValue: 101 }), /between 1 and 100/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, discountValue: 1.5 }), /Discount must/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, discountType: "fixed", maxDiscount: 50 }), /only used for percentage/);
});

test("rejects invalid minimum-order and maximum-discount values", () => {
  for (const minOrder of [-1, 1.5, 1000001]) {
    assert.throws(() => validatePersonalVoucherInput({ ...valid, minOrder }), /Minimum order/);
  }
  for (const maxDiscount of [0, -1, 1.5, 1000001]) {
    assert.throws(() => validatePersonalVoucherInput({ ...valid, maxDiscount }), /Maximum discount/);
  }
});

test("rejects invalid dates and reversed or empty validity windows", () => {
  assert.throws(() => validatePersonalVoucherInput({ ...valid, startsAt: "bad-date" }), /valid start/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, expiresAt: "bad-date" }), /valid expiry/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, startsAt: "2027-01-01", expiresAt: "2026-12-31" }), /later than/);
  assert.throws(() => validatePersonalVoucherInput({ ...valid, startsAt: "2026-12-31", expiresAt: "2026-12-31" }), /later than/);
});

test("maps validated voucher terms to the database insert in the expected order", () => {
  const input = validatePersonalVoucherInput(valid);
  const values = personalVoucherInsertValues("customer-123", input);
  assert.equal(values.length, 12);
  assert.match(values[0], /^[0-9a-f-]{36}$/i);
  assert.equal(values[1], "customer-123");
  assert.equal(values[2], "admin");
  assert.equal(values[4], "SARINE-VIP-20");
  assert.equal(values[5], "percentage");
  assert.equal(values[6], 20);
  assert.equal(values[7], 1000);
  assert.equal(values[8], 300);
  assert.equal(values[11], "available");
});
