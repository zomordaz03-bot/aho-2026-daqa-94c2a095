import { afterEach, beforeEach, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (config: unknown) => config }));
vi.mock("@/lib/customer-session", () => ({
  customerSession: async () => ({ user: { id: "customer" } }),
}));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: db }));
import { Route } from "../../routes/api/payments/easykash";

type Handler = (input: { request: Request }) => Promise<Response>;
const put = (Route as unknown as { server: { handlers: { PUT: Handler } } }).server.handlers.PUT;
const reference = "aho-test-123456";
const submit = () => put({ request: new Request("https://local.test/api/payments/easykash", {
  method: "PUT", headers: { authorization: "Bearer test" }, body: JSON.stringify({ reference }),
}) });
const upstream = vi.fn();
let row: Record<string, unknown>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", upstream.mockReset());
  row = {
    reference, purpose: "wallet_topup", status: "paid", amount_piasters: 1500,
    external_user_id: "customer", metadata: {}, updated_at: new Date().toISOString(),
  };
  db.from.mockImplementation(() => {
    const filters = new Map<string, unknown>();
    let change = {};
    return {
      select() { return this; },
      update(values: object) { change = values; return this; },
      eq(field: string, value: unknown) { filters.set(field, value); return this; },
      async maybeSingle() {
        for (const [field, value] of filters) if (row[field] !== value) return { data: null };
        row = { ...row, ...change };
        return { data: row };
      },
    };
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("keeps an interrupted credit retryable and uses the original key", async () => {
  upstream.mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce(Response.json({ data: { balance: 1500 } }));
  expect((await submit()).status).toBe(409);
  expect(row.status).toBe("paid");
  vi.advanceTimersByTime(31000);
  expect((await submit()).status).toBe(200);
  expect(row.status).toBe("claimed");
  expect(upstream).toHaveBeenCalledTimes(2);
  for (const [, init] of upstream.mock.calls) {
    expect(init.headers.get("Idempotency-Key")).toBe("topup-" + reference);
    expect(JSON.parse(init.body)).toEqual({ amount: 1500, method: "easykash", paymentRef: reference });
  }
});

it("only one concurrent request can apply the wallet credit", async () => {
  let release!: (response: Response) => void;
  const blocked = new Promise<Response>(resolve => { release = resolve; });
  upstream.mockReturnValueOnce(blocked);
  const first = submit();
  await vi.waitFor(() => expect(upstream).toHaveBeenCalledTimes(1));
  expect((await submit()).status).toBe(409);
  release(Response.json({ data: { balance: 1500 } }));
  expect((await first).status).toBe(200);
  expect(upstream).toHaveBeenCalledTimes(1);
});

it("requires the correct paid order before claiming", async () => {
  row.purpose = "order";
  row.metadata = { orderId: "order123" };
  upstream.mockResolvedValueOnce(Response.json({ data: { _id: "other", paymentStatus: "paid" } }))
    .mockResolvedValueOnce(Response.json({ data: { _id: "order123", paymentStatus: "paid", paymentRef: reference } }));
  expect((await submit()).status).toBe(409);
  expect(row.status).toBe("paid");
  vi.advanceTimersByTime(31000);
  expect((await submit()).status).toBe(200);
  expect(row.status).toBe("claimed");
});
