import { api } from "./api";
import type { User } from "./types";

/** Saves the mobile number on the signed-in account (same `/auth/me` profile endpoint as the profile screen). */
export function updateMyPhone(phone: string) {
  return api<User>("/auth/me", { method: "PATCH", body: JSON.stringify({ phone }) });
}
