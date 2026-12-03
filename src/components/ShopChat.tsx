"use client";

import { ShopifyScripts } from "@shopify/hydrogen/react";
import type { ShopifyScriptsShop } from "@shopify/hydrogen";

/**
 * Shopify Inbox chat (the "Bula!" chat from the old theme), loaded
 * through Hydrogen's ShopifyScripts — the supported way to run Inbox on
 * a custom storefront. Only Shopify's script tags are used; Hydrogen's
 * cart and routing are not, so the site's own cart is unchanged.
 *
 * The tags have to be in the server-rendered HTML: script tags that
 * React adds later, in the browser, never run (an earlier version
 * delayed this and the chat didn't load). They're async/module
 * scripts, so they download in the background without holding up the
 * page. Analytics and WebMCP are off: only the chat is wanted.
 *
 * Needs, in Shopify admin → Inbox: the Inbox agent on, and Collect
 * customer details not set to "Require customers to sign-in".
 */
export default function ShopChat({ shop }: { shop: ShopifyScriptsShop }) {
  return (
    <>
      <ShopifyScripts
        shop={shop}
        inbox
        shopifyAnalytics={false}
        webMcp={false}
        analytics={{ channel: "headless" }}
      />
      <shopify-chat />
    </>
  );
}
