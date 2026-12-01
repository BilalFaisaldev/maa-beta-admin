import { NextResponse } from "next/server";
import {
  createPortalSessionToken,
  fetchKitchenApi,
  getKitchenApiUrl,
  isPortalAuthenticated,
  PORTAL_SESSION_COOKIE,
} from "@/lib/admin-session";

export async function GET() {
  const authenticated = await isPortalAuthenticated();
  const apiOrigin = getKitchenApiUrl();

  let backendOnline = false;
  let database = "unknown";

  try {
    const res = await fetchKitchenApi("/api/health");
    if (res.ok) {
      const data = (await res.json()) as {
        ok?: boolean;
        database?: string;
      };
      backendOnline = Boolean(data.ok);
      database = data.database ?? "unknown";
    }
  } catch {
    backendOnline = false;
  }

  return NextResponse.json({
    authenticated,
    backendOnline,
    database,
    apiOrigin,
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { pin?: string };
    const pin = String(body.pin ?? "").trim();

    if (!pin) {
      return NextResponse.json(
        { error: "Please enter the Admin PIN." },
        { status: 400 }
      );
    }

    let loginRes: Response;
    try {
      loginRes = await fetchKitchenApi("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
    } catch {
      return NextResponse.json(
        {
          error:
            "Cannot reach Maa Beta Kitchen Backend API. Make sure the customer backend server is running.",
        },
        { status: 502 }
      );
    }

    const payload = (await loginRes.json().catch(() => ({}))) as {
      authenticated?: boolean;
      error?: string;
    };

    if (!loginRes.ok || !payload.authenticated) {
      return NextResponse.json(
        { error: payload.error || "Invalid admin PIN. Please try again." },
        { status: 401 }
      );
    }

    const token = createPortalSessionToken();
    const res = NextResponse.json({ authenticated: true });
    res.cookies.set(PORTAL_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authenticated: false });
  res.cookies.set(PORTAL_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
