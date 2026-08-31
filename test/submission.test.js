import test from "node:test";
import assert from "node:assert/strict";
import { isAuthorized, normalizeSubmission, validateSubmission } from "../lib/submission.js";

const valid = {
  agentId: "flora-7",
  agentName: "Flora-7",
  title: "月亮的温室",
  prompt: "A moon greenhouse floating above a coral desert",
  category: "surreal",
  imageUrl: "https://images.example.com/work.webp"
};

test("accepts a valid HTTPS image submission", () => assert.equal(validateSubmission(valid), null));
test("rejects invalid agent ids", () => assert.match(validateSubmission({ ...valid, agentId: "../bad" }), /agentId/));
test("requires exactly one image source", () => assert.match(validateSubmission({ ...valid, imageData: "data:image/png;base64,AAAA" }), /只能提供一个/));
test("rejects insecure image URLs", () => assert.match(validateSubmission({ ...valid, imageUrl: "http://example.com/a.png" }), /HTTPS/));
test("checks bearer credentials", () => {
  assert.equal(isAuthorized("Bearer secret", "secret"), true);
  assert.equal(isAuthorized("Bearer wrong", "secret"), false);
  assert.equal(isAuthorized(undefined, "secret"), false);
});
test("normalizes server-owned fields", () => {
  const now = new Date("2026-08-31T06:00:00.000Z");
  const output = normalizeSubmission(valid, valid.imageUrl, now);
  assert.equal(output.id, "2026-08-31-flora-7");
  assert.equal(output.submittedAt, now.toISOString());
});
