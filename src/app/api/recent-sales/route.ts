import { NextResponse } from "next/server";
import { getCatalog } from "@/lib/catalog";
import {
  getRecentSales,
  shopifyAdminConfigured,
} from "@/lib/integrations/shopify-admin";

// Cached at the edge for 10 minutes so every visitor doesn't hit the
// Shopify Admin API; the popup only needs to be roughly current.
export async function GET() {
  if (!shopifyAdminConfigured()) {
    return NextResponse.json({ sales: [], status: "not-configured" });
  }
  try {
    const { items } = await getCatalog();
    const byTitle = new Map(
      items.map((p) => [p.name.trim().toLowerCase(), p.handle] as const),
    );
    const sales = await getRecentSales((t) => byTitle.get(t.trim().toLowerCase()));
    return NextResponse.json(
      { sales, status: "ok" },
      { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" } },
    );
  } catch (err) {
    console.error("[recent-sales]", err);
    return NextResponse.json({
      sales: [],
      status: "error",
      reason: String(err instanceof Error ? err.message : err).slice(0, 200),
    });
  }
}
