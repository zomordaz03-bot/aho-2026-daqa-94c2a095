import { api } from "./api";
import { storage } from "./storage";

/**
 * Where a Google/Apple sign-in lands. A social-only account adds its mobile
 * number, then goes straight home. No password prompt after sign-in (owner
 * decision): the customer can add one later from Settings, or with
 * "forgot password".
 */
export type AfterSocial = "complete-phone" | "home";

const SKIP_KEY = "auth.setPasswordSkipped.v1";

export function setPasswordSkipped(): boolean {
  return storage.getBoolean(SKIP_KEY) === true;
}

export function skipSetPassword() {
  storage.set(SKIP_KEY, true);
}

export function nextAfterSocial(result: { needsPhone: boolean; needsPassword: boolean }, _skipped?: boolean): AfterSocial {
  return result.needsPhone ? "complete-phone" : "home";
}

type Router = { replace: (to: never) => void; push: (to: never) => void };

/** Same landing for every social path (login screen and the Apple return screen). */
export function routeAfterSocial(router: Router, result: { needsPhone: boolean; needsPassword: boolean }, target?: string | null) {
  const next = nextAfterSocial(result);
  if (next === "home") {
    router.replace("/(tabs)/home" as never);
    if (target && !target.startsWith("/(tabs)/home")) router.push(target as never);
    return;
  }
  const params: Record<string, string> = {};
  if (target) params.redirect = target;
  router.replace({ pathname: `/${next}`, params } as never);
}

/** Adds a first password to a Google/Apple-only account (U78). */
export function setFirstPassword(newPassword: string) {
  return api("/auth/set-password", { method: "POST", retry: false, body: JSON.stringify({ newPassword }) });
}
