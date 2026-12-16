import { StyleSheet, Text, View } from "react-native";
import { useTheme } from "react-native-paper";
import { MaterialCommunityIcons } from "@/components/Icon";
import { PressableScale } from "@/components/PressableScale";
import { ACCENT, BRAND } from "@/lib/theme";
import { radii, space, typeScale } from "@/lib/design-tokens";
import { CAIRO } from "@/lib/typography";
import type { Store } from "@/lib/types";
import { isAhoKiosk, isAhoMart } from "../../../shared/kiosk-catalogue";

/**
 * AHO's own two stores, first in the home section row: أهوه مارت (hypermarket
 * shopping) and أهوه كشك (quick kiosk items). Each zone has one of each on the
 * server; a tile opens the one in the customer's zone, or shows "قريبًا"
 * when that zone does not have it yet.
 */
const TILES = [
  { id: "mart", name: "أهوه مارت", hint: "سوبر ماركت", icon: "cart-variant", color: BRAND, match: isAhoMart },
  { id: "kiosk", name: "أهوه كشك", hint: "طلبات سريعة", icon: "storefront-outline", color: ACCENT, match: isAhoKiosk },
] as const;

export function pickAhoStore(stores: readonly Store[], kind: "mart" | "kiosk"): Store | undefined {
  const match = kind === "mart" ? isAhoMart : isAhoKiosk;
  // `stores` comes ordered (open first, then nearest), so the first match is the customer's zone store.
  return stores.find((s) => match(s));
}

export function AhoOwnStores({ stores, onOpen }: { stores: readonly Store[]; onOpen: (store: Store) => void }) {
  const c = useTheme().colors;
  return (
    <>
      {TILES.map((tile) => {
        const store = pickAhoStore(stores, tile.id);
        const ready = !!store;
        return (
          <PressableScale
            key={tile.id}
            accessibilityRole="button"
            accessibilityLabel={ready ? tile.name : `${tile.name} قريبًا`}
            accessibilityState={{ disabled: !ready }}
            disabled={!ready}
            onPress={() => store && onOpen(store)}
            style={[styles.item, !ready && styles.soon]}
          >
            <View style={[styles.picture, { backgroundColor: tile.color }]}>
              <MaterialCommunityIcons name={tile.icon} size={40} color="#FFFFFF" />
              <View style={styles.badge}>
                <Text style={[styles.badgeText, { color: tile.color }]}>AHO</Text>
              </View>
            </View>
            <Text numberOfLines={1} style={[styles.label, { color: c.onSurface }]}>{tile.name}</Text>
            <Text numberOfLines={1} style={[styles.hint, { color: c.onSurfaceVariant }]}>{ready ? tile.hint : "قريبًا"}</Text>
          </PressableScale>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  item: { width: 92, alignItems: "center", gap: 2 },
  soon: { opacity: 0.55 },
  picture: { width: 92, height: 92, borderRadius: radii.card, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  badge: { position: "absolute", top: 6, start: 6, backgroundColor: "#FFFFFF", borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 },
  badgeText: { fontFamily: CAIRO.heavy, fontSize: 10, lineHeight: 14 },
  label: { ...typeScale.caption, fontFamily: CAIRO.bold, width: "100%", textAlign: "center", marginTop: space.xs },
  hint: { fontFamily: CAIRO.regular, fontSize: 11, lineHeight: 16, width: "100%", textAlign: "center" },
});
