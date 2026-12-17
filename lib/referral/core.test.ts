// Run: npm run test:unit   (Node's built-in runner, no extra dependencies)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeCode, generateCode, canonicalEmail, canonicalPhone, isSelfReferral,
  applyDiscount, commissionFor, safeInternalPath, maskEmail,
} from "./core.ts";
import { REFERRAL } from "../../constants/referral.ts";

test("normalizeCode accepts valid codes in any case / with spaces or dashes", () => {
  assert.equal(normalizeCode("abcd2345"), "ABCD2345");
  assert.equal(normalizeCode(" ABCD-2345 "), "ABCD2345");
  assert.equal(normalizeCode("abcd 2345"), "ABCD2345");
});

test("normalizeCode rejects junk, wrong length and ambiguous characters", () => {
  for (const bad of ["", "SHORT", "TOOLONGCODE123", "ABCD234O", "ABCD2341", "ABCD234I", "AB'; DROP--", null, undefined, 12345678, {}, ["ABCD2345"]]) {
    assert.equal(normalizeCode(bad as unknown), null, `should reject ${String(bad)}`);
  }
});

test("generateCode always produces a code normalizeCode accepts", () => {
  for (let i = 0; i < 500; i++) {
    const code = generateCode((n) => Math.floor(Math.random() * n));
    assert.equal(normalizeCode(code), code);
  }
});

test("canonicalEmail collapses gmail dots, plus-tags and googlemail", () => {
  assert.equal(canonicalEmail("Jane.Doe+promo@Gmail.com"), "janedoe@gmail.com");
  assert.equal(canonicalEmail("janedoe@googlemail.com"), "janedoe@gmail.com");
  assert.equal(canonicalEmail("a.b+x@university.edu"), "a.b@university.edu"); // dots kept on non-gmail
  assert.equal(canonicalEmail(null), "");
});

test("canonicalPhone treats 0803… and +234803… as the same number", () => {
  assert.equal(canonicalPhone("08031234567"), canonicalPhone("+234 803 123 4567"));
  assert.equal(canonicalPhone("00234 803 123 4567"), "2348031234567");
  assert.equal(canonicalPhone(""), "");
});

test("isSelfReferral: same user, same mailbox variants, same phone", () => {
  const a = { userId: "u1", email: "jane.doe@gmail.com", phone: "08031234567" };
  assert.equal(isSelfReferral(a, { ...a }), true);
  assert.equal(isSelfReferral(a, { userId: "u2", email: "janedoe+2@gmail.com" }), true);
  assert.equal(isSelfReferral(a, { userId: "u2", email: "other@x.com", phone: "+2348031234567" }), true);
  assert.equal(isSelfReferral(a, { userId: "u2", email: "other@x.com", phone: "08099999999" }), false);
});

test("isSelfReferral: missing phones never match each other", () => {
  assert.equal(isSelfReferral({ userId: "u1", email: "a@x.com" }, { userId: "u2", email: "b@x.com" }), false);
  assert.equal(isSelfReferral({ userId: "u1", email: "a@x.com", phone: "123" }, { userId: "u2", email: "b@x.com", phone: "123" }), false);
});

test("applyDiscount floors, never over-discounts, never reaches zero", () => {
  assert.deepEqual(applyDiscount(149, 10), { discount: 14, amount: 135 });
  assert.deepEqual(applyDiscount(85000, 10), { discount: 8500, amount: 76500 });
  assert.deepEqual(applyDiscount(1, 10), { discount: 0, amount: 1 });
  assert.deepEqual(applyDiscount(5, 100), { discount: 4, amount: 1 });
  assert.deepEqual(applyDiscount(0), { discount: 0, amount: 0 });
  assert.deepEqual(applyDiscount(-50), { discount: 0, amount: 0 });
  assert.deepEqual(applyDiscount(NaN), { discount: 0, amount: 0 });
});

test("applyDiscount uses the configured percentage by default", () => {
  assert.equal(applyDiscount(1000).discount, Math.floor((1000 * REFERRAL.refereeDiscountPct) / 100));
});

test("commissionFor is a floored percentage of what was paid", () => {
  assert.equal(commissionFor(76500, 5), 3825);
  assert.equal(commissionFor(135, 5), 6);
  assert.equal(commissionFor(0), 0);
  assert.equal(commissionFor(-10), 0);
});

test("a 0% commission pays nothing at any price (give-only programme)", () => {
  for (const paid of [1, 79, 135, 239, 85000]) assert.equal(commissionFor(paid, 0), 0);
});

test("configured commission is a sane percentage", () => {
  assert.ok(REFERRAL.referrerCommissionPct >= 0 && REFERRAL.referrerCommissionPct <= 100);
});

test("referrer never earns more than the referee paid, at any price", () => {
  for (const paid of [1, 7, 79, 135, 239, 85000, 130000]) {
    assert.ok(commissionFor(paid) < paid);
  }
});

test("safeInternalPath blocks open redirects", () => {
  assert.equal(safeInternalPath("/resources/visibility-scorecard"), "/resources/visibility-scorecard");
  for (const evil of ["https://evil.com", "//evil.com", "/\\evil.com", "javascript:alert(1)", "evil.com", "/ok\nSet-Cookie:x=1", "", null, undefined, 5]) {
    assert.equal(safeInternalPath(evil as unknown, "/"), "/", `should block ${String(evil)}`);
  }
  assert.equal(safeInternalPath("/" + "a".repeat(300)), "/");
});

test("maskEmail hides the mailbox", () => {
  assert.equal(maskEmail("jane.doe@example.com"), "j***@example.com");
  assert.equal(maskEmail("nonsense"), "***");
});
