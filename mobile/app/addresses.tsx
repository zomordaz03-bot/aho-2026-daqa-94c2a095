import { AppSnackbar } from "@/components/AppSnackbar";
import { useState } from "react";
import { BrandAppbar } from "@/components/BrandAppbar";
import { FlatList, StyleSheet, View } from "react-native";
import {
  Appbar,
  Button,
  Card,
  Chip,
  IconButton,
  Portal,
  Text,
  useTheme,
} from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { addressesApi, addressesQuery } from "@/lib/addresses";
import { zonesQuery } from "@/lib/queries";
import { EmptyState, ErrorState, Skeleton } from "@/components/States";
import type { Address } from "@/lib/types";
import { BackButton } from "@/components/BackButton";
import { ConfirmDialog } from "@/components/AppDialog";


export default function Addresses() {
  const theme = useTheme();
  const router = useRouter();
  const qc = useQueryClient();

  const list = useQuery(addressesQuery());
  const zones = useQuery(zonesQuery());

  const [toast, setToast] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Address | null>(null);

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ["addresses"] });
    await qc.invalidateQueries({ queryKey: ["me"] });
  };

  const remove = useMutation({
    mutationFn: (id: string) => addressesApi.remove(id),
    onSuccess: async () => {
      await invalidate();
      setConfirmDelete(null);
      setToast("تم حذف العنوان");
    },
    onError: (e: Error) => setToast(e.message || "تعذّر حذف العنوان"),
  });

  const makeDefault = useMutation({
    mutationFn: (id: string) => addressesApi.setDefault(id),
    onSuccess: async () => {
      await invalidate();
      setToast("تم تعيين العنوان الافتراضي");
    },
    onError: (e: Error) => setToast(e.message || "تعذّر تعيين العنوان"),
  });

  const startCreate = () => router.push("/address-form");
  const startEdit = (a: Address) => router.push({ pathname: "/address-form", params: { id: a._id } });

  const zoneName = (a: Address) => {
    const id = typeof a.zoneId === "string" ? a.zoneId : a.zoneId?._id;
    if (typeof a.zoneId === "object" && a.zoneId?.nameAr) return a.zoneId.nameAr;
    return zones.data?.find((z) => z._id === id)?.nameAr ?? "منطقة غير محددة";
  };

  return (
    <SafeAreaView style={{ flex: 1 }} edges={["bottom"]}>
      <BrandAppbar>
        <BackButton />
        <Appbar.Content title="عناوين التوصيل" />
        <Appbar.Action icon="plus" onPress={startCreate} />
      </BrandAppbar>

      {list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : (
        <FlatList
          removeClippedSubviews
          initialNumToRender={6}
          maxToRenderPerBatch={8}
          updateCellsBatchingPeriod={60}
          windowSize={7}
          data={list.data ?? []}
          keyExtractor={(a) => a._id}
          contentContainerStyle={styles.list}
          refreshing={list.isRefetching}
          onRefresh={() => list.refetch()}
          renderItem={({ item }) => (
            <Card mode="outlined" style={styles.card}>
              <Card.Content style={{ gap: 6 }}>
                <View style={styles.row}>
                  <Text variant="titleSmall" style={{ fontWeight: "800", flex: 1 }}>
                    {item.label || "عنوان"}
                  </Text>
                  {item.isDefault && (
                    <Chip compact style={{ backgroundColor: theme.colors.primaryContainer }}>
                      افتراضي
                    </Chip>
                  )}
                </View>
                <Text>{item.line1}</Text>
                {!!item.line2 && (
                  <Text style={{ color: theme.colors.onSurfaceVariant }}>{item.line2}</Text>
                )}
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {zoneName(item)}
                </Text>
                <View style={styles.actions}>
                  <Button
                    compact
                    disabled={item.isDefault || makeDefault.isPending}
                    loading={makeDefault.isPending && makeDefault.variables === item._id}
                    onPress={() => makeDefault.mutate(item._id)}
                  >
                    تعيين كافتراضي
                  </Button>
                  <IconButton icon="pencil-outline" onPress={() => startEdit(item)} />
                  <IconButton
                    icon="trash-can-outline"
                    iconColor={theme.colors.error}
                    onPress={() => setConfirmDelete(item)}
                  />
                </View>
              </Card.Content>
            </Card>
          )}
          ListEmptyComponent={
            list.isLoading ? (
              <View style={{ gap: 12 }}>
                <Skeleton height={120} radius={16} />
                <Skeleton height={120} radius={16} />
              </View>
            ) : (
              <EmptyState
                title="مفيش عناوين محفوظة"
                body="ضيف عنوان عشان نوصلك بسرعة."
                actionLabel="إضافة عنوان"
                onAction={startCreate}
              />
            )
          }
        />
      )}

      <Portal>
        <ConfirmDialog visible={Boolean(confirmDelete)} title="حذف العنوان"
          body={`متأكد إنك عايز تحذف «${confirmDelete?.label || confirmDelete?.line1 || ""}»؟`}
          cancelLabel="تراجع" confirmLabel="حذف" loading={remove.isPending}
          onDismiss={() => setConfirmDelete(null)}
          onConfirm={() => { if (confirmDelete) remove.mutate(confirmDelete._id); }} />
      </Portal>

      <AppSnackbar visible={Boolean(toast)} onDismiss={() => setToast(null)} duration={2500}>
        {toast ?? ""}
      </AppSnackbar>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, paddingBottom: 32, gap: 12 },
  card: { borderRadius: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 4 },
});
