import { PRODUCTION_API_URL } from "./backend-config";

export type Customer = { id: string; name?: string | null; email?: string | null; phone?: string | null };
export async function customerSession(request: Request, apiUrl = PRODUCTION_API_URL): Promise<{ user: Customer | null; status: number }> {
  const authorization = request.headers.get("authorization");
  if (!authorization || !/^Bearer [^\s]{1,8192}$/.test(authorization)) return { user: null, status: 401 };
  try {
    const res = await fetch(`${apiUrl}/auth/me`, {
      headers: new Headers({ authorization, accept: "application/json" }), redirect: "manual", signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return { user: null, status: res.status === 401 || res.status === 403 ? res.status : 503 };
    const box = await res.json() as Record<string, unknown>;
    const u = (box["data"] ?? box) as Record<string, unknown>;
    const id = u["_id"] ?? u["id"];
    if (typeof id !== "string" || !id) return { user: null, status: 503 };
    return { status: 200, user: { id, name: typeof u["name"] === "string" ? u["name"] : null,
      email: typeof u["email"] === "string" ? u["email"] : null, phone: typeof u["phone"] === "string" ? u["phone"] : null } };
  } catch { return { user: null, status: 503 }; }
}

function entityId(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return null;
  const x = value as Record<string, unknown>;
  return entityId(x["_id"] ?? x["id"]);
}

export async function ownedOrder(request: Request, userId: string, id: string, apiUrl = PRODUCTION_API_URL): Promise<Record<string, unknown> | null> {
  const authorization = request.headers.get("authorization");
  if (!authorization || !/^[A-Za-z0-9_-]{6,64}$/.test(id)) return null;
  const headers = { authorization, accept: "application/json" };
  const init = { headers, redirect: "manual" as const, signal: AbortSignal.timeout(15000) };
  const res = await fetch(`${apiUrl}/customer/orders/${id}`, init);
  if (!res.ok) return null;
  const body = await res.json() as Record<string, unknown>;
  const order = (body["data"] ?? body) as Record<string, unknown>;
  if (entityId(order) !== id) return null;
  const owner = entityId(order["customerId"] ?? order["userId"] ?? order["customer"] ?? order["user"]);
  if (owner) return owner === userId ? order : null;
  // Older backend omits owner fields: require membership in this session's own list.
  const listRes = await fetch(`${apiUrl}/customer/orders?limit=100`, init);
  if (!listRes.ok) return null;
  const listBody = await listRes.json() as Record<string, unknown>;
  const data = listBody["data"] ?? listBody;
  const bag = data as Record<string, unknown>;
  const rows = Array.isArray(data) ? data : bag["items"] ?? bag["orders"];
  return Array.isArray(rows) && rows.some(row => entityId(row) === id) ? order : null;
}