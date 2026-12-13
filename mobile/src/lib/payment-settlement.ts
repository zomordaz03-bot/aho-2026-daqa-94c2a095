export type PaymentPurpose = "order" | "wallet_topup" | "plus_subscription";
export type PaymentState = {
  reference: string;
  purpose: PaymentPurpose;
  status: "pending" | "paid" | "failed" | "claimed";
  settled?: boolean;
  resumeUrl?: string;
  amountPiasters: number;
  metadata?: Record<string, unknown>;
};

export async function checkPaymentSettlement(input: {
  reference: string;
  purpose: PaymentPurpose;
  orderId?: string;
  read: () => Promise<PaymentState>;
  settle: () => Promise<PaymentState>;
}): Promise<{ state: "waiting" | "failed" | "review" } | { state: "settled"; amountPiasters: number }> {
  const matching = (value: PaymentState) => value?.reference === input.reference &&
    value.purpose === input.purpose && (!input.orderId || value.metadata?.orderId === input.orderId);
  const interpret = (value: PaymentState) => {
    if (!matching(value)) return { state: "review" } as const;
    if (value.status === "claimed" && value.settled === true &&
        Number.isSafeInteger(value.amountPiasters) && value.amountPiasters > 0) {
      return { state: "settled", amountPiasters: value.amountPiasters } as const;
    }
    if (value.status === "claimed") return { state: "review" } as const;
    if (value.status === "failed") return { state: "failed" } as const;
    return { state: "waiting" } as const;
  };
  const current = await input.read();
  return matching(current) && current.status === "paid" ? interpret(await input.settle()) : interpret(current);
}
