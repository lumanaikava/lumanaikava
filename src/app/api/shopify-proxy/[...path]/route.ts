import type { NextRequest } from "next/server";

/**
 * Stand-in for Hydrogen's /__shopify/* proxy (next.config.ts rewrites
 * /__shopify/:path+ here). Shopify's Inbox chat calls routes like
 * /__shopify/agent/buyer-claims on the site's own origin; Hydrogen
 * forwards them to the store and adds Sec-Shopify-Storefront-Origin so
 * Shopify knows which website the shopper is on — that's what lets the
 * chat window open on lumanai.com instead of only on myshopify.com.
 * Mirrors Hydrogen 2026.10's proxy: same headers in, redirects passed
 * back to the browser untouched.
 */
const DENY = [
  "cf-connecting-ip",
  "connection",
  "content-length",
  "forwarded",
  "host",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-real-ip",
];

async function proxy(
  req: NextRequest,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const domain = process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN;
  if (!domain) return new Response("Not configured", { status: 404 });
  const { path } = await params;
  const upstream = new URL(`/${path.join("/")}${req.nextUrl.search}`, `https://${domain}`);

  const headers = new Headers(req.headers);
  for (const h of DENY) headers.delete(h);
  for (const h of [...headers.keys()]) if (h.startsWith("x-vercel")) headers.delete(h);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (host) headers.set("Sec-Shopify-Storefront-Origin", `https://${host}`);
  headers.set("X-SDK-Variant", "hydrogen");
  headers.set("X-SDK-Variant-Source", "kit");

  const hasBody = !["GET", "HEAD"].includes(req.method);
  const res = await fetch(upstream, {
    method: req.method,
    headers,
    body: hasBody ? req.body : undefined,
    redirect: "manual",
    cache: "no-store",
    ...(hasBody ? { duplex: "half" } : {}),
  } as RequestInit);

  const out = new Headers(res.headers);
  out.delete("content-encoding");
  out.delete("content-length");
  out.delete("transfer-encoding");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const DELETE = proxy;
export const HEAD = proxy;
