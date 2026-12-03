/**
 * Shopify ADMIN API client — orders + fulfillment.
 *
 * Separate from the public Storefront client (shopify.ts): reading
 * orders requires a private Admin API token with the `read_orders`
 * scope. Create one in: Shopify Admin → Settings → Apps and sales
 * channels → Develop apps → (the Lumanai headless app) → Configuration →
 * Admin API integration → enable `read_orders` → Install → reveal the
 * Admin API access token → paste into .env.local as SHOPIFY_ADMIN_TOKEN.
 *
 * Until the token exists everything here degrades gracefully — the
 * Command Center shows setup instructions instead of orders.
 */

const API_VERSION = "2026-01";

export function shopifyAdminConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN &&
      (process.env.SHOPIFY_ADMIN_TOKEN ||
        (process.env.SHOPIFY_ADMIN_CLIENT_ID &&
          process.env.SHOPIFY_ADMIN_CLIENT_SECRET)),
  );
}

/**
 * Apps made in Shopify's Dev Dashboard (the only kind you can create
 * since 2026) don't hand out a permanent token. Instead the server
 * trades the app's client ID and secret for a token that lasts 24
 * hours ("client credentials grant"). We keep it in memory and fetch a
 * fresh one an hour before it runs out. An old admin-made token in
 * SHOPIFY_ADMIN_TOKEN still wins if it's set.
 */
let grantToken: { value: string; expiresAt: number } | null = null;

async function adminToken(domain: string): Promise<string> {
  const fixed = process.env.SHOPIFY_ADMIN_TOKEN;
  if (fixed) return fixed;
  if (grantToken && grantToken.expiresAt > Date.now() + 60 * 60 * 1000) {
    return grantToken.value;
  }
  const res = await fetch(`https://${domain}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: process.env.SHOPIFY_ADMIN_CLIENT_ID ?? "",
      client_secret: process.env.SHOPIFY_ADMIN_CLIENT_SECRET ?? "",
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Shopify token request failed: ${res.status}`);
  const { access_token, expires_in } = (await res.json()) as {
    access_token: string;
    expires_in: number;
  };
  grantToken = { value: access_token, expiresAt: Date.now() + expires_in * 1000 };
  return access_token;
}

export type AdminOrder = {
  name: string; // "#1012"
  createdAt: string;
  financialStatus: string;
  fulfillmentStatus: string;
  total: string;
  customerName: string;
  email: string;
  phone: string;
  address: string;
  note: string;
  tags: string[];
  /** `handle` is absent on deleted products — match defensively. */
  items: { title: string; quantity: number; handle?: string }[];
};

type OrdersQueryResult = {
  orders: {
    edges: {
      node: {
        name: string;
        createdAt: string;
        displayFinancialStatus: string | null;
        displayFulfillmentStatus: string | null;
        note: string | null;
        tags: string[];
        totalPriceSet: { shopMoney: { amount: string; currencyCode: string } };
        customer: {
          displayName: string | null;
          email: string | null;
          phone: string | null;
        } | null;
        shippingAddress: { address1: string | null; city: string | null } | null;
        lineItems: {
          edges: {
            node: {
              title: string;
              quantity: number;
              variant: { product: { handle: string } | null } | null;
            };
          }[];
        };
      };
    }[];
  };
};

async function adminFetch<T>(
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const domain = process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN;
  if (!domain || !shopifyAdminConfigured()) {
    throw new Error(
      "Shopify Admin API not configured — set SHOPIFY_ADMIN_CLIENT_ID and SHOPIFY_ADMIN_CLIENT_SECRET (Dev Dashboard app with read_orders), or SHOPIFY_ADMIN_TOKEN.",
    );
  }
  const res = await fetch(
    `https://${domain}/admin/api/${API_VERSION}/graphql.json`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": await adminToken(domain),
      },
      body: JSON.stringify({ query, variables }),
      cache: "no-store", // orders must always be current
    },
  );
  if (!res.ok) throw new Error(`Shopify Admin ${res.status}`);
  const json = (await res.json()) as { data: T; errors?: unknown };
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

export async function getRecentOrders(limit = 25): Promise<AdminOrder[]> {
  const data = await adminFetch<OrdersQueryResult>(
    /* GraphQL */ `
      query RecentOrders($first: Int!) {
        orders(first: $first, sortKey: CREATED_AT, reverse: true) {
          edges {
            node {
              name
              createdAt
              displayFinancialStatus
              displayFulfillmentStatus
              note
              tags
              totalPriceSet {
                shopMoney {
                  amount
                  currencyCode
                }
              }
              customer {
                displayName
                email
                phone
              }
              shippingAddress {
                address1
                city
              }
              lineItems(first: 20) {
                edges {
                  node {
                    title
                    quantity
                    variant {
                      product {
                        handle
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    `,
    { first: limit },
  );
  return data.orders.edges.map(({ node }) => ({
    name: node.name,
    createdAt: node.createdAt,
    financialStatus: node.displayFinancialStatus ?? "",
    fulfillmentStatus: node.displayFulfillmentStatus ?? "",
    total: `$${Number(node.totalPriceSet.shopMoney.amount).toFixed(2)}`,
    customerName: node.customer?.displayName ?? "",
    email: node.customer?.email ?? "",
    phone: node.customer?.phone ?? "",
    address: [node.shippingAddress?.address1, node.shippingAddress?.city]
      .filter(Boolean)
      .join(", "),
    note: node.note ?? "",
    tags: node.tags,
    items: node.lineItems.edges.map((e) => ({
      title: e.node.title,
      quantity: e.node.quantity,
      handle: e.node.variant?.product?.handle,
    })),
  }));
}

/* ── Fulfillment sheet export ──────────────────────────────── */

/** Exact column order of the Order Fulfillment sheet in Drive. */
const FULFILLMENT_COLUMNS = [
  "Order #",
  "Name",
  "Order",
  "Status",
  "Location",
  "Fulfillment Date",
  "Time",
  "Type",
  "Contacted",
  "G Refund",
  "Returned Growler?",
  "Notes",
  "Subscription",
  "Gate Code",
  "Order Date",
  "Contact Info",
] as const;

function csvCell(v: string): string {
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/**
 * Orders → CSV rows matching the Order Fulfillment sheet, ready to
 * import into the Drive sheet (File → Import → Append). Columns the
 * crew fills by hand (Contacted, Gate Code, …) ship blank.
 */
export function ordersToFulfillmentCsv(orders: AdminOrder[]): string {
  const rows = orders.map((o) => {
    const line = [
      o.name.replace(/^#/, ""),
      o.customerName,
      o.items.map((i) => `${i.quantity}x ${i.title}`).join(", "),
      o.fulfillmentStatus,
      o.address,
      "", // Fulfillment Date — set when scheduled
      "", // Time
      o.address ? "Delivery" : "Pickup",
      "", // Contacted
      "", // G Refund
      "", // Returned Growler?
      o.note,
      o.tags.some((t) => /subscription/i.test(t)) ? "Yes" : "",
      "", // Gate Code
      o.createdAt.slice(0, 10),
      [o.email, o.phone].filter(Boolean).join(" / "),
    ];
    return line.map(csvCell).join(",");
  });
  return [FULFILLMENT_COLUMNS.join(","), ...rows].join("\r\n");
}

/**
 * Recent purchases for the "Dylin from Las Vegas bought RUSH" popup —
 * the social proof the Qikify Sales Pop app showed on the old Shopify
 * theme (that app only works inside a Shopify theme, not on this site).
 * Built from real orders only, and only a first name and city leave
 * the server: no last names, emails, phones or street addresses.
 */
export type RecentSale = {
  firstName: string;
  city?: string;
  handle: string;
  title: string;
  createdAt: string;
};

// Private-event tickets and gift cards aren't products to show off.
const NOT_SOCIAL_PROOF = new Set(["kava-party-ticket", "lumanai-gift-card"]);

type SalesQueryResult = {
  orders: {
    edges: {
      node: {
        createdAt: string;
        shippingAddress: { firstName: string | null; city: string | null } | null;
        billingAddress: { firstName: string | null; city: string | null } | null;
        lineItems: {
          edges: {
            node: { title: string };
          }[];
        };
      };
    }[];
  };
};

/**
 * `handleForTitle` turns a line-item title into a product handle. The
 * route passes one built from the public catalog, so this app needs no
 * read_products permission; items it can't match are skipped.
 */
export async function getRecentSales(
  handleForTitle: (title: string) => string | undefined,
  limit = 12,
): Promise<RecentSale[]> {
  // Only needs read_orders: names come from the order's own addresses,
  // not the customer record (which would need read_customers too).
  const data = await adminFetch<SalesQueryResult>(
    /* GraphQL */ `
      query RecentSales {
        orders(first: 40, sortKey: CREATED_AT, reverse: true) {
          edges {
            node {
              createdAt
              shippingAddress { firstName city }
              billingAddress { firstName city }
              lineItems(first: 10) {
                edges { node { title } }
              }
            }
          }
        }
      }
    `,
  );
  const sales: RecentSale[] = [];
  for (const { node } of data.orders.edges) {
    const addr = node.shippingAddress?.firstName ? node.shippingAddress : node.billingAddress;
    const firstName = addr?.firstName?.trim().split(/\s+/)[0];
    if (!firstName) continue;
    let item: { title: string } | undefined;
    let handle: string | undefined;
    for (const { node: li } of node.lineItems.edges) {
      const h = handleForTitle(li.title);
      if (h && !NOT_SOCIAL_PROOF.has(h)) {
        item = li;
        handle = h;
        break;
      }
    }
    if (!item || !handle) continue;
    const city = (node.shippingAddress?.city ?? node.billingAddress?.city)?.trim();
    sales.push({
      firstName: firstName[0].toUpperCase() + firstName.slice(1).toLowerCase(),
      city: city || undefined,
      handle,
      title: item.title,
      createdAt: node.createdAt,
    });
    if (sales.length >= limit) break;
  }
  return sales;
}
