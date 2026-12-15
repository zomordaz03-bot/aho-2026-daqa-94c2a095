import { AppSnackbar } from "@/components/AppSnackbar";
import { useState } from "react";
import { ScrollView, StyleSheet, Text as RNText, View } from "react-native";
import {
  Appbar,
  Button,
  Card,
  Divider,
  Surface,
  Text,
  useTheme,
} from "react-native-paper";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Order } from "@/lib/types";
import { orderTrackQuery } from "@/lib/queries";
import { ORDER_STATUS_AR, formatDate, formatEGP } from "@/lib/format";
import { ErrorState, LoadingState } from "@/components/States";
import { receiptHtml, shareReceiptPdf } from "@/lib/receipt";
import { receiptDetails } from "@/lib/receipt-details";
import { RECEIPT_SLOGAN } from "@/lib/receipt-share";
import { ACCENT, ACCENT_CONTAINER, ACCENT_CONTAINER_ON, ACCENT_ON, BRAND } from "@/lib/theme";
import { BackButton } from "@/components/BackButton";
import { Dashed, PageHeader } from "@/components/CheckoutUI";
import { AhoLogo } from "@/components/AhoLogo";

/** Printable invoice for a single order, with a PDF export. */
export default function Receipt() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const theme = useTheme();
  const qc = useQueryClient();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const query = useQuery({ ...orderTrackQuery(String(id)), refetchInterval: false, placeholderData: () => qc.getQueryData<Order[]>(["orders"])?.find((item) => item._id === String(id)) });
  const order = query.data;

  if (query.isLoading || query.isError || !order)
    return <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.background }} edges={["top"]}><BackButton />{query.isLoading ? <LoadingState label="بنجهّز الإيصال..." /> : <ErrorState error={query.error} onRetry={() => query.refetch()} />}</SafeAreaView>;

  const storeName = typeof order.storeId === "object" ? order.storeId.name : "متجر AHO";
  const d = receiptDetails(order);

  const download = async () => {
    setBusy(true);
    try {
      await shareReceiptPdf(receiptHtml(order, storeName), d.orderNo);
    } catch (e) {
      setToast((e as Error)?.message || "تعذّر إنشاء ملف PDF");
    } finally {
      setBusy(false);
    }
  };


  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <PageHeader title="إيصال الطلب" subtitle={`#${d.orderNo}`} />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.ticket, { backgroundColor: theme.colors.surface }]}>
          <View style={styles.brandRow}>
            <AhoLogo size={48} />
            <View style={{ flex: 1 }}>
              <RNText style={{ fontSize: 18, fontWeight: "900", color: theme.colors.onSurface, textAlign: "left" }}>All Home Orders</RNText>
              <RNText style={{ fontSize: 12, color: theme.colors.onSurfaceVariant, textAlign: "left" }}>{formatDate(order.createdAt)}</RNText>
            </View>
            <View style={[styles.status, order.status === "cancelled" && { backgroundColor: "#FEE2E2" }]}>
              <RNText style={{ fontSize: 12, fontWeight: "800", color: order.status === "cancelled" ? "#B91C1C" : "#047857" }}>{ORDER_STATUS_AR[order.status] ?? order.status}</RNText>
            </View>
          </View>
          <Dashed />
          <Line label="المتجر" value={storeName} />
          <Line label="رقم الطلب" value={`#${d.orderNo}`} />
          <Line label="طريقة الدفع" value={d.payment} />
          {!!d.placed && <Line label="تاريخ الطلب" value={`${d.placed.day}، ${d.placed.date}`} />}
          {!!d.placed && <Line label="ساعة الطلب" value={d.placed.time} />}
          {!!d.delivered && <Line label={d.pickup ? "تاريخ الاستلام" : "تاريخ التوصيل"} value={`${d.delivered.day}، ${d.delivered.date}`} />}
          {!!d.delivered && <Line label={d.pickup ? "ساعة الاستلام" : "ساعة التوصيل"} value={d.delivered.time} />}
          {!d.pickup && !!d.riderName && <Line label="الكابتن" value={d.riderName} />}
          {!!d.customerName && <Line label="اسم العميل" value={d.customerName} />}
          <Dashed />
          <RNText style={[styles.h, { color: theme.colors.onSurface }]}>المنتجات ({d.itemsCount} قطعة)</RNText>
          {order.items?.map((item, i) => (
            <View key={`${item.name}-${i}`} style={{ marginBottom: 8 }}>
              <View style={styles.row}>
                <View style={[styles.qty, { backgroundColor: theme.colors.surfaceVariant }]}><RNText style={{ fontWeight: "800", color: theme.colors.onSurface }}>{item.quantity}</RNText></View>
                <Text style={{ flex: 1, fontWeight: "700" }}>{item.name}</Text>
                <Text style={{ fontWeight: "700" }}>{formatEGP((Number(item.price) || 0) * (Number(item.quantity) || 0))}</Text>
              </View>
              {!!item.selectedOptions?.length && (
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant, marginStart: 42 }}>{item.selectedOptions.join("، ")}</Text>
              )}
            </View>
          ))}
          <Dashed />
          <RNText style={[styles.h, { color: theme.colors.onSurface }]}>تفاصيل الحساب</RNText>
          {d.fees.map((f) => <Line key={f.label} label={f.label} value={formatEGP(f.amount)} />)}
          {d.discounts.map((f) => <Line key={f.label} label={f.label} value={`- ${formatEGP(f.amount)}`} green />)}
          <Dashed />
          <Line label="الإجمالي المدفوع" value={formatEGP(order.total)} bold />
          {!!d.saved && (
            <View style={styles.saved}><RNText style={{ fontWeight: "800", color: ACCENT_CONTAINER_ON }}>لقد وفّرت {formatEGP(d.saved)} 🎉</RNText></View>
          )}
          {!!order.address && order.fulfillment !== "pickup" && (
            <>
              <Dashed />
              <RNText style={[styles.h, { color: theme.colors.onSurface }]}>عنوان التوصيل</RNText>
              <Text>{[order.address.line1, order.address.line2].filter(Boolean).join("، ")}</Text>
            </>
          )}
          <Dashed />
          <RNText style={{ textAlign: "center", color: theme.colors.onSurfaceVariant, fontSize: 13 }}>{RECEIPT_SLOGAN}</RNText>
        </View>
      </ScrollView>

      <Surface elevation={3} style={[styles.bar, { backgroundColor: theme.colors.surface, bottom: 12 + insets.bottom }]}>
        <Button
          mode="contained"
          icon="file-pdf-box"
          buttonColor={ACCENT}
          textColor={ACCENT_ON}
          loading={busy}
          disabled={busy}
          onPress={download}
          style={{ flex: 1 }}
        >
          تحميل الإيصال PDF
        </Button>
      </Surface>

      <AppSnackbar visible={!!toast} onDismiss={() => setToast(null)} duration={3500}>
        {toast ?? ""}
      </AppSnackbar>
    </View>
  );
}

function Line({ label, value, bold, green }: { label: string; value: string; bold?: boolean; green?: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.row}>
      <Text
        style={{
          color: bold ? theme.colors.onSurface : theme.colors.onSurfaceVariant,
          fontWeight: bold ? "900" : "500",
        }}
      >
        {label}
      </Text>
      <Text style={{ fontWeight: bold ? "900" : "700", color: green ? "#047857" : undefined }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 120, gap: 12 },
  ticket: { borderRadius: 22, padding: 18 },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  logo: { width: 48, height: 48, borderRadius: 14, backgroundColor: BRAND, alignItems: "center", justifyContent: "center" },
  status: { backgroundColor: "#DCFCE7", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  h: { fontSize: 18, fontWeight: "900", textAlign: "left", marginBottom: 10 },
  qty: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  saved: { marginTop: 10, backgroundColor: ACCENT_CONTAINER, borderRadius: 12, padding: 10, alignItems: "center" },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 },
  bar: {
    position: "absolute",
    insetInline: 12,
    bottom: 18,
    borderRadius: 20,
    padding: 12,
    flexDirection: "row",
  },
});
