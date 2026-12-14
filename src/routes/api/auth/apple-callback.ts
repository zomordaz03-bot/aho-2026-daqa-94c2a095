// Apple posts the Android sign-in result here (form_post), and this page hands it to the app.
// It never verifies or stores the token: the AHO backend does that (U78), and the token is
// bound to a nonce that only the phone that started the sign-in knows.
import { createFileRoute } from "@tanstack/react-router";
import { appleCallbackHtml, readAppleCallback } from "../../../../shared/apple-web-auth";

const headers = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

const text = (v: FormDataEntryValue | null | undefined) => (typeof v === "string" ? v : undefined);

export const Route = createFileRoute("/api/auth/apple-callback")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const form = await request.formData().catch(() => null);
        const result = readAppleCallback({
          state: text(form?.get("state")),
          id_token: text(form?.get("id_token")),
          user: text(form?.get("user")),
          error: text(form?.get("error")),
        });
        return new Response(appleCallbackHtml(result), { status: 200, headers });
      },
      GET: async () => new Response(appleCallbackHtml({ ok: false, error: "failed" }), { status: 405, headers }),
    },
  },
});
