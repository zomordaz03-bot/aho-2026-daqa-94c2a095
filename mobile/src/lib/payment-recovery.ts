import { AppState } from "react-native";
import { onlineManager, type QueryClient } from "@tanstack/react-query";
import { auth } from "./api";
import { fetchPendingPayments, settlePayment } from "./easykash";
import { accountGeneration, onAccountChange } from "./storage";

export function startPaymentRecovery(client: QueryClient) {
  let busy = false;
  let stopped = false;
  const check = async () => {
    if (busy || stopped || !auth.isAuthenticated || !onlineManager.isOnline() ||
        AppState.currentState !== "active") return;
    busy = true;
    const owner = accountGeneration();
    try {
      const items = await fetchPendingPayments();
      let changed = false;
      for (const item of Array.isArray(items) ? items : []) {
        if (stopped || owner !== accountGeneration() || AppState.currentState !== "active") break;
        if (item?.status !== "paid" || typeof item.reference !== "string") continue;
        const receipt = await settlePayment(item.reference).catch(() => null);
        if (receipt?.reference === item.reference && receipt.status === "claimed" && receipt.settled === true) changed = true;
      }
      if (changed && !stopped && owner === accountGeneration()) {
        for (const key of ["wallet", "wallet-txs", "orders", "order", "plus"]) void client.invalidateQueries({ queryKey: [key] });
      }
    } catch {
      // Revisit on foreground/reconnect; never generate a replacement charge.
    } finally { busy = false; }
  };
  void check();
  const app = AppState.addEventListener("change", state => { if (state === "active") void check(); });
  const net = onlineManager.subscribe(online => { if (online) void check(); });
  const account = onAccountChange(() => { void check(); });
  const session = auth.subscribe(() => { void check(); });
  const timer = setInterval(check, 30_000);
  return () => { stopped = true; app.remove(); net(); account(); session(); clearInterval(timer); };
}
