import { SafeModal } from "@/components/SafeModal";
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, AppState, Easing, StyleSheet, View, useWindowDimensions } from "react-native";
import { Button, IconButton, Text, useTheme } from "react-native-paper";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ACCENT, BRAND, BRAND_ON } from "@/lib/brand-colors";
import { clearImageUrl } from "@/lib/image-quality";
import { usePrefs } from "@/lib/prefs";

type Props = { logo?: string; image: string; title: string; onClose: () => void; onNext?: () => void; onOrder?: () => void; index?: number; total?: number };
const PIECES = Array.from({ length: 18 }, (_, i) => ({ x: (i * 37 + 7) % 100, delay: (i % 6) * 180, drift: (i % 2 ? 1 : -1) * (20 + i * 2), color: i % 3 === 0 ? BRAND_ON : i % 3 === 1 ? ACCENT : BRAND }));

/** Animate the presentation, never distort the supplied offer artwork. */
export function AnimatedPromoModal({ image, title, logo, onClose, onNext, onOrder, index = 0, total = 1 }: Props) {
  const c = useTheme().colors;
  const { t } = usePrefs();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [ratio, setRatio] = useState(9 / 16);
  const [reduce, setReduce] = useState(true);
  const [active, setActive] = useState(AppState.currentState === "active");
  const enter = useRef(new Animated.Value(1)).current;
  const fall = useRef(new Animated.Value(1)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const imageHeight = Math.max(80, height - insets.top - insets.bottom - (logo ? 244 : 172));
  const cardWidth = Math.min(420, width - 40, imageHeight * ratio);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(v => { if (mounted) setReduce(v); }).catch(() => {});
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduce);
    const app = AppState.addEventListener("change", state => setActive(state === "active"));
    return () => { mounted = false; motion.remove(); app.remove(); };
  }, []);
  useEffect(() => {
    enter.stopAnimation(); fall.stopAnimation(); pulse.stopAnimation();
    if (reduce || !active) { enter.setValue(1); fall.setValue(1); pulse.setValue(0); return; }
    enter.setValue(0); fall.setValue(0); pulse.setValue(0);
    const animation = Animated.parallel([
      Animated.timing(enter, { toValue: 1, duration: 480, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(fall, { toValue: 1, duration: 4400, easing: Easing.linear, useNativeDriver: true }),
      Animated.sequence([Animated.delay(600), Animated.loop(Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]), { iterations: 2 })]),
    ]);
    animation.start();
    return () => animation.stop();
  }, [image, active, reduce, enter, fall, pulse]);
  return <SafeModal visible transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
    <View accessibilityViewIsModal style={[styles.backdrop, { backgroundColor: c.backdrop, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
      {!reduce && active && <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, { zIndex: 2 }]}>
        {PIECES.map((piece, i) => <Animated.View key={i} style={[styles.piece, { left: `${piece.x}%`, backgroundColor: piece.color, opacity: fall.interpolate({ inputRange: [0, .04, .85, 1], outputRange: [0, .8, .65, 0] }), transform: [
          { translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [-80 - piece.delay, height + 100] }) },
          { translateX: fall.interpolate({ inputRange: [0, 1], outputRange: [0, piece.drift] }) },
          { rotate: fall.interpolate({ inputRange: [0, 1], outputRange: [`${i * 20}deg`, `${360 + i * 40}deg`] }) },
        ] }]} />)}
      </View>}
      <Animated.View style={[styles.content, { width: cardWidth, opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [32, 0] }) }, { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [.94, 1] }) }] }]}>
        <View style={styles.closeRow}><IconButton icon="close" size={26} mode="contained" containerColor={c.surface} iconColor={c.onSurface} accessibilityLabel={t("إغلاق", "Close")} onPress={onClose} /></View>
        {logo && <View style={[styles.storeIdentity, { backgroundColor: c.surface }]}><Image source={{ uri: clearImageUrl(logo) }} contentFit="contain" style={styles.storeLogo} /><Text numberOfLines={2} style={{ flex: 1, fontWeight: "700", color: c.onSurface }}>{title}</Text></View>}
        <View style={[styles.artwork, { aspectRatio: ratio, backgroundColor: c.surface }]}>
          <Image source={{ uri: clearImageUrl(image) }} style={StyleSheet.absoluteFill} contentFit="contain" allowDownscaling={false} decodeFormat="argb" accessibilityLabel={title || t("إعلان", "Promotion")} onError={onNext ?? onClose} onLoad={event => { const { width: w, height: h } = event.source; if (w > 0 && h > 0) setRatio(w / h); }} />
        </View>
        {onOrder && <Animated.View style={{ transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.025] }) }] }}><Button mode="contained" icon="cart-outline" onPress={onOrder} style={styles.order} contentStyle={styles.orderContent} labelStyle={styles.orderLabel}>{t("اطلب الآن", "Order now")}</Button></Animated.View>}
        {total > 1 && <View style={styles.pagination}><View style={styles.dots}>{Array.from({ length: total }, (_, i) => <View key={i} style={[styles.dot, { backgroundColor: i === index ? ACCENT : BRAND_ON, opacity: i === index ? 1 : .45 }]} />)}</View>{onNext && <Button textColor={BRAND_ON} onPress={onNext}>{t("التالي", "Next")}</Button>}</View>}
      </Animated.View>
    </View>
  </SafeModal>;
}
const styles = StyleSheet.create({
  storeIdentity: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 8, marginBottom: 8 }, storeLogo: { width: 44, height: 44 },
  backdrop: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 }, content: { maxWidth: "100%" }, closeRow: { height: 56, alignItems: "flex-end", justifyContent: "center" }, artwork: { width: "100%", borderRadius: 8, overflow: "hidden" }, order: { marginTop: 16, borderRadius: 8 }, orderContent: { minHeight: 52 }, orderLabel: { fontSize: 18, fontWeight: "700" }, piece: { position: "absolute", top: 0, width: 7, height: 13, borderRadius: 1 }, pagination: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 16, height: 48 }, dots: { flexDirection: "row", gap: 6 }, dot: { width: 7, height: 7, borderRadius: 4 },
});