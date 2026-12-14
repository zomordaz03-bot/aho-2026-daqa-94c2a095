import { mockFetch } from "./mock-fetch";
import { afterEach, expect, test } from "bun:test";
import { api, auth } from "../src/lib/api";
const originalFetch = globalThis.fetch;
const jwt = (exp: number) => `h.${btoa(JSON.stringify({exp}))}.s`;
afterEach(() => { globalThis.fetch = originalFetch; auth.clear(); });
test("after seven days closed saved login renews before protected data is requested", async () => {
  auth.set({accessToken:jwt(Math.floor(Date.now()/1000)-7*86400),refreshToken:"saved-long-lived"});
  const paths: string[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const path = String(input); paths.push(path);
    if (path.endsWith("/auth/refresh")) return new Response(JSON.stringify({data:{accessToken:jwt(Math.floor(Date.now()/1000)+3600),refreshToken:"renewed"}}));
    expect(new Headers(init?.headers).get("Authorization")).toBe(`Bearer ${auth.get()?.accessToken}`);
    return new Response(JSON.stringify({data:{items:[]}}));
  }) as typeof fetch;
  await api("/customer/notifications");
  expect(paths.map(p => p.split("/api")[1])).toEqual(["/auth/refresh","/customer/notifications"]);
  expect(auth.isAuthenticated).toBe(true);
});
test("offline reopening after days keeps credentials without sending protected writes", async () => {
  auth.set({accessToken:jwt(1),refreshToken:"saved"});
  let calls = 0;
  globalThis.fetch = mockFetch(async () => {calls++; throw new Error("offline");});
  await expect(api("/customer/addresses", {method:"POST"})).rejects.toThrow();
  expect(auth.get()?.refreshToken).toBe("saved");
  expect(calls).toBe(1);
});