import test from "node:test";
import assert from "node:assert/strict";
import {
  lockAndValidateCustomerVoucher,
  reserveCustomerVoucher,
  confirmCustomerVoucher,
  releaseCustomerVoucherForCancelledOrder
} from "./customerVoucherPolicy.js";

function fakeConnection({ rows = [], affectedRows = 1, missingTable = false } = {}) {
  const calls = [];
  return {
    calls,
    async execute(sql, values = []) {
      calls.push({ sql, values });
      if (missingTable && sql.includes("customer_vouchers")) {
        const error = new Error("Table 'sarine_test.customer_vouchers' doesn't exist");
        error.code = "ER_NO_SUCH_TABLE";
        throw error;
      }
      if (sql.startsWith("SELECT * FROM customer_vouchers")) return [rows];
      if (sql.startsWith("SELECT id, status FROM customer_vouchers")) return [rows];
      return [{ affectedRows }];
    }
  };
}

const baseVoucher = {
  id: "voucher-1",
  customer_id: "customer-1",
  code: "SARINE-TEST-20",
  source_type: "admin",
  discount_type: "percentage",
  discount_value: 20,
  min_order: 1000,
  max_discount: 250,
  starts_at: null,
  expires_at: null,
  status: "available"
};

test("validates an owned percentage voucher and applies its maximum discount cap", async () => {
  const connection = fakeConnection({ rows: [baseVoucher] });
  const result = await lockAndValidateCustomerVoucher(connection, " sarine-test-20 ", "customer-1", 2000);
  assert.equal(result.voucher.id, "voucher-1");
  assert.equal(result.discountAmount, 250);
});

test("rejects a personal voucher owned by another customer", async () => {
  const connection = fakeConnection({ rows: [baseVoucher] });
  await assert.rejects(
    lockAndValidateCustomerVoucher(connection, "SARINE-TEST-20", "customer-2", 2000),
    /different customer account/
  );
});

test("rejects reserved vouchers and enforces minimum order value", async () => {
  const reserved = fakeConnection({ rows: [{ ...baseVoucher, status: "reserved" }] });
  await assert.rejects(
    lockAndValidateCustomerVoucher(reserved, "SARINE-TEST-20", "customer-1", 2000),
    /no longer available/
  );

  const available = fakeConnection({ rows: [baseVoucher] });
  await assert.rejects(
    lockAndValidateCustomerVoucher(available, "SARINE-TEST-20", "customer-1", 999),
    /Minimum order value/
  );
});

test("reserves, confirms and releases a voucher through order lifecycle states", async () => {
  const connection = fakeConnection({ rows: [{ id: "voucher-1", status: "reserved" }] });
  await reserveCustomerVoucher(connection, baseVoucher, "SAR-000125", "reserved");
  await confirmCustomerVoucher(connection, "SAR-000125");
  const result = await releaseCustomerVoucherForCancelledOrder(connection, "SAR-000125");

  assert.equal(result.released, true);
  assert.match(connection.calls[0].sql, /status = \?, redeemed_order_number = \?/);
  assert.match(connection.calls[1].sql, /status = 'redeemed'/);
  assert.match(connection.calls[2].sql, /FOR UPDATE/);
  assert.match(connection.calls[3].sql, /status = 'available'/);
});

test("does not reserve a voucher when a concurrent checkout already consumed it", async () => {
  const connection = fakeConnection({ affectedRows: 0 });
  await assert.rejects(
    reserveCustomerVoucher(connection, baseVoucher, "SAR-000126", "reserved"),
    /just been used/
  );
});

test("keeps existing coupon checkout and payment settlement compatible before voucher migration", async () => {
  const connection = fakeConnection({ missingTable: true });
  assert.equal(await lockAndValidateCustomerVoucher(connection, "PUBLIC-CODE", "customer-1", 1500), null);
  await confirmCustomerVoucher(connection, "SAR-000127");
  const release = await releaseCustomerVoucherForCancelledOrder(connection, "SAR-000127");
  assert.equal(release.released, false);
  assert.equal(release.migrationPending, true);
});
