import crypto from "crypto";
import { cookies } from "next/headers";

export const PORTAL_SESSION_COOKIE = "mbk_admin_portal_session";
const SESSION_VALUE = "maa-beta-admin-portal-authorized";

export function getKitchenApiUrl(): string {
  return (process.env.KITCHEN_API_URL || "http://localhost:3000").replace(
    /\/+$/,
    ""
  );
}

export function getAdminApiKey(): string {
  return (process.env.ADMIN_API_KEY || "mbk-admin-secret-2026").trim();
}

function getSessionSecret(): string {
  return (
    process.env.ADMIN_SESSION_SECRET || "mbk-portal-session-2026"
  ).trim();
}

export function createPortalSessionToken(): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(SESSION_VALUE)
    .digest("hex");
}

export async function isPortalAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(PORTAL_SESSION_COOKIE)?.value;
  if (!token) return false;

  const expected = createPortalSessionToken();
  if (token.length !== expected.length) return false;

  try {
    return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
  } catch {
    return false;
  }
}

export async function fetchKitchenApi(
  apiPath: string,
  init: RequestInit = {}
): Promise<Response> {
  const baseUrl = getKitchenApiUrl();
  const normalized = apiPath.startsWith("/") ? apiPath : `/${apiPath}`;
  const headers = new Headers(init.headers);
  headers.set("x-admin-api-key", getAdminApiKey());

  return fetch(`${baseUrl}${normalized}`, {
    ...init,
    headers,
    cache: "no-store",
  });
}
