import { NextResponse } from "next/server";
import {
  getRecentSales,
  shopifyAdminConfigured,
} from "@/lib/integrations/shopify-admin";

// Cached at the edge for 10 minutes so every visitor doesn't hit the
// Shopify Admin API; the popup only needs to be roughly current.
export async function GET() {
  if (!shopifyAdminConfigured()) {
    return NextResponse.json({ sales: [] });
  }
  try {
    const sales = await getRecentSales();
    return NextResponse.json(
      { sales },
      { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" } },
    );
  } catch (err) {
    console.error("[recent-sales]", err);
    return NextResponse.json({ sales: [] });
  }
}
