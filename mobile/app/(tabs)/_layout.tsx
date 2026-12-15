import { Tabs } from "expo-router";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { notifyHomePress } from "@/lib/home-navigation";
import { MaterialCommunityIcons } from "@/components/Icon";
import { Badge, Text, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { totalCount, useAllBaskets } from "@/lib/cart";
import { usePrefs } from "@/lib/prefs";
import { ACCENT, ACCENT_ON, BRAND, BRAND_ON } from "@/lib/brand-colors";
import { elevation, iconSize, radii, space, TAP_TARGET, typeScale } from "@/lib/design-tokens";
import { TAB_BAR_GAP, TAB_BAR_HEIGHT } from "@/lib/tab-bar-space";
import { LiveOrderStrip } from "@/components/home/LiveOrderStrip";
import { OpenBasketStrip } from "@/components/home/HomeStrips";

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>["tabBar"]>>[0];
// Order from the start edge (right in Arabic, left in English); Home always sits in the middle.
export const visibleTabs = ["profile", "wallet", "home", "basket", "orders"];

function FloatingTabBar({ state, descriptors, navigation }: TabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    // Transparent, absolutely positioned: content scrolls visibly behind the pill.
    <View pointerEvents="box-none" style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 8) + TAB_BAR_GAP, paddingLeft: Math.max(insets.left, 16), paddingRight: Math.max(insets.right, 16) }]}>
      <LiveOrderStrip />
      {state.routes[state.index]?.name === "home" && <OpenBasketStrip />}
      <View style={[styles.bar, { backgroundColor: BRAND, borderColor: BRAND, flexDirection: "row" }]}>
        {visibleTabs.map((name) => {
          const route = state.routes.find((item) => item.name === name);
          if (!route) return null;
          const descriptor = descriptors[route.key];
          if (!descriptor) return null;
          const { options } = descriptor;
          const focused = state.routes[state.index]?.key === route.key;
          const isHome = route.name === "home";
          const color = isHome ? ACCENT_ON : focused ? BRAND_ON : "rgba(255,255,255,0.78)";
          const onPress = () => {
            const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
            if (event.defaultPrevented) return;
            if (isHome) notifyHomePress();
            if (!focused || isHome) navigation.navigate(route.name, route.params);
          };
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={options.title ?? route.name}
              style={styles.tab}
              onPress={onPress}
              onLongPress={() => navigation.emit({ type: "tabLongPress", target: route.key })}
            >
              {isHome ? (
                <View style={[styles.home, focused && styles.homeActive]}>
                  {options.tabBarIcon?.({ focused, color, size: iconSize.nav })}
                </View>
              ) : (
                <View style={styles.content}>
                  <View>
                    {options.tabBarIcon?.({ focused, color, size: iconSize.nav })}
                    {options.tabBarBadge != null && <Badge size={16} style={styles.badge}>{options.tabBarBadge}</Badge>}
                  </View>
                  <Text numberOfLines={1} style={[styles.label, { color, fontFamily: focused ? "Cairo_700Bold" : "Cairo_400Regular" }]}>{options.title ?? route.name}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "transparent" },
  bar: { alignSelf: "center", width: "100%", maxWidth: 448, height: TAB_BAR_HEIGHT - 8, borderRadius: radii.pill, paddingHorizontal: space.sm, borderWidth: StyleSheet.hairlineWidth, alignItems: "center", ...elevation.floating },
  tab: { flex: 1, minWidth: TAP_TARGET, height: "100%", alignItems: "center", justifyContent: "center" },
  content: { alignItems: "center", justifyContent: "center", gap: 2 },
  home: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center", backgroundColor: ACCENT, borderWidth: 2, borderColor: "transparent", ...elevation.floating },
  homeActive: { borderColor: BRAND_ON },
  label: { ...typeScale.caption, maxWidth: "100%", paddingHorizontal: 2, textAlign: "center" },
  badge: { position: "absolute", top: -6, right: -10, minWidth: 16, paddingHorizontal: space.xs, fontSize: 10, fontWeight: "700", backgroundColor: ACCENT, color: ACCENT_ON },
});

export default function TabsLayout() {
  const theme = useTheme();
  const baskets = useAllBaskets();
  const { t } = usePrefs();
  const count = totalCount(baskets);

  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        freezeOnBlur: true,
        sceneStyle: { backgroundColor: theme.colors.background },
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.onSurfaceVariant,
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: t("الرئيسية", "Home"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="home-variant" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="basket"
        options={{
          title: t("السلة", "Cart"),
          tabBarBadge: count > 99 ? "99+" : count > 0 ? count : undefined,
          tabBarBadgeStyle: { backgroundColor: theme.colors.secondary, color: theme.colors.onSecondary },
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="shopping-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="wallet"
        options={{
          title: "AHO Pay",
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="wallet-outline" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t("حسابي", "Account"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="account-circle-outline" color={color} size={size} />
          ),
        }}
      />
      {/* البحث يفضل شغال من صندوق البحث في الرئيسية، لكن مش في الشريط. */}
      <Tabs.Screen name="search" options={{ href: null, title: t("البحث", "Search") }} />
      <Tabs.Screen
        name="orders"
        options={{
          title: t("طلباتي", "Orders"),
          tabBarIcon: ({ color, size }) => (
            <MaterialCommunityIcons name="clipboard-list-outline" color={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
