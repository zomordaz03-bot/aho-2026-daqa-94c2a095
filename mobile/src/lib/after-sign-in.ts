import { api } from "./api";
import { storage } from "./storage";

/**
 * Where a Google/Apple sign-in lands. A social-only account first adds its
 * mobile number, then (once, skippable) a password, so the customer can still
 * sign in from any phone — even one without their Apple or Google account.
 */
export type AfterSocial = "complete-phone" | "set-password" | "home";

const SKIP_KEY = "auth.setPasswordSkipped.v1";

export function setPasswordSkipped(): boolean {
  return storage.getBoolean(SKIP_KEY) === true;
}

export function skipSetPassword() {
  storage.set(SKIP_KEY, true);
}

export function nextAfterSocial(result: { needsPhone: boolean; needsPassword: boolean }, skipped: boolean): AfterSocial {
  if (result.needsPhone) return "complete-phone";
  if (result.needsPassword && !skipped) return "set-password";
  return "home";
}

type Router = { replace: (to: never) => void; push: (to: never) => void };

/** Same landing for every social path (login screen and the Apple return screen). */
export function routeAfterSocial(router: Router, result: { needsPhone: boolean; needsPassword: boolean }, target?: string | null) {
  const next = nextAfterSocial(result, setPasswordSkipped());
  if (next === "home") {
    router.replace("/(tabs)/home" as never);
    if (target && !target.startsWith("/(tabs)/home")) router.push(target as never);
    return;
  }
  const params: Record<string, string> = {};
  if (target) params.redirect = target;
  if (next === "complete-phone" && result.needsPassword && !setPasswordSkipped()) params.then = "set-password";
  router.replace({ pathname: `/${next}`, params } as never);
}

/** Adds a first password to a Google/Apple-only account (U78). */
export function setFirstPassword(newPassword: string) {
  return api("/auth/set-password", { method: "POST", retry: false, body: JSON.stringify({ newPassword }) });
}
