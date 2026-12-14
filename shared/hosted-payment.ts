export function isHostedEasyKashUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const u = new URL(value);
    return u.protocol === "https:" && !u.username && !u.password && !u.port &&
      ["easykash.net", "www.easykash.net"].includes(u.hostname) &&
      /^\/DirectPayV1\/[A-Za-z0-9_-]+\/?$/i.test(u.pathname);
  } catch { return false; }
}

export type HostedPaymentStatus = {
  reference: string;
  purpose: string;
  status: string;
  resumeUrl?: unknown;
  metadata?: Record<string, unknown>;
};

export function matchingResumeUrl(
  intent: HostedPaymentStatus,
  expected: { reference: string; purpose?: string; orderId?: string },
): string | null {
  return intent.reference === expected.reference && intent.status === "pending" &&
    (!expected.purpose || intent.purpose === expected.purpose) &&
    (!expected.orderId || intent.metadata?.["orderId"] === expected.orderId) &&
    isHostedEasyKashUrl(intent.resumeUrl) ? intent.resumeUrl : null;
}
