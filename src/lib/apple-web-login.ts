// "Continue with Apple" on the website (U78): Apple's JS popup, then the AHO backend verifies
// the signed token and issues the normal session. No secret here — the Services ID is public.
import { api, ApiError, setAuthTokens } from "./api";
import { APPLE_WEB_REDIRECT_URI, APPLE_WEB_SERVICES_ID, appleWebEnabled, looksLikeIdToken } from "../../shared/apple-web-auth";

const SDK = "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js";

type AppleSignInResponse = {
  authorization?: { id_token?: string; code?: string; state?: string };
  user?: { name?: { firstName?: string; lastName?: string } };
};
type AppleIdGlobal = {
  auth: {
    init: (o: Record<string, unknown>) => void;
    signIn: () => Promise<AppleSignInResponse>;
  };
};

export class AppleWebCancelled extends Error {}

export const appleWebLoginAvailable = () => appleWebEnabled();

let sdk: Promise<AppleIdGlobal> | null = null;
function loadSdk(): Promise<AppleIdGlobal> {
  const w = window as unknown as { AppleID?: AppleIdGlobal };
  if (w.AppleID) return Promise.resolve(w.AppleID);
  sdk ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SDK;
    s.async = true;
    s.onload = () => (w.AppleID ? resolve(w.AppleID) : reject(new Error("sdk")));
    s.onerror = () => {
      sdk = null;
      reject(new Error("sdk"));
    };
    document.head.appendChild(s);
  });
  return sdk;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

async function sha256Hex(text: string) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
}

const ERRORS: Record<string, string> = {
  ACCOUNT_EXISTS_LOGIN_REQUIRED: "عندك حساب بنفس الإيميل. ادخل بالإيميل وكلمة المرور الأول.",
  OAUTH_TOKEN_INVALID: "تعذر التأكد من حسابك. حاول تاني.",
  ACCOUNT_DISABLED: "الحساب ده متوقف. كلّم الدعم.",
  ROLE_MISMATCH: "الحساب ده مش حساب عميل.",
};

/** Opens Apple's popup, exchanges the proof with AHO and stores the session. */
export async function appleWebLogin(): Promise<{ needsPhone: boolean }> {
  if (!appleWebEnabled()) throw new Error("الدخول بـ Apple لسه مش متاح.");
  const AppleID = await loadSdk().catch(() => {
    throw new Error("تعذر فتح صفحة Apple. حاول تاني.");
  });
  const nonce = hex(crypto.getRandomValues(new Uint8Array(32)));
  const state = `web.${hex(crypto.getRandomValues(new Uint8Array(16)))}`;
  AppleID.auth.init({
    clientId: APPLE_WEB_SERVICES_ID,
    scope: "name email",
    redirectURI: APPLE_WEB_REDIRECT_URI,
    state,
    nonce: await sha256Hex(nonce),
    usePopup: true,
  });
  let res: AppleSignInResponse;
  try {
    res = await AppleID.auth.signIn();
  } catch (e) {
    const code = (e as { error?: string })?.error;
    if (code === "popup_closed_by_user" || code === "user_cancelled_authorize") throw new AppleWebCancelled();
    throw new Error("تعذر الدخول بـ Apple. حاول تاني.");
  }
  const idToken = res.authorization?.id_token;
  if (res.authorization?.state !== state || !looksLikeIdToken(idToken)) throw new Error("تعذر الدخول بـ Apple. حاول تاني.");
  const fullName = [res.user?.name?.firstName, res.user?.name?.lastName].map((p) => (p ?? "").trim()).filter(Boolean).join(" ") || undefined;

  let session: { accessToken?: string; refreshToken?: string; tokens?: { accessToken?: string; refreshToken?: string }; needsPhone?: boolean; user?: { phone?: string | null } };
  try {
    session = await api("/auth/oauth/apple", {
      method: "POST",
      body: JSON.stringify({ identityToken: idToken, nonce, fullName, flow: "web", app: "customer", client: "web" }),
    });
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.reason && ERRORS[e.reason]) throw new Error(ERRORS[e.reason]);
      if (e.status === 404 || e.status === 501) throw new Error("الدخول بـ Apple لسه مش متاح.");
      if (e.status === 401 || e.status === 403) throw new Error("تعذر الدخول بـ Apple. حاول تاني.");
    }
    throw e;
  }
  const accessToken = session?.accessToken ?? session?.tokens?.accessToken;
  const refreshToken = session?.refreshToken ?? session?.tokens?.refreshToken;
  if (!accessToken) throw new Error("السيرفر مرجّعش بيانات الدخول — حاول تاني");
  setAuthTokens({ accessToken, refreshToken });
  const needsPhone = typeof session.needsPhone === "boolean" ? session.needsPhone : Boolean(session.user) && !session.user?.phone;
  return { needsPhone };
}
