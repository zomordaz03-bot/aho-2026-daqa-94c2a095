import { createFileRoute } from "@tanstack/react-router";
import { logMapFailure } from "@/lib/map-tiles";
import { customerSession } from "@/lib/customer-session";
import { z } from "zod";

const Coord = z
  .string()
  .regex(/^-?\d{1,3}(\.\d{1,7})?,-?\d{1,3}(\.\d{1,7})?$/)
  .transform((s) => s.split(",").map(Number) as [number, number])
  .refine(([lng, lat]) => Math.abs(lng) <= 180 && Math.abs(lat) <= 90, "خارج النطاق");

/** Decodes a Google encoded polyline into [lng, lat] pairs. */
function decodePolyline(encoded: string): [number, number][] {
  const out: [number, number][] = [];
  let i = 0, lat = 0, lng = 0;
  while (i < encoded.length) {
    for (const axis of [0, 1]) {
      let shift = 0, result = 0, b: number;
      do { b = encoded.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20 && i < encoded.length);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += delta; else lng += delta;
    }
    out.push([lng / 1e5, lat / 1e5]);
  }
  return out;
}

/** Google Routes API (primary). Returns null on any failure so fallbacks run. */
async function googleRoute(from: [number, number], to: [number, number], profile: string) {
  const key = process.env["GOOGLE_MAPS_API_KEY"];
  if (!key) return null;
  try {
    const res = await fetch("https://routes.googleapis.com/directions/v2:computeRoutes", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline" },
      body: JSON.stringify({
        origin: { location: { latLng: { latitude: from[1], longitude: from[0] } } },
        destination: { location: { latLng: { latitude: to[1], longitude: to[0] } } },
        travelMode: profile === "cycling" ? "TWO_WHEELER" : "DRIVE",
        ...(profile === "cycling" ? {} : { routingPreference: "TRAFFIC_AWARE" }),
        languageCode: "ar", regionCode: "EG",
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) { logMapFailure("google routes", res.status, await res.text(), [key]); return null; }
    const body = (await res.json()) as { routes?: Array<{ distanceMeters?: number; duration?: string; polyline?: { encodedPolyline?: string } }> };
    const r = body.routes?.[0], seconds = Number.parseFloat(r?.duration ?? "");
    const coords = r?.polyline?.encodedPolyline ? decodePolyline(r.polyline.encodedPolyline) : [];
    if (!r || !Number.isFinite(seconds) || coords.length < 2) return null;
    return { distance: r.distanceMeters ?? 0, duration: seconds, coordinates: coords };
  } catch { return null; }
}

const Query = z.object({ from: Coord, to: Coord, profile: z.enum(["driving", "cycling"]).optional() });

/**
 * Rider -> customer route (polyline + live ETA): Google Routes first, then Mapbox.
 * Public because both the web PWA and the native apps call it, but it only
 * ever returns geometry for two coordinates the caller already has.
 */
export const Route = createFileRoute("/api/public/maps/directions")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const session = await customerSession(request);
        if (!session.user) return Response.json({ error: "غير مصرح" }, { status: session.status, headers: { "cache-control": "no-store" } });
        const url = new URL(request.url);
        const parsed = Query.safeParse({
          from: url.searchParams.get("from") ?? "",
          to: url.searchParams.get("to") ?? "",
          profile: url.searchParams.get("profile") ?? undefined,
        });
        if (!parsed.success) {
          return Response.json({ error: "إحداثيات غير صالحة" }, { status: 400 });
        }

        const key = process.env["MAPBOX_API_KEY"], gateway = process.env["LOVABLE_API_KEY"];
        const { from, to, profile = "driving" } = parsed.data;
        const path = `${from[0]},${from[1]};${to[0]},${to[1]}`;
        const upstream =
          `https://connector-gateway.lovable.dev/mapbox/directions/v5/mapbox/${profile}/${path}` +
          `?geometries=geojson&overview=full&language=ar`;

        const google = await googleRoute(from, to, profile);
        if (google) {
          return Response.json({
            distanceKm: Math.round((google.distance / 1000) * 10) / 10,
            etaMinutes: Math.max(1, Math.round(google.duration / 60)),
            route: google.coordinates.map(([lng, lat]) => ({ lat, lng })),
          }, { headers: { "cache-control": "no-store" } });
        }

        try {
          let res = key && gateway
            ? await fetch(upstream, {
                headers: { Authorization: `Bearer ${gateway}`, "X-Connection-Api-Key": key },
                signal: AbortSignal.timeout(15000),
                redirect: "manual",
              })
            : null;
          if (!res || !res.ok) {
            if (res) logMapFailure("directions", res.status, await res.text(), [key ?? "", gateway ?? ""]);
            // No public OSRM fallback: the public OSRM server is a demo that must
            // not carry production traffic. Google, then Mapbox only.
            return Response.json({ error: "تعذر حساب المسار" }, { status: 502, headers: { "cache-control": "no-store" } });
          }
          const body = (await res.json()) as {
            routes?: Array<{
              distance?: number;
              duration?: number;
              geometry?: { coordinates?: [number, number][] };
            }>;
          };
          const r = body.routes?.[0];
          if (!r?.geometry?.coordinates?.length) {
            return Response.json({ error: "لا يوجد مسار متاح" }, { status: 404 });
          }
          return Response.json(
            {
              distanceKm: Math.round(((r.distance ?? 0) / 1000) * 10) / 10,
              etaMinutes: Math.max(1, Math.round((r.duration ?? 0) / 60)),
              route: r.geometry.coordinates.map(([lng, lat]) => ({ lat, lng })),
            },
            { headers: { "cache-control": "no-store" } },
          );
        } catch {
          return Response.json({ error: "تعذر الاتصال بخدمة الخرائط" }, { status: 502 });
        }
      },
    },
  },
});
