import { View } from "react-native";
import { Button, Text, TextInput, useTheme } from "react-native-paper";
import { AppDialog } from "./AppDialog";
import { BRAND, BRAND_ON } from "@/lib/brand-colors";
import { arabicDigits } from "@/lib/format";
import { VERIFICATION_COPY as copy, PROFILE_VERIFICATION_COPY as profileCopy } from "../../../shared/checkout-verification";
import type { CheckoutVerificationFlow } from "../../../shared/use-checkout-verification";

export function CheckoutVerificationDialog({ flow, context = "checkout" }: { flow: CheckoutVerificationFlow; context?: "checkout" | "profile" }) {
  const { colors } = useTheme();
  return <AppDialog visible={flow.open} onDismiss={flow.close}>
    <AppDialog.Title>{context === "profile" ? profileCopy.title : copy.title}</AppDialog.Title>
    <AppDialog.Content>
      <Text style={{ textAlign: "left", marginBottom: 16 }}>{context === "profile" ? profileCopy.description : copy.description}</Text>
      <TextInput label={copy.phone} accessibilityLabel={copy.phone} mode="outlined" value={flow.phone} onChangeText={flow.setPhone} keyboardType="phone-pad" disabled={flow.busy || !!flow.challenge} autoComplete="tel" style={{ backgroundColor: colors.surface }} />
      {flow.challenge && <View style={{ gap: 12, marginTop: 16 }}>
        <Text>{copy.sent}</Text>
        <TextInput label={copy.code} accessibilityLabel={copy.code} mode="outlined" value={flow.code} onChangeText={flow.setCode} keyboardType="number-pad" maxLength={6} autoComplete="sms-otp" textContentType="oneTimeCode" autoFocus disabled={flow.busy} style={{ backgroundColor: colors.surface }} />
        <Button onPress={flow.edit} disabled={flow.busy}>{copy.edit}</Button>
      </View>}
      {!!flow.error && <Text accessibilityRole="alert" style={{ color: colors.error, marginTop: 12 }}>{flow.error}</Text>}
    </AppDialog.Content>
    <AppDialog.Actions>
      <Button mode="outlined" onPress={flow.close}>{context === "profile" ? profileCopy.cancel : copy.cancel}</Button>
      <Button mode="contained" buttonColor={BRAND} textColor={BRAND_ON} onPress={flow.challenge ? flow.verify : flow.send} disabled={flow.busy || (!flow.challenge && flow.remaining > 0)} loading={flow.busy}>{flow.challenge ? copy.confirm : flow.remaining > 0 ? `${copy.send} (${arabicDigits(flow.remaining)})` : copy.send}</Button>
      {!!flow.challenge && <Button accessibilityLiveRegion="polite" onPress={flow.send} disabled={flow.busy || flow.remaining > 0}>{flow.remaining > 0 ? copy.resendIn.replace("{0}", arabicDigits(flow.remaining)) : copy.resend}</Button>}
    </AppDialog.Actions>
  </AppDialog>;
}
