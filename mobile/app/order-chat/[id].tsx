import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, KeyboardAvoidingView, Platform, ScrollView, Text as NativeText, View } from "react-native";
import { Appbar, ActivityIndicator, Button, IconButton, Text, TextInput, useTheme } from "react-native-paper";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import * as Crypto from "expo-crypto";
import { BrandAppbar } from "@/components/BrandAppbar";
import { BackButton } from "@/components/BackButton";
import { ApiError, useAuthed } from "@/lib/api";
import { accountOwner } from "@/lib/storage";
import { usePrefs } from "@/lib/prefs";
import { orderChatRepo, riderChatRepo, chatWritable, canWriteOrderChat, canWriteRiderChat, CHAT_MESSAGE_LIMIT, mergeChatMessages, type ChatMessage, type ChatChannel } from "@/lib/order-chat";

export default function OrderChatScreen() {
  const { id, with: peer } = useLocalSearchParams<{ id: string; with?: string }>();
  const channel: ChatChannel = peer === "rider" ? "rider" : "store";
  const authed = useAuthed();
  const router = useRouter();
  const { colors } = useTheme();
  const { language, t } = usePrefs();
  return <SafeAreaView edges={["bottom"]} style={{ flex: 1, backgroundColor: colors.background }}>
    <BrandAppbar><BackButton color={colors.onPrimary} /><Appbar.Content title={channel === "rider" ? t("محادثة الكابتن", "Driver conversation") : t("محادثة الطلب", "Order conversation")} /></BrandAppbar>
    {authed && id ? <Conversation key={`${accountOwner()}:${channel}:${id}`} orderId={id} channel={channel} /> : <View style={{ padding: 24, gap: 16 }}>
      <Text>سجل دخولك لعرض المحادثة</Text>
      <Button mode="contained" onPress={() => router.push({ pathname: "/(auth)/login", params: { redirect: channel === "rider" ? `/order-chat/${id}?with=rider` : `/order-chat/${id}` } })}>تسجيل الدخول</Button>
    </View>}
  </SafeAreaView>;
}

function Conversation({ orderId, channel }: { orderId: string; channel: ChatChannel }) {
  const repo = channel === "rider" ? riderChatRepo : orderChatRepo;
  const rider = channel === "rider";
  const { colors } = useTheme();
  const { language, t } = usePrefs();
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const [draft, setDraft] = useState("");
  const [older, setOlder] = useState<ChatMessage[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const pendingInput = useRef<{ text: string; id: string } | null>(null);
  const scroll = useRef<ScrollView>(null);
  const nearBottom = useRef(true);
  const lastRead = useRef<string | null>(null);
  useEffect(() => {
    const sub = AppState.addEventListener("change", state => setForeground(state === "active"));
    return () => sub.remove();
  }, []);
  const query = useQuery({
    queryKey: ["order-chat", channel, accountOwner(), orderId], queryFn: () => repo.get(orderId),
    enabled: foreground && focused, retry: false, staleTime: 0, gcTime: 0,
    refetchInterval: q => {
      if (!foreground || !focused || (q.state.error instanceof ApiError && [401, 403, 404, 501].includes(q.state.error.status))) return false;
      const data = q.state.data;
      if (rider) return data && !canWriteRiderChat(data.orderStatus) && data.orderStatus !== "ready" ? false : 4000;
      return data?.receivedByStore && !canWriteOrderChat(data.orderStatus, true) ? false : 4000;
    },
    refetchIntervalInBackground: false,
  });
  const chat = query.data;
  useEffect(() => { if (chat) setOlder(previous => mergeChatMessages(previous, chat.messages)); }, [chat]);
  const messages = mergeChatMessages(older, chat?.messages ?? []);
  const latestMerchant = [...messages].reverse().find(m => m.sender !== "customer");
  useEffect(() => {
    if (!foreground || !focused || !latestMerchant || lastRead.current === latestMerchant.id) return;
    const messageId = latestMerchant.id;
    lastRead.current = messageId;
    void repo.read(orderId, messageId).catch(() => { if (lastRead.current === messageId) lastRead.current = null; });
  }, [foreground, focused, latestMerchant?.id, query.dataUpdatedAt, orderId]);
  const writable = !!chat && chatWritable(chat, channel) && !query.isError && foreground && focused;
  const send = useMutation({
    mutationFn: async (input: { text: string; id: string }) => repo.send(orderId, input.text, input.id),
    retry: false,
    onSuccess: (message, input) => {
      setOlder(previous => mergeChatMessages(previous, [message]));
      setDraft(previous => previous.trim() === input.text ? "" : previous);
      pendingInput.current = null; setError(null); nearBottom.current = true;
      void query.refetch();
    },
    onError: () => { setError("تعذر إرسال الرسالة، حاول تاني."); void query.refetch(); },
  });
  const history = useMutation({
    mutationFn: (before: string) => repo.get(orderId, before),
    onSuccess: page => { setOlder(previous => mergeChatMessages(page.messages, previous)); setCursor(page.nextCursor); setError(null); },
    onError: () => setError("تعذر تحميل الرسائل السابقة"),
  });
  function submit() {
    const text = draft.trim();
    if (!writable || send.isPending || !text || text.length > CHAT_MESSAGE_LIMIT) return;
    const input = pendingInput.current?.text === text ? pendingInput.current : { text, id: Crypto.randomUUID() };
    pendingInput.current = input; send.mutate(input);
  }
  const before = cursor === undefined ? chat?.nextCursor : cursor;
  const unavailable = query.error instanceof ApiError && [404, 501].includes(query.error.status);
  return <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
    <View style={{ paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.outlineVariant, gap: 4 }}>
      <NativeText nativeID="order-chat-original" style={{ color: colors.onSurface, fontSize: 16, fontWeight: "700" }}>{rider ? t("كابتن الطلب", "Order driver") : chat?.storeName ?? t("المتجر", "Store")}</NativeText>
      <Text style={{ color: colors.onSurfaceVariant }}>{`#${orderId.slice(-10)}`}</Text>
    </View>
    <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: "flex-end", padding: 16, gap: 14 }}
      onLayout={() => { if (nearBottom.current) scroll.current?.scrollToEnd({ animated: false }); }} keyboardShouldPersistTaps="handled"
      onScroll={event => { const { contentSize, contentOffset, layoutMeasurement } = event.nativeEvent; nearBottom.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 100; }} scrollEventThrottle={100}
      onContentSizeChange={() => { if (nearBottom.current) scroll.current?.scrollToEnd({ animated: true }); }}>
      {query.isPending && <ActivityIndicator accessibilityLabel={t("محادثة الطلب", "Order conversation")} />}
      {chat?.notes ? <View style={{ borderStartWidth: 3, borderColor: colors.secondary, padding: 12, backgroundColor: colors.surfaceVariant, gap: 6 }}>
        <Text style={{ fontWeight: "700" }}>ملاحظات الطلب</Text>
        <NativeText nativeID="order-chat-original" selectable style={{ color: colors.onSurface, lineHeight: 22 }}>{chat.notes}</NativeText>
      </View> : null}
      {before && <Button mode="text" loading={history.isPending} disabled={history.isPending} onPress={() => { nearBottom.current = false; history.mutate(before); }}>الرسائل السابقة</Button>}
      {query.isError && <View style={{ gap: 10 }}>
        <Text style={{ color: colors.error }}>{unavailable ? "المحادثة غير متاحة حاليًا، طلبك مستمر بشكل طبيعي." : "تعذر تحميل المحادثة"}</Text>
        <Button mode="outlined" onPress={() => query.refetch()}>إعادة المحاولة</Button>
      </View>}
      {chat && !messages.length && <Text style={{ textAlign: "center", color: colors.onSurfaceVariant, paddingVertical: 32 }}>لا توجد رسائل بعد</Text>}
      {messages.map(message => <View key={message.id} style={{ alignSelf: message.sender === "customer" ? "flex-end" : "flex-start", maxWidth: "88%", padding: 12, gap: 6, borderRadius: 8, backgroundColor: message.sender === "customer" ? colors.primaryContainer : colors.surfaceVariant }}>
        <NativeText nativeID="order-chat-original" selectable style={{ color: message.sender === "customer" ? colors.onPrimaryContainer : colors.onSurfaceVariant, lineHeight: 23, fontSize: 15 }}>{message.text}</NativeText>
        <Text style={{ fontSize: 11, color: colors.onSurfaceVariant }}>{new Date(message.createdAt).toLocaleString(language === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</Text>
        {message.sender === "customer" && <Text style={{ fontSize: 11, color: colors.onSurfaceVariant }}>{message.readAt ? "تمت القراءة" : "تم الإرسال"}</Text>}
      </View>)}
    </ScrollView>
    {error && <Text style={{ paddingHorizontal: 16, paddingBottom: 8, color: colors.error }} accessibilityRole="alert">{error}</Text>}
    {chat && !chatWritable(chat, channel) && <Text style={{ padding: 16, color: colors.onSurfaceVariant }}>{rider ? (canWriteRiderChat(chat.orderStatus) ? "المحادثة للقراءة فقط" : ["delivered", "cancelled"].includes(chat.orderStatus) ? "المحادثة للقراءة فقط" : "المحادثة هتتفتح أول ما كابتن يستلم طلبك") : chat.receivedByStore ? "المحادثة للقراءة فقط" : "في انتظار وصول الطلب للمتجر"}</Text>}
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 12, borderTopWidth: 1, borderColor: colors.outlineVariant, backgroundColor: colors.surface }}>
      <TextInput mode="outlined" multiline value={draft} onChangeText={setDraft} placeholder={rider ? t("اكتب رسالتك للكابتن", "Write your message to the driver") : t("اكتب رسالتك للمتجر", "Write your message to the store")} maxLength={CHAT_MESSAGE_LIMIT} disabled={!writable || send.isPending} style={{ flex: 1, maxHeight: 128 }} />
      <IconButton icon="send" mode="contained" accessibilityLabel={t("إرسال الرسالة", "Send message")} disabled={!writable || !draft.trim() || send.isPending} loading={send.isPending} onPress={submit} />
    </View>
  </KeyboardAvoidingView>;
}