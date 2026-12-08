"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

/**
 * Thin promo strip across the top of every shop page. The wording is
 * Ash's; the offer itself has to exist in Shopify (an automatic
 * free-shipping discount) or checkout won't honour it. Hidden on
 * events.lumanai.com, which is for booking the bar, not the shop.
 */
export const ANNOUNCEMENT = {
  text: "Free shipping on 2 or more pouches of RUSH",
  href: "/products/untitled-may21_11-42-27",
};

export default function AnnouncementBar() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (window.location.hostname === "events.lumanai.com") setHidden(true);
  }, []);
  if (hidden) return null;
  return (
    <Link
      href={ANNOUNCEMENT.href}
      className="block bg-gold px-4 py-2 text-center font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-abyss transition-opacity hover:opacity-90 sm:text-xs"
    >
      {ANNOUNCEMENT.text} <span aria-hidden>→</span>
    </Link>
  );
}
