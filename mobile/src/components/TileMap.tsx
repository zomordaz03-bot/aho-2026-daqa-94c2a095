import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AppState, I18nManager, Text, PanResponder, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Image } from "expo-image";
import { MaterialCommunityIcons } from "@/components/Icon";
import { tileUrlTemplate, refreshTileTemplate, mapHeaders } from "@/lib/maps";
import { auth, renewSavedSession } from "@/lib/api";
import { Button, ActivityIndicator, useTheme } from "react-native-paper";
import Svg, { Path, Circle, Rect } from "react-native-svg";
import type { Zone } from "@/lib/types";
import { isOpenZone } from "@/lib/service-coverage";
import { SERVICE_OPEN, SERVICE_CLOSED, BRAND } from "@/lib/theme";
import {
  MAX_ZOOM,
  MIN_ZOOM,
  TILE,
  centerOf,
  fitZoom,
  project,
  unproject,
  visibleTiles,
  surroundingTiles,
  type LatLng,
  type Px,
} from "@/lib/tile-math";

// Android swaps left/right for absolute views when the app is forced RTL
// (even inside direction:"ltr"), which mirrored tiles and reversed panning.
// Writing "right" there gets swapped back to a real left offset.
const X_KEY: "left" | "right" = Platform.OS === "android" && I18nManager.isRTL ? "right" : "left";

export type MapMarker = { id: string; coord: LatLng; color: string; icon: string; label?: string; size?: number };

/**
 * Lightweight map drawn with plain images (raster tiles from the AHO maps
 * proxy). It replaces the native map SDK, which crashed the whole app on
 * Android when no Google Maps key was configured.
 */
function TileMapBase({
  height,
  markers = [],
  path,
  dashed,
  center,
  zoom: initialZoom = 15,
  fit,
  pannable = false,
  showZoom = false,
  dark = false,
  onCenterChange,
  serviceZones,
}: {
  height: number;
  markers?: MapMarker[];
  path?: LatLng[] | null;
  dashed?: boolean;
  /** Used when there is nothing to fit (picker mode / single point). */
  center?: LatLng;
  zoom?: number;
  /** Points to keep in frame; recomputed whenever they move. */
  fit?: LatLng[];
  pannable?: boolean;
  showZoom?: boolean;
  dark?: boolean;
  onCenterChange?: (c: LatLng) => void;
  serviceZones?: Zone[];
}) {
  const c = useTheme().colors;
  const [tileStates, setTileStates] = useState<Record<string, "loaded" | "failed">>({});
  const [retryEpoch, setRetryEpoch] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(initialZoom);
  const [centerPx, setCenterPx] = useState<Px | null>(null);
  const [drag, setDrag] = useState({ dx: 0, dy: 0 });
  // Live two-finger pinch scale; snapped to a whole zoom level on release.
  const [pinch, setPinch] = useState(1);
  const pinchRef = useRef<{ start: number; scale: number } | null>(null);
  const userMoved = useRef(false);

  const fitKey = (fit ?? []).map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|");
  const centerKey = center ? `${center.lat.toFixed(6)},${center.lng.toFixed(6)}` : "";

  // Frame the content whenever it changes (unless the user is exploring).
  useEffect(() => {
    if (!width || userMoved.current) return;
    const pts = fit && fit.length ? fit : center ? [center] : [];
    if (!pts.length) return;
    const z = pts.length > 1 ? fitZoom(pts, width, height) : initialZoom;
    setZoom(z);
    setCenterPx(centerOf(pts, z));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, fitKey, pannable ? "" : centerKey]);

  // Picker mode: follow external centre changes (e.g. "use my location").
  useEffect(() => {
    if (!pannable || !center || !width) return;
    setCenterPx(project(center, zoom));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centerKey, width]);

  const onCenterChangeRef = useRef(onCenterChange);
  onCenterChangeRef.current = onCenterChange;
  const stateRef = useRef({ centerPx, zoom });
  stateRef.current = { centerPx, zoom };

  const responder = useMemo(
    () =>
      PanResponder.create({
        // No start-capture: taps must reach the +/- buttons first.
        onStartShouldSetPanResponder: () => pannable,
        onStartShouldSetPanResponderCapture: () => false,
        onMoveShouldSetPanResponderCapture: (e, g) =>
          pannable && (e.nativeEvent.touches.length >= 2 || Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3),
        onMoveShouldSetPanResponder: (e, g) =>
          pannable && (e.nativeEvent.touches.length >= 2 || Math.abs(g.dx) > 3 || Math.abs(g.dy) > 3),
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          pinchRef.current = null;
        },
        onPanResponderMove: (e, g) => {
          const t = e.nativeEvent.touches;
          if (t.length >= 2) {
            const d = Math.hypot(t[0].pageX - t[1].pageX, t[0].pageY - t[1].pageY);
            if (!pinchRef.current) {
              pinchRef.current = { start: d || 1, scale: 1 };
              setDrag({ dx: 0, dy: 0 });
            }
            const sc = Math.max(0.25, Math.min(4, d / pinchRef.current.start));
            pinchRef.current.scale = sc;
            setPinch(sc);
            return;
          }
          if (!pinchRef.current) setDrag({ dx: g.dx, dy: g.dy });
        },
        onPanResponderRelease: (_e, g) => {
          const { centerPx: c, zoom: z } = stateRef.current;
          setDrag({ dx: 0, dy: 0 });
          if (!c) return;
          userMoved.current = true;
          const p = pinchRef.current;
          pinchRef.current = null;
          if (p) {
            setPinch(1);
            const nz = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z + Math.round(Math.log2(p.scale))));
            if (nz === z) return;
            const f = 2 ** (nz - z);
            const next = { x: c.x * f, y: c.y * f };
            setCenterPx(next);
            setZoom(nz);
            onCenterChangeRef.current?.(unproject(next, nz));
            return;
          }
          const next = { x: c.x - g.dx, y: c.y - g.dy };
          setCenterPx(next);
          onCenterChangeRef.current?.(unproject(next, z));
        },
        onPanResponderTerminate: () => {
          pinchRef.current = null;
          setPinch(1);
          setDrag({ dx: 0, dy: 0 });
        },
      }),
    [pannable],
  );

  const changeZoom = (delta: number) => {
    const nz = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom + delta));
    if (nz === zoom || !centerPx) return;
    const f = 2 ** (nz - zoom);
    userMoved.current = true;
    setCenterPx({ x: centerPx.x * f, y: centerPx.y * f });
    setZoom(nz);
  };

  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));

  const origin = centerPx ? { x: centerPx.x - drag.dx - width / 2, y: centerPx.y - drag.dy - height / 2 } : null;
  const [template, setTemplate] = useState(() => tileUrlTemplate(dark));
  useEffect(() => {
    let active = true;
    setTemplate(tileUrlTemplate(dark));
    const refresh = () => { void refreshTileTemplate(dark).then(value => { if (active) setTemplate(value); }); };
    refresh();
    const listener = AppState.addEventListener("change", state => { if (state === "active") refresh(); });
    const timer = setInterval(() => { if (AppState.currentState === "active") refresh(); }, 60000);
    return () => { active = false; listener.remove(); clearInterval(timer); };
  }, [dark]);
  const tiles = origin && width ? visibleTiles(origin, width, height, zoom) : [];
  const prefetchKey = centerPx ? `${zoom}/${Math.floor(centerPx.x / TILE)}/${Math.floor(centerPx.y / TILE)}/${width}/${height}/${dark}` : "";
  useEffect(() => {
    if (!centerPx || !width) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      const around = surroundingTiles({ x: centerPx.x - width / 2, y: centerPx.y - height / 2 }, width, height, zoom);
      void (async () => {
        // Three at a time, after visible images have had time to start.
        for (let i = 0; i < around.length && !cancelled; i += 3) {
          await Promise.all(around.slice(i, i + 3).map(t => Image.prefetch(
            template.replace("{z}", String(zoom)).replace("{x}", String(t.x)).replace("{y}", String(t.y)),
            { cachePolicy: "memory-disk", headers: mapHeaders() },
          ).catch(() => false)));
        }
      })();
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [prefetchKey, template]);
  const tileKey = (x: number, y: number) => `${template}/${zoom}/${x}/${y}/${retryEpoch}`;
  const anyLoaded = tiles.some(t => tileStates[tileKey(t.x, t.y)] === "loaded");
  const allFailed = tiles.length > 0 && tiles.every(t => tileStates[tileKey(t.x, t.y)] === "failed");
  const retryTiles = async () => {
    setRetrying(true);
    try { await renewSavedSession(); } finally { setTileStates({}); setRetryEpoch(n => n + 1); setRetrying(false); }
  };
  const toScreen = (p: LatLng) => {
    const w = project(p, zoom);
    return { x: w.x - (origin?.x ?? 0), y: w.y - (origin?.y ?? 0) };
  };

  // Polyline as thin rotated bars (keeps it dependency-free).
  const segments = useMemo(() => {
    if (!origin || !path || path.length < 2) return [];
    const step = Math.max(1, Math.floor(path.length / 150));
    const pts = path.filter((_, i) => i % step === 0 || i === path.length - 1).map(toScreen);
    const out: { left: number; top: number; len: number; angle: number }[] = [];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 0.5) continue;
      out.push({ left: (a.x + b.x) / 2 - len / 2, top: (a.y + b.y) / 2 - 2, len, angle: Math.atan2(b.y - a.y, b.x - a.x) });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, origin?.x, origin?.y, zoom]);

  return (
    <View style={[styles.root, { height, backgroundColor: c.surfaceVariant }]} onLayout={onLayout} {...responder.panHandlers}>
      <Text style={styles.attribution}>© Mapbox © OpenStreetMap</Text>
      {/* Layout is forced LTR so map pixels are never mirrored by the RTL UI. */}
      <View style={[StyleSheet.absoluteFill, { direction: "ltr", transform: [{ scale: pinch }] }]} pointerEvents="none">
        {tiles.map((t) => (
          <MapTile
            key={tileKey(t.x, t.y)}
            onStatus={status => { const key = tileKey(t.x, t.y); setTileStates(previous => previous[key] === status ? previous : { ...previous, [key]: status }); }}
            uri={template.replace("{z}", String(zoom)).replace("{x}", String(t.x)).replace("{y}", String(t.y))}
            style={{ position: "absolute", [X_KEY]: t.left, top: t.top, width: TILE, height: TILE }}
          />
        ))}
        {origin && serviceZones && width > 0 && (
          <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
            <Rect width={width} height={height} fill={SERVICE_CLOSED} fillOpacity={0.2} />
            {serviceZones.filter(isOpenZone).map((zone) => {
              if (zone.boundary?.type === "Polygon") {
                const d = zone.boundary.coordinates.map((ring) => ring.map(([lng, lat], i) => {
                  const p = toScreen({ lat, lng });
                  return `${i === 0 ? "M" : "L"}${p.x},${p.y}`;
                }).join(" ") + " Z").join(" ");
                return <Path key={zone._id} d={d} fillRule="evenodd" fill={SERVICE_OPEN} fillOpacity={0.45} stroke={SERVICE_OPEN} strokeWidth={2} />;
              }
              if (typeof zone.lat !== "number" || typeof zone.lng !== "number" || !zone.radiusKm) return null;
              const p = toScreen({ lat: zone.lat, lng: zone.lng });
              const metersPerPixel = 156543.03392 * Math.cos(zone.lat * Math.PI / 180) / 2 ** zoom;
              return <Circle key={zone._id} cx={p.x} cy={p.y} r={zone.radiusKm * 1000 / metersPerPixel} fill={SERVICE_OPEN} fillOpacity={0.45} stroke={SERVICE_OPEN} strokeWidth={2} />;
            })}
          </Svg>
        )}
        {segments.map((s, i) => (
          <View
            key={i}
            style={{
              position: "absolute",
              [X_KEY]: s.left,
              top: s.top,
              width: s.len,
              height: 4,
              borderRadius: 2,
              backgroundColor: BRAND,
              opacity: dashed && i % 2 === 1 ? 0.25 : 0.9,
              transform: [{ rotate: `${s.angle}rad` }],
            }}
          />
        ))}
        {origin &&
          markers.map((m) => {
            const p = toScreen(m.coord);
            const size = m.size ?? 32;
            return (
              <View key={m.id} style={[styles.marker, { [X_KEY]: p.x - size / 2, top: p.y - size / 2, width: size, height: size, borderRadius: size / 2, backgroundColor: m.color }]}>
                <MaterialCommunityIcons name={m.icon} size={size > 32 ? 28 : 18} color="#fff" />
              </View>
            );
          })}
      </View>

      {tiles.length > 0 && !anyLoaded && <View pointerEvents={allFailed ? "auto" : "none"} style={[styles.tileMessage, { backgroundColor: c.surface }]}>
        {allFailed ? <><Text style={{ color: c.onSurface }}>تعذر تحميل الخريطة</Text><Button icon="refresh" loading={retrying} disabled={retrying} onPress={() => { void retryTiles(); }}>إعادة المحاولة</Button></> : <ActivityIndicator color={c.primary} />}
      </View>}
      {showZoom && (
        <View style={styles.zoom}>
          <Pressable onPress={() => changeZoom(1)} style={styles.zoomBtn} accessibilityRole="button" accessibilityLabel="تكبير">
            <MaterialCommunityIcons name="plus" size={18} color="#111827" />
          </Pressable>
          <View style={{ height: 1, backgroundColor: "#e5e7eb" }} />
          <Pressable onPress={() => changeZoom(-1)} style={styles.zoomBtn} accessibilityRole="button" accessibilityLabel="تصغير">
            <MaterialCommunityIcons name="minus" size={18} color="#111827" />
          </Pressable>
        </View>
      )}
    </View>
  );
}

export const TileMap = memo(TileMapBase);

const styles = StyleSheet.create({
  tileMessage: { position: "absolute", top: 12, alignSelf: "center", zIndex: 4, borderRadius: 8, padding: 8, alignItems: "center", flexDirection: "row", gap: 8 },
  attribution: { pointerEvents: "none", position: "absolute", bottom: 4, left: 6, zIndex: 3, fontSize: 9, color: "#334155", backgroundColor: "rgba(255,255,255,0.75)", paddingHorizontal: 4, borderRadius: 4 },
  root: { width: "100%", overflow: "hidden" },
  marker: {
    position: "absolute",
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    elevation: 3,
  },
  zoom: { position: "absolute", top: 8, end: 8, backgroundColor: "#fff", borderRadius: 10, overflow: "hidden", elevation: 3 },
  zoomBtn: { width: 36, height: 36, alignItems: "center", justifyContent: "center" },
});


/** Keep the same provider and reuse decoded/disk images while panning. */
function MapTile({ uri, style, onStatus }: { uri: string; style: object; onStatus: (status: "loaded" | "failed") => void }) {
  const token = useSyncExternalStore(auth.subscribe, () => auth.get()?.accessToken ?? "", () => "");
  const [attempt, setAttempt] = useState(0);
  const triedRenewal = useRef(false);
  return (
    <Image
      key={`${token}/${attempt}`}
      source={{ uri, headers: token ? { Authorization: `Bearer ${token}` } : {} }}
      onLoad={() => onStatus("loaded")}
      onError={() => {
        if (!triedRenewal.current) {
          triedRenewal.current = true;
          void renewSavedSession().finally(() => setAttempt(n => n + 1));
        } else onStatus("failed");
      }}
      style={style}
      cachePolicy="memory-disk"
      recyclingKey={uri}
      contentFit="fill"
      transition={0}
    />
  );
}
