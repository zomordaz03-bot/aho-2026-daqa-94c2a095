import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2, MessageSquare, Send, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { orderChatRepo, chatWritable, canWriteOrderChat, CHAT_MESSAGE_LIMIT, mergeChatMessages, type ChatMessage } from "@/lib/order-chat";

export function OrderChat({ orderId }: { orderId: string }) {
  const [draft, setDraft] = useState("");
  const [older, setOlder] = useState<ChatMessage[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [visible, setVisible] = useState(true);
  const scroll = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const pendingInput = useRef<{ text: string; id: string } | null>(null);
  const lastRead = useRef<string | null>(null);
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === "visible");
    update(); document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);
  const query = useQuery({
    queryKey: ["order-chat", orderId], queryFn: () => orderChatRepo.get(orderId), enabled: visible,
    retry: false, staleTime: 0, gcTime: 0,
    refetchInterval: q => {
      if (!visible || (q.state.error instanceof ApiError && [401, 403, 404, 501].includes(q.state.error.status))) return false;
      const data = q.state.data;
      return data?.receivedByStore && !canWriteOrderChat(data.orderStatus, true) ? false : 4000;
    },
    refetchIntervalInBackground: false,
  });
  const chat = query.data;
  useEffect(() => { if (chat) setOlder(previous => mergeChatMessages(previous, chat.messages)); }, [chat]);
  const messages = mergeChatMessages(older, chat?.messages ?? []);
  const latestMerchant = [...messages].reverse().find(m => m.sender === "merchant");
  useEffect(() => {
    if (!visible || !latestMerchant || lastRead.current === latestMerchant.id) return;
    const id = latestMerchant.id; lastRead.current = id;
    void orderChatRepo.read(orderId, id).catch(() => { if (lastRead.current === id) lastRead.current = null; });
  }, [visible, latestMerchant?.id, query.dataUpdatedAt, orderId]);
  useEffect(() => { if (nearBottom.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight; }, [messages.length]);
  const send = useMutation({
    mutationFn: (input: { text: string; id: string }) => orderChatRepo.send(orderId, input.text, input.id), retry: false,
    onSuccess: (message, input) => {
      setOlder(previous => mergeChatMessages(previous, [message])); setDraft(previous => previous.trim() === input.text ? "" : previous);
      pendingInput.current = null; setError(null); nearBottom.current = true; void query.refetch();
    },
    onError: () => { setError("تعذر إرسال الرسالة، حاول تاني."); void query.refetch(); },
  });
  const history = useMutation({
    mutationFn: (before: string) => orderChatRepo.get(orderId, before),
    onSuccess: page => { setOlder(previous => mergeChatMessages(page.messages, previous)); setCursor(page.nextCursor); setError(null); },
    onError: () => setError("تعذر تحميل الرسائل السابقة"),
  });
  const writable = !!chat && chatWritable(chat) && !query.isError && visible;
  const before = cursor === undefined ? chat?.nextCursor : cursor;
  return <section className="mt-4 border-t border-border pt-4" aria-label="محادثة الطلب">
    <h3 className="flex items-center gap-2 font-bold text-primary"><MessageSquare className="size-5" />محادثة المتجر</h3>
    {chat && <p className="mt-1 text-sm text-muted-foreground">{chat.storeName} · #{orderId.slice(-10)}</p>}
    {chat?.notes && <div className="mt-3 border-s-4 border-brand-accent bg-muted p-3 text-sm"><strong>ملاحظات الطلب</strong><p className="mt-1 whitespace-pre-wrap break-words" dir="auto">{chat.notes}</p></div>}
    <div ref={scroll} className="my-3 max-h-96 min-h-32 overflow-y-auto" onScroll={event => { const element = event.currentTarget; nearBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80; }}>
      <div className="flex min-h-32 flex-col justify-end gap-3">
      {query.isPending && <Loader2 className="mx-auto my-8 size-6 animate-spin text-primary" />}
      {before && <Button variant="ghost" className="w-full" disabled={history.isPending} onClick={() => { nearBottom.current = false; history.mutate(before); }}>الرسائل السابقة</Button>}
      {query.isError && <div className="space-y-3 py-4 text-center"><p className="text-sm text-destructive" role="alert">{query.error instanceof ApiError && [404, 501].includes(query.error.status) ? "المحادثة غير متاحة حاليًا، طلبك مستمر بشكل طبيعي." : "تعذر تحميل المحادثة"}</p><Button variant="outline" onClick={() => query.refetch()}>إعادة المحاولة</Button></div>}
      {chat && !messages.length && <p className="py-8 text-center text-sm text-muted-foreground">لا توجد رسائل بعد</p>}
      {messages.map(message => <article key={message.id} className={`w-fit max-w-[88%] rounded-lg px-3 py-2 ${message.sender === "customer" ? "ms-auto bg-primary text-primary-foreground" : "me-auto bg-muted text-foreground"}`}>
        <p dir="auto" className="whitespace-pre-wrap break-words text-sm leading-6">{message.text}</p>
        <footer className="mt-1 flex items-center gap-2 text-xs opacity-80"><time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>{message.sender === "customer" && <span className="flex items-center gap-1">{message.readAt && <CheckCheck className="size-3" />}{message.readAt ? "تمت القراءة" : "تم الإرسال"}</span>}</footer>
      </article>)}
      </div>
    </div>
    {error && <p role="alert" className="mb-2 text-sm text-destructive">{error}</p>}
    {chat && !chatWritable(chat) && <p className="mb-3 text-sm text-muted-foreground">{chat.receivedByStore ? "المحادثة للقراءة فقط" : "في انتظار وصول الطلب للمتجر"}</p>}
    <form className="flex items-end gap-2" onSubmit={event => {
      event.preventDefault(); const text = draft.trim(); if (!writable || send.isPending || !text) return;
      const input = pendingInput.current?.text === text ? pendingInput.current : { text, id: crypto.randomUUID() };
      pendingInput.current = input; send.mutate(input);
    }}>
      <Textarea aria-label="اكتب رسالتك للمتجر" placeholder="اكتب رسالتك للمتجر" value={draft} onChange={event => setDraft(event.target.value)} maxLength={CHAT_MESSAGE_LIMIT} disabled={!writable || send.isPending} className="min-h-12 max-h-32 flex-1 resize-none" />
      <Button type="submit" size="icon" title="إرسال الرسالة" aria-label="إرسال الرسالة" disabled={!writable || !draft.trim() || send.isPending}>{send.isPending ? <Loader2 className="animate-spin" /> : <Send />}</Button>
    </form>
  </section>;
}