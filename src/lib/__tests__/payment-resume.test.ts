import { expect, it } from "vitest";
import { matchingResumeUrl } from "../../../shared/hosted-payment";
import { resumableHostedUrl } from "../payment-resume.server";

const now = Date.parse("2026-12-14T00:00:00Z");
const link = "https://www.easykash.net/DirectPayV1/same-session";
const row = { status: "pending", created_at: new Date(now - 1000).toISOString(), provider_reference: "same-session", metadata: { checkoutUrl: link } };
const scope = { reference: "aho-existing-reference", purpose: "order", orderId: "order-123" };
const receipt = { ...scope, status: "pending", resumeUrl: link, metadata: { orderId: scope.orderId } };

it("reopens only the pre-existing valid provider link within the configured session window", () => {
  expect(resumableHostedUrl(row, true, now)).toBe(link);
  expect(resumableHostedUrl(row, false, now)).toBeNull();
  expect(resumableHostedUrl(row, true, now + 24 * 60 * 60 * 1000)).toBeNull();
  expect(resumableHostedUrl({ ...row, provider_reference: null }, true, now)).toBeNull();
});
it("does not allow reopening paid, failed, settled or ambiguous states", () => {
  for (const status of ["paid", "failed", "claimed", "unknown"]) {
    expect(resumableHostedUrl({ ...row, status }, true, now)).toBeNull();
    expect(matchingResumeUrl({ ...receipt, status }, scope)).toBeNull();
  }
});
it("does not open links for the wrong reference, order, purpose or hosted origin", () => {
  expect(matchingResumeUrl(receipt, scope)).toBe(link);
  expect(matchingResumeUrl({ ...receipt, reference: "aho-other" }, scope)).toBeNull();
  expect(matchingResumeUrl({ ...receipt, purpose: "wallet_topup" }, scope)).toBeNull();
  expect(matchingResumeUrl({ ...receipt, metadata: { orderId: "other-order" } }, scope)).toBeNull();
  expect(matchingResumeUrl({ ...receipt, resumeUrl: "https://easykash.net.example.invalid/DirectPayV1/123" }, scope)).toBeNull();
});
