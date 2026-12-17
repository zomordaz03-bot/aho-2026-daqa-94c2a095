import { useCallback, useEffect, useState } from "react";
import { onlineManager, type QueryClient } from "@tanstack/react-query";
import { api, auth, ApiError } from "./api";
import { getJSON, setJSON, accountGeneration, accountOwner, onAccountChange } from "./storage";

/**
 * Offline action queue.
 *
 * Order cancellations are
 * persisted to MMKV when they can't reach the server. They render as
 * "معلّقة" in the UI and are flushed automatically the moment connectivity
 * comes back — each entry is retried until the server accepts it or rejects
 * it permanently (4xx).
 */

const QUEUE_KEY = "actions.queue.v1";
const MAX_ATTEMPTS = 5;

export type QueuedActionKind = "cancel-order";

export type QueuedAction = {
  id: string;
  kind: QueuedActionKind;
  /** Order the action belongs to — used to show pending state on its screen. */
  orderId: string;
  path: string;
  method: "POST" | "PUT" | "PATCH";
  body?: unknown;
  headers?: Record<string, string>;
  createdAt: number;
  attempts: number;
  lastError?: string;
  /** `failed` = server rejected it permanently; user has to retry manually. */
  status: "pending" | "failed";
};

type Listener = (list: QueuedAction[]) => void;
const listeners = new Set<Listener>();
onAccountChange(() => listeners.forEach((listener) => listener([])));

function read(): QueuedAction[] {
  const list = getJSON<QueuedAction[]>(QUEUE_KEY);
  // Old offline payment writes lack a verified gateway receipt: discard them.
  return Array.isArray(list) ? list.filter(a => a?.kind === "cancel-order") : [];
}

function write(list: QueuedAction[]) {
  setJSON(QUEUE_KEY, list);
  listeners.forEach((l) => l(list));
}

export function queuedActions(): QueuedAction[] {
  return read();
}

export function actionsForOrder(orderId: string): QueuedAction[] {
  return read().filter((a) => a.orderId === orderId);
}

export function pendingAction(orderId: string, kind: QueuedActionKind) {
  return read().find((a) => a.orderId === orderId && a.kind === kind) ?? null;
}

/** Adds an action to the queue (idempotent per order + kind). */
export function enqueueAction(
  input: Omit<QueuedAction, "id" | "createdAt" | "attempts" | "status">,
): QueuedAction {
  const list = read();
  const existing = list.find((a) => a.orderId === input.orderId && a.kind === input.kind);
  if (existing) {
    const revived = { ...existing, ...input, status: "pending" as const, lastError: undefined };
    write(list.map((a) => (a.id === existing.id ? revived : a)));
    return revived;
  }
  const action: QueuedAction = {
    ...input,
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
    attempts: 0,
    status: "pending",
  };
  if (action.kind === "cancel-order") action.headers = { "Idempotency-Key": `cancel-${action.orderId}` };
  write([...list, action]);
  return action;
}

export function removeAction(id: string) {
  write(read().filter((a) => a.id !== id));
}

export function retryAction(id: string, client?: QueryClient) {
  write(
    read().map((a) =>
      a.id === id ? { ...a, status: "pending", attempts: 0, lastError: undefined } : a,
    ),
  );
  if (onlineManager.isOnline()) void flushQueue(client);
}

let flushing = false;

/** Sends every pending action in order. Safe to call repeatedly. */
export async function flushQueue(client?: QueryClient): Promise<void> {
  if (flushing || !onlineManager.isOnline()) return;
  if (!authReady()) return;
  const generation = accountGeneration();
  flushing = true;
  try {
    let touchedOrder = false;
    for (const action of read().filter((a) => a.status === "pending")) {
      if (generation !== accountGeneration()) break;
      try {
        await api(action.path, {
          method: action.method,
          headers: action.headers ?? { "Idempotency-Key": `cancel-${action.orderId}` },
          ...(action.body ? { body: JSON.stringify(action.body) } : {}),
        });
        if (generation !== accountGeneration()) break;
        removeAction(action.id);
        touchedOrder = true;
      } catch (e) {
        if (generation !== accountGeneration()) break;
        const err = e as ApiError;
        const permanent = err?.status >= 400 && err?.status < 500 && err.status !== 429;
        const attempts = action.attempts + 1;
        write(
          read().map((a) =>
            a.id === action.id
              ? {
                  ...a,
                  attempts,
                  lastError: err?.message,
                  status: permanent || attempts >= MAX_ATTEMPTS ? "failed" : "pending",
                }
              : a,
          ),
        );
        // Network died mid-flush: stop and wait for the next reconnect.
        if (err?.status === 0) break;
      }
    }
    if (touchedOrder && client) {
      await client.invalidateQueries({ queryKey: ["order"] });
      await client.invalidateQueries({ queryKey: ["orders"] });
      await client.invalidateQueries({ queryKey: ["wallet"] });
    }
  } finally {
    flushing = false;
  }
}
function authReady() { return auth.isAuthenticated && accountOwner() !== "guest"; }

/** Flushes on reconnect. Call once from the root layout. */
export function startActionQueue(client: QueryClient) {
  const unsubscribe = onlineManager.subscribe((online) => {
    if (online) void flushQueue(client);
  });
  if (onlineManager.isOnline()) void flushQueue(client);
  return unsubscribe;
}

/** Reactive view of the queue (optionally scoped to one order). */
export function useQueuedActions(orderId?: string) {
  const filter = useCallback(
    (list: QueuedAction[]) => (orderId ? list.filter((a) => a.orderId === orderId) : list),
    [orderId],
  );
  const [items, setItems] = useState<QueuedAction[]>(() => filter(read()));

  useEffect(() => {
    setItems(filter(read()));
    const listener: Listener = (list) => setItems(filter(list));
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [filter]);

  return items;
}
