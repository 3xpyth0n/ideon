import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const safeFetch = vi.hoisted(() => vi.fn());
vi.mock("@lib/ssrf", () => ({ safeFetch }));

import { GET } from "./route";

const request = (url: string) =>
  new NextRequest(
    `http://localhost/api/proxy/image?url=${encodeURIComponent(url)}`,
  );

describe("GET /api/proxy/image", () => {
  beforeEach(() => {
    safeFetch.mockReset();
  });

  it("fetches through the SSRF guard", async () => {
    safeFetch.mockResolvedValue(
      new Response("png", { headers: { "content-type": "image/png" } }),
    );

    const response = await GET(request("https://example.com/a.png"));

    expect(response.status).toBe(200);
    expect(safeFetch).toHaveBeenCalledWith(
      "https://example.com/a.png",
      expect.anything(),
    );
  });

  it("rejects a non-HTTPS URL before fetching", async () => {
    const response = await GET(request("http://example.com/a.png"));

    expect(response.status).toBe(403);
    expect(safeFetch).not.toHaveBeenCalled();
  });

  it.each([
    ["image/png", "image/png"],
    ["IMAGE/PNG; charset=binary", "image/png"],
    ["image/jpg", "image/jpeg"],
    ["image/webp", "image/webp"],
  ])("serves %s as %s", async (remoteType, servedType) => {
    safeFetch.mockResolvedValue(
      new Response("image", { headers: { "content-type": remoteType } }),
    );

    const response = await GET(request("https://example.com/a"));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(servedType);
  });

  it.each([
    "image/png, text/html",
    "image/png, text/javascript",
    "image/png;x=1, text/html",
    "image/svg+xml",
    "text/html",
    "constructor",
    "",
  ])("rejects the remote type %j", async (remoteType) => {
    safeFetch.mockResolvedValue(
      new Response("<script></script>", {
        headers: { "content-type": remoteType },
      }),
    );

    const response = await GET(request("https://example.com/a"));

    expect(response.status).toBe(400);
  });

  it("does not let shared caches store the response", async () => {
    safeFetch.mockResolvedValue(
      new Response("png", { headers: { "content-type": "image/png" } }),
    );

    const response = await GET(request("https://example.com/a.png"));

    expect(response.headers.get("cache-control")).toContain("private");
  });
});
