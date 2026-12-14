import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (config: unknown) => config }));
vi.mock("@/lib/customer-session", () => ({ customerSession: vi.fn(async () => ({ user: { id: "test" }, status: 200 })) }));
import { Route } from "../../routes/api/public/maps/directions";
type Handler = (input: { request: Request }) => Promise<Response>;
const get = (Route as unknown as { server: { handlers: { GET: Handler } } }).server.handlers.GET;
const request = new Request("https://app.test/api/public/maps/directions?from=31.23,30.04&to=31.25,30.06");
const routeBody = { routes: [{ distance: 4200, duration: 600, geometry: { coordinates: [[31.23, 30.04], [31.25, 30.06]] } }] };
const json = () => new Response(JSON.stringify(routeBody), { headers: { "content-type": "application/json" } });
beforeEach(() => { vi.stubEnv("GOOGLE_MAPS_API_KEY", ""); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("Google Routes is used first when its key is set", async () => {
  vi.stubEnv("GOOGLE_MAPS_API_KEY", "g-key");
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ routes: [{ distanceMeters: 4200, duration: "600s", polyline: { encodedPolyline: "_p~iF~ps|U_ulLnnqC" } }] })));
  vi.stubGlobal("fetch", fetch);
  const res = await get({ request });
  expect(fetch.mock.calls[0]?.[0]).toBe("https://routes.googleapis.com/directions/v2:computeRoutes");
  const body = await res.json() as { distanceKm: number; etaMinutes: number; route: { lat: number; lng: number }[] };
  expect(body).toMatchObject({ distanceKm: 4.2, etaMinutes: 10 });
  expect(body.route[0]).toEqual({ lat: 38.5, lng: -120.2 });
});

it("a failed Google call falls back to Mapbox", async () => {
  vi.stubEnv("GOOGLE_MAPS_API_KEY", "g-key");
  vi.stubEnv("MAPBOX_API_KEY", "test-key");
  vi.stubEnv("LOVABLE_API_KEY", "test-gateway");
  const fetch = vi.fn(async (url: string) => url.startsWith("https://routes.googleapis") ? new Response("denied", { status: 403 }) : json());
  vi.stubGlobal("fetch", fetch);
  const res = await get({ request });
  expect(res.status).toBe(200);
  expect(String(fetch.mock.calls[1]?.[0])).toContain("connector-gateway.lovable.dev/mapbox");
});

it("directions go through the connector gateway with the linked Mapbox key", async () => {
  vi.stubEnv("MAPBOX_API_KEY", "test-key");
  vi.stubEnv("LOVABLE_API_KEY", "test-gateway");
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => json());
  vi.stubGlobal("fetch", fetch);
  const res = await get({ request });
  expect(res.status).toBe(200);
  expect(fetch.mock.calls[0]?.[0]).toBe("https://connector-gateway.lovable.dev/mapbox/directions/v5/mapbox/driving/31.23,30.04;31.25,30.06?geometries=geojson&overview=full&language=ar");
  expect(fetch.mock.calls[0]?.[1]?.headers).toEqual({ Authorization: "Bearer test-gateway", "X-Connection-Api-Key": "test-key" });
  const body = await res.json() as { distanceKm: number; etaMinutes: number };
  expect(body.distanceKm).toBe(4.2);
  expect(body.etaMinutes).toBe(10);
});

it("a refused Mapbox call returns 502 and never calls a public OSRM server", async () => {
  vi.stubEnv("MAPBOX_API_KEY", "test-key");
  vi.stubEnv("LOVABLE_API_KEY", "test-gateway");
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response("nope", { status: 403 }));
  vi.stubGlobal("fetch", fetch);
  const res = await get({ request });
  expect(res.status).toBe(502);
  expect(fetch.mock.calls.map((call) => String(call[0]).split("?")[0])).toEqual([
    "https://connector-gateway.lovable.dev/mapbox/directions/v5/mapbox/driving/31.23,30.04;31.25,30.06",
  ]);
});

it("missing Google and Mapbox credentials return 502 without any provider call", async () => {
  vi.stubEnv("MAPBOX_API_KEY", "");
  vi.stubEnv("LOVABLE_API_KEY", "");
  const fetch = vi.fn(async (_url: string, _init?: RequestInit) => json());
  vi.stubGlobal("fetch", fetch);
  const res = await get({ request });
  expect(res.status).toBe(502);
  expect(fetch).not.toHaveBeenCalled();
});
