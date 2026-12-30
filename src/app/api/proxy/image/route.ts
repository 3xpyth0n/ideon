import { NextRequest, NextResponse } from "next/server";
import { isSafeUrl } from "@lib/security-utils";
import { safeFetch } from "@lib/ssrf";

const IMAGE_TYPES: Record<string, string> = {
  "image/png": "image/png",
  "image/jpeg": "image/jpeg",
  "image/jpg": "image/jpeg",
  "image/gif": "image/gif",
  "image/webp": "image/webp",
  "image/avif": "image/avif",
};

// Browsers use the last type of a combined Content-Type, so only an exact match is safe
function resolveImageType(contentType: string | null): string | undefined {
  const essence = (contentType ?? "").split(";")[0].trim().toLowerCase();
  if (contentType?.includes(",") || !Object.hasOwn(IMAGE_TYPES, essence)) {
    return undefined;
  }
  return IMAGE_TYPES[essence];
}

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("url");

  if (!url) {
    return new NextResponse("Missing url parameter", { status: 400 });
  }

  try {
    const decodedUrl = decodeURIComponent(url);

    // SSRF Protection: Validate URL before fetching
    if (!isSafeUrl(decodedUrl)) {
      console.warn(`[SSRF Block] Blocked unsafe URL: ${decodedUrl}`);
      return new NextResponse("Forbidden: Unsafe URL", { status: 403 });
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000); // 5s timeout

    const response = await safeFetch(decodedUrl, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; IdeonBot/1.0; +https://theideon.com)",
      },
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      return new NextResponse(`Failed to fetch image: ${response.statusText}`, {
        status: response.status,
      });
    }

    const contentType = resolveImageType(response.headers.get("content-type"));

    if (!contentType) {
      await response.body?.cancel();
      return new NextResponse("Invalid content type", { status: 400 });
    }

    const blob = await response.blob();

    // Size limit check (10MB)
    if (blob.size > 10 * 1024 * 1024) {
      return new NextResponse("Image too large", { status: 413 });
    }

    const headers = new Headers();
    headers.set("Content-Type", contentType);
    headers.set("Cache-Control", "private, max-age=31536000, immutable");

    return new NextResponse(blob, {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error("Proxy error:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
