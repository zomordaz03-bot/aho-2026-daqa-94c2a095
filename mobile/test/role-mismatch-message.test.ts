import { describe, expect, it } from "bun:test";
import { api, ApiError, errorReason } from "../src/lib/api";
import { describeError } from "../src/lib/errors";
import { tr } from "../src/lib/translate-core";

const SERVER_COPY = "هذا الحساب مسجل كحساب مندوب أو تاجر ولا يعمل في تطبيق العميل.";

describe("backend role mismatch is shown as the server explains it", () => {
  it("reads the reason out of the response body", () => {
    expect(errorReason({ ok: false, message: "x", reason: "ROLE_MISMATCH" })).toBe("ROLE_MISMATCH");
    expect(errorReason({ ok: false, error: { message: "x", reason: "ROLE_MISMATCH" } })).toBe("ROLE_MISMATCH");
    expect(errorReason({ ok: false, message: "x" })).toBeUndefined();
  });

  it("shows the server's own Arabic message and offers no retry", () => {
    const e = describeError(new ApiError(SERVER_COPY, 403, "ROLE_MISMATCH"));
    expect(e.message).toBe(SERVER_COPY);
    expect(e.title).not.toBe("مش متاح دلوقتي");
    expect(e.retryable).toBe(false);
  });

  it("keeps the plain unavailable copy for other forbidden answers", () => {
    const e = describeError(new ApiError("forbidden", 403));
    expect(e.title).toBe("مش متاح دلوقتي");
    expect(e.retryable).toBe(true);
  });

  it("has English copy for the new strings", () => {
    expect(tr("نوع الحساب مش مناسب", "en")).toBe("This account type doesn't fit");
    expect(tr("الحساب ده مسجل كتاجر أو مندوب، فمش بيشتغل في تطبيق العميل.", "en"))
      .toBe("This account is registered as a store or a rider, so it doesn't work in the customer app.");
  });
});


it("a rejected WhatsApp code is not reported as a successful reset", async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = Object.assign(async () => Response.json({ success: false, error: { code: "OTP_INVALID" } }), original);
    await expect(api("/auth/reset-password", { method: "POST", authenticated: false, retry: false })).rejects.toMatchObject({ reason: "OTP_INVALID" });
  } finally {
    globalThis.fetch = original;
  }
});
