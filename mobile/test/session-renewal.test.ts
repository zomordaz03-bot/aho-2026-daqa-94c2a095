import { mockFetch as createFetch } from "./mock-fetch";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { auth, renewSavedSession, onSessionExpired } from "../src/lib/api";

const originalFetch = globalThis.fetch;
beforeEach(() => auth.set({ accessToken: "saved-access", refreshToken: "saved-refresh" }));
afterEach(() => { globalThis.fetch = originalFetch; auth.clear(); });
const response = (status: number, data: unknown = {}) => new Response(JSON.stringify(data), { status });
function mockFetch(fn: () => Promise<Response>) {
  globalThis.fetch = createFetch(fn);
}

test("refresh rotates tokens and preserves saved login", async () => {
  mockFetch(async () => response(200, { data: { accessToken: "renewed-access", refreshToken: "renewed-refresh" } }));
  expect(await renewSavedSession()).toBe("ok");
  expect(auth.get()).toEqual({ accessToken: "renewed-access", refreshToken: "renewed-refresh" });
});

for (const status of [429, 500, 503]) {
  test(`temporary server failure ${status} never signs the customer out`, async () => {
    mockFetch(async () => response(status));
    expect(await renewSavedSession()).toBe("offline");
    expect(auth.get()?.refreshToken).toBe("saved-refresh");
  });
}

test("loss of internet never clears saved login", async () => {
  mockFetch(async () => { throw new Error("offline"); });
  expect(await renewSavedSession()).toBe("offline");
  expect(auth.isAuthenticated).toBe(true);
});

test("definitive revocation clears the login and emits expiry", async () => {
  let expired = 0;
  const stop = onSessionExpired(() => expired++);
  mockFetch(async () => response(401));
  try {
    expect(await renewSavedSession()).toBe("rejected");
    expect(auth.get()).toBeNull();
    expect(expired).toBe(1);
  } finally { stop(); }
});

test("failed verification after refresh rejection keeps the login", async () => {
  let calls = 0;
  mockFetch(async () => response(++calls === 1 ? 401 : 503));
  expect(await renewSavedSession()).toBe("rejected");
  expect(auth.isAuthenticated).toBe(true);
});

test("late refresh cannot undo explicit logout", async () => {
  mockFetch(async () => {
    auth.clear();
    return response(200, { data: { accessToken: "late-access", refreshToken: "late-refresh" } });
  });
  await renewSavedSession();
  expect(auth.get()).toBeNull();
});

test("late refresh cannot overwrite a different login", async () => {
  mockFetch(async () => {
    auth.set({ accessToken: "other-access", refreshToken: "other-refresh" });
    return response(200, { data: { accessToken: "late-access", refreshToken: "late-refresh" } });
  });
  await renewSavedSession();
  expect(auth.get()?.accessToken).toBe("other-access");
});

test("concurrent renewal uses one server refresh", async () => {
  let calls = 0;
  mockFetch(async () => {
    calls++;
    await Promise.resolve();
    return response(200, { data: { accessToken: "renewed-access" } });
  });
  await Promise.all([renewSavedSession(), renewSavedSession()]);
  expect(calls).toBe(1);
});

test("late refresh cannot overwrite renewed access when backend reuses refresh tokens", async () => {
  mockFetch(async () => {
    auth.set({ accessToken: "newer-access", refreshToken: "saved-refresh" });
    return response(200, { data: { accessToken: "late-access" } });
  });
  expect(await renewSavedSession()).toBe("offline");
  expect(auth.get()?.accessToken).toBe("newer-access");
});

test("late refresh rejection never revokes a newly signed-in session", async () => {
  let expired = 0;
  let calls = 0;
  const stop = onSessionExpired(() => expired++);
  mockFetch(async () => {
    calls++;
    auth.set({ accessToken: "newer-access", refreshToken: "saved-refresh" });
    return response(401);
  });
  try {
    expect(await renewSavedSession()).toBe("offline");
    expect(auth.get()?.accessToken).toBe("newer-access");
    expect(calls).toBe(1);
    expect(expired).toBe(0);
  } finally { stop(); }
});