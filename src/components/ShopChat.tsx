"use client";

import { ShopifyScripts } from "@shopify/hydrogen/react";
import type { ShopifyScriptsShop } from "@shopify/hydrogen";
import { useEffect, useState } from "react";

/**
 * Shopify Inbox chat (the "Bula!" chat from the old theme), loaded
 * through Hydrogen's ShopifyScripts — the supported way to run Inbox on
 * a custom storefront. Only Shopify's script tags are used; Hydrogen's
 * cart and routing are not, so the site's own cart is unchanged.
 *
 * To keep pages fast, nothing loads until the page has finished and
 * the browser is idle, so products and photos always come first and
 * the chat bubble appears a moment later. Analytics and WebMCP are off:
 * only the chat is wanted.
 *
 * Needs, in Shopify admin → Inbox: the Inbox agent on, and Collect
 * customer details not set to "Require customers to sign-in".
 */
export default function ShopChat({ shop }: { shop: ShopifyScriptsShop }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (window.location.pathname.startsWith("/admin")) return;
    const start = () => setReady(true);
    const idle = (cb: () => void) => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(cb, { timeout: 4000 });
      } else {
        setTimeout(cb, 2500);
      }
    };
    if (document.readyState === "complete") {
      idle(start);
      return;
    }
    const onLoad = () => idle(start);
    window.addEventListener("load", onLoad, { once: true });
    return () => window.removeEventListener("load", onLoad);
  }, []);

  if (!ready) return null;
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
