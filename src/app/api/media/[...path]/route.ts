import { NextResponse } from "next/server";
import { getKitchenApiUrl } from "@/lib/admin-session";

export async function GET(
  _req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await context.params;
  if (!segments || segments.length === 0) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const joined = segments.join("/");
  const isAllowed =
    joined.startsWith("images/") || joined.startsWith("api/uploads/");

  if (!isAllowed || joined.includes("..")) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  try {
    const upstream = await fetch(`${getKitchenApiUrl()}/${joined}`, {
      cache: "no-store",
    });

    if (!upstream.ok) {
      return new NextResponse("Not Found", { status: upstream.status });
    }

    const bytes = await upstream.arrayBuffer();
    const contentType =
      upstream.headers.get("content-type") || "application/octet-stream";

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=60",
      },
    });
  } catch {
    return new NextResponse("Media upstream unavailable", { status: 502 });
  }
}
