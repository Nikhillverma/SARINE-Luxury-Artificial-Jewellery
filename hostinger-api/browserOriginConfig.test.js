import test from "node:test";
import assert from "node:assert/strict";
import { buildAllowedOrigins, normalizeBrowserOrigin } from "./browserOriginConfig.js";

test("normalizes configured origins and strips trailing slashes", () => {
  assert.equal(normalizeBrowserOrigin(" https://shop.example.com/// "), "https://shop.example.com");
});

test("keeps local Vite development origins available", () => {
  const allowed = buildAllowedOrigins("");
  assert.equal(allowed.has("http://localhost:3000"), true);
  assert.equal(allowed.has("http://127.0.0.1:5173"), true);
});

test("loads one or multiple production storefront origins from configuration", () => {
  const allowed = buildAllowedOrigins("https://shop.example.com/, https://www.shop.example.com");
  assert.equal(allowed.has("https://shop.example.com"), true);
  assert.equal(allowed.has("https://www.shop.example.com"), true);
});

test("does not silently trust a temporary or production domain when configuration is empty", () => {
  const allowed = buildAllowedOrigins("");
  assert.equal(allowed.has("https://lavender-emu-732118.hostingersite.com"), false);
  assert.equal(allowed.has("https://shop.example.com"), false);
});
