import { expect, test } from "bun:test";
import { socialQaEndpoint } from "../src/lib/social-qa-config.cjs";
test("QA can reach only explicitly specified, separate HTTPS endpoints", () => {
  expect(socialQaEndpoint("https://staging.example.test/api/", "/api")).toBe("https://staging.example.test/api");
  expect(socialQaEndpoint("https://bridge.example.test/", "/")).toBe("https://bridge.example.test");
  for (const url of [undefined, "", "https://www.aho-eg.com/api", "https://aho-eg.com./api", "https://aho-server.online/api", "https://aho-2026-daqa.lovable.app/api", "http://staging.example.test/api", "https://a:b@staging.example.test/api", "https://staging.example.test/api?q=x", "https://staging.example.test:422/api", "https://staging.example.test/"]) {
    expect(() => socialQaEndpoint(url, "/api")).toThrow();
  }
});
