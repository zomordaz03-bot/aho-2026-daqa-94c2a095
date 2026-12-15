import { SafeModal } from "@/components/SafeModal";
import type { PropsWithChildren } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { Button, Text, useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { radius, spacing, TAP_MIN } from "@/lib/theme";

type Props = PropsWithChildren<{ visible: boolean; onDismiss: () => void; dismissable?: boolean; style?: StyleProp<ViewStyle> }>;
function DialogRoot({ visible, onDismiss, dismissable = true, style, children }: Props) {
  const { colors } = useTheme();
  const close = () => { if (dismissable) onDismiss(); };
  return <SafeModal visible={visible} transparent animationType="fade" onRequestClose={close}>
    <SafeAreaView style={[styles.overlay, { backgroundColor: colors.backdrop }]}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.viewport}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
        <View accessibilityViewIsModal style={[style, styles.panel, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} bounces={false}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  </SafeModal>;
}
function Title({ children }: PropsWithChildren) {
  return <Text variant="titleLarge" accessibilityRole="header" style={styles.title}>{children}</Text>;
}
function Content({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.content, style]}>{children}</View>;
}
function Actions({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.actions, style]}>{children}</View>;
}
export const AppDialog = Object.assign(DialogRoot, { Title, Content, Actions });
export function ConfirmDialog({ visible, title, body, cancelLabel, confirmLabel, onDismiss, onConfirm, loading = false }: {
  visible: boolean; title: string; body: string; cancelLabel: string; confirmLabel: string;
  onDismiss: () => void; onConfirm: () => void; loading?: boolean;
}) {
  const { colors } = useTheme();
  return <AppDialog visible={visible} onDismiss={onDismiss}>
    <AppDialog.Title>{title}</AppDialog.Title>
    <AppDialog.Content><Text variant="bodyLarge" style={styles.body}>{body}</Text></AppDialog.Content>
    <AppDialog.Actions>
      <Button mode="outlined" onPress={onDismiss} style={styles.action} contentStyle={styles.button}>{cancelLabel}</Button>
      <Button mode="contained" buttonColor={colors.error} textColor={colors.onError} onPress={onConfirm} loading={loading} disabled={loading} style={styles.action} contentStyle={styles.button}>{confirmLabel}</Button>
    </AppDialog.Actions>
  </AppDialog>;
}
const styles = StyleSheet.create({
  overlay: { flex: 1 },
  viewport: { flex: 1, justifyContent: "center", alignItems: "center", padding: spacing.lg },
  panel: { width: "100%", maxWidth: 440, maxHeight: "90%", borderRadius: radius.sm, borderWidth: 1, overflow: "hidden" },
  title: { textAlign: "left", paddingHorizontal: spacing.xl, paddingTop: spacing.xl, paddingBottom: spacing.md, lineHeight: 32 },
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.lg },
  body: { textAlign: "left" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, padding: spacing.lg, paddingTop: spacing.sm },
  action: { flex: 1, minWidth: 100, borderRadius: radius.sm },
  button: { minHeight: TAP_MIN + spacing.xs, paddingVertical: spacing.xs },
});