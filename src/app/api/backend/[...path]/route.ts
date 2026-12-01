import { NextResponse } from "next/server";
import {
  fetchKitchenApi,
  isPortalAuthenticated,
} from "@/lib/admin-session";

const ALLOWED_ROOTS = new Set([
  "menu",
  "orders",
  "promos",
  "settings",
  "upload",
  "health",
]);

async function proxyRequest(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  if (!(await isPortalAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { path: segments } = await context.params;
  if (!segments || segments.length === 0 || !ALLOWED_ROOTS.has(segments[0])) {
    return NextResponse.json({ error: "Forbidden API route" }, { status: 403 });
  }

  const incomingUrl = new URL(req.url);
  const targetPath = `/api/${segments.map(encodeURIComponent).join("/")}${incomingUrl.search}`;

  const headers = new Headers();
  const contentType = req.headers.get("content-type");
  if (contentType) {
    headers.set("Content-Type", contentType);
  }

  let body: BodyInit | undefined;
  if (req.method !== "GET" && req.method !== "HEAD") {
    body = await req.arrayBuffer();
  }

  try {
    const upstream = await fetchKitchenApi(targetPath, {
      method: req.method,
      headers,
      body,
    });

    const responseBuffer = await upstream.arrayBuffer();
    const responseHeaders = new Headers();
    const upstreamType = upstream.headers.get("content-type");
    if (upstreamType) {
      responseHeaders.set("Content-Type", upstreamType);
    }

    return new NextResponse(responseBuffer, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return NextResponse.json(
      { error: "Failed to communicate with Maa Beta Kitchen Backend API." },
      { status: 502 }
    );
  }
}

export async function GET(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyRequest(req, context);
}

export async function POST(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyRequest(req, context);
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyRequest(req, context);
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  return proxyRequest(req, context);
}
