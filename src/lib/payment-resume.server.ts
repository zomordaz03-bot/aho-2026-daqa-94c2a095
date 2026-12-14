import { isHostedEasyKashUrl } from "../../shared/hosted-payment";

// Cash vouchers are requested with 24 hours' validity. A stored link does not
// imply the provider has not taken the charge when its callback is delayed.
export function resumableHostedUrl(row: {
  status: string;
  created_at: string;
  provider_reference: string | null;
  metadata: Record<string, unknown> | null;
}, providerSingleUseVerified: boolean, now = Date.now()): string | null {
  const created = Date.parse(row.created_at);
  const link = row.metadata?.["checkoutUrl"];
  const age = now - created;
  return providerSingleUseVerified && row.status === "pending" && row.provider_reference &&
    Number.isFinite(created) && age >= 0 && age < 24 * 60 * 60 * 1000 &&
    isHostedEasyKashUrl(link) ? link : null;
}
