"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { artworkFor, shortName } from "@/lib/shop-display";

type Sale = {
  firstName: string;
  city?: string;
  handle: string;
  title: string;
  createdAt: string;
};

const FIRST_DELAY_MS = 15000; // after the signup popup's 8 s
const SHOW_MS = 6000;
const GAP_MS = 25000;
const MAX_PER_VISIT = 4;
const DISMISS_KEY = "lumanai-sales-pop-dismissed";

function ago(iso: string): string {
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} minute${mins === 1 ? "" : "s"} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  const weeks = Math.round(days / 7);
  return `${weeks} week${weeks === 1 ? "" : "s"} ago`;
}

/**
 * Recent-purchase toasts in the bottom-left corner, from real Shopify
 * orders (/api/recent-sales). Replaces the Qikify Sales Pop app, which
 * only runs on a Shopify theme. Off on the events site and admin, at
 * most four a visit, and a close button that silences it for the visit.
 */
export default function SalesPop() {
  const [sales, setSales] = useState<Sale[]>([]);
  const [index, setIndex] = useState(-1);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (window.location.hostname === "events.lumanai.com") return;
    if (window.location.pathname.startsWith("/admin")) return;
    try {
      if (sessionStorage.getItem(DISMISS_KEY)) return;
    } catch {}
    let cancelled = false;
    fetch("/api/recent-sales")
      .then((r) => r.json())
      .then((d: { sales?: Sale[] }) => {
        if (!cancelled && d.sales?.length) setSales(d.sales);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (sales.length === 0) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const shows = Math.min(MAX_PER_VISIT, sales.length);
    for (let i = 0; i < shows; i++) {
      const start = FIRST_DELAY_MS + i * (SHOW_MS + GAP_MS);
      timers.push(
        setTimeout(() => {
          setIndex(i);
          setVisible(true);
        }, start),
        setTimeout(() => setVisible(false), start + SHOW_MS),
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [sales]);

  if (index < 0 || !sales[index]) return null;
  const sale = sales[index];
  const art = artworkFor(sale.handle);
  const name = shortName(sale.handle, sale.title);

  function dismiss() {
    setVisible(false);
    setSales([]);
    try {
      sessionStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-4 left-4 z-40 w-[min(22rem,calc(100vw-2rem))] transition-all duration-500 ${
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-4 opacity-0"
      }`}
    >
      <div className="relative flex items-center gap-3 rounded-2xl border border-shell/15 bg-abyss/95 p-3 pr-9 shadow-[0_12px_30px_rgba(0,0,0,0.45)] backdrop-blur">
        <Link href={`/products/${sale.handle}`} className="flex min-w-0 items-center gap-3">
          {art && (
            <span className="relative block h-14 w-12 shrink-0">
              <Image src={art} alt="" fill sizes="48px" className="object-contain" />
            </span>
          )}
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-shell">
              {sale.firstName}
              {sale.city ? ` from ${sale.city}` : ""}
            </span>
            <span className="block truncate text-sm text-shell/75">
              bought <span className="text-gold">{name}</span>
            </span>
            <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-shell/45">
              {ago(sale.createdAt)}
            </span>
          </span>
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Close"
          className="absolute right-2 top-2 rounded-full p-1 text-shell/50 hover:text-shell"
        >
          ×
        </button>
      </div>
    </div>
  );
}
