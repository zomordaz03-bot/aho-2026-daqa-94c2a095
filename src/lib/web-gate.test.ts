import { describe, it, expect } from "vitest";
import { gateDecision, renderGatePage } from "./web-gate";
const d = (u: string) => gateDecision(new URL(u));
describe("web gate", () => {
  it("blocks website pages for customers", () => expect(d("https://aho-server.online/home")).toBe("install"));
  it("blocks the home page", () => expect(d("https://aho-2026-daqa.lovable.app/")).toBe("install"));
  it("keeps app APIs open", () => expect(d("https://aho-server.online/api/auth/otp")).toBe("pass"));
  it("sends payment result back to the app", () => expect(d("https://aho-server.online/payment-result?ref=1")).toBe("return-to-app"));
  it("never announces a payment result from the return URL", () => {
    const page = renderGatePage("return-to-app", new URL("https://aho-server.online/payment-result?status=paid"));
    expect(page).not.toContain("تمت عملية الدفع");
    expect(page).toContain("راجع حالة الدفع");
  });
  it("keeps the editor preview open", () => expect(d("https://id-preview--abc.lovable.app/login")).toBe("pass"));
});
