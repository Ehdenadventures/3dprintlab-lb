import "server-only";
import seed from "./seed.json";
import { db } from "./supabase";
import { cleanMaterials, cleanSizes, cleanVariants } from "./stock";
import { MAX_BANNER_PRODUCTS } from "./banner";
import { cleanHome, type HomeSettings } from "./home";
import { cleanSeo, type SeoText } from "./seo";
import type { WakilniCharge, BannerPick, BannerSettings, Category, SlideBackground, Order, OrderItem, OrderSource, OrderStatus, Post, Product } from "./types";

/*
 * All reads and writes go through this file.
 * With Supabase configured it uses the database; without it (local preview) it runs
 * on an in-memory copy of src/lib/seed.json so the site still works.
 */

type Demo = { categories: Category[]; products: Product[]; orders: Order[]; posts: Post[]; settings: Record<string, unknown> };
const g = globalThis as unknown as { __demo?: Demo };
function demo(): Demo {
  if (!g.__demo) {
    const categories: Category[] = seed.categories.map((c) => ({
      id: c.slug,
      slug: c.slug,
      name: c.name,
      description: c.description,
      parent_id: c.parent,
      sort: c.sort,
      active: c.active,
    }));
    const products: Product[] = seed.products.map((p) => ({
      id: p.slug,
      slug: p.slug,
      name: p.name,
      description: p.description,
      price: p.price,
      category_id: p.category,
      active: p.active,
      personalizable: p.personalizable,
      sort: p.sort,
      stock: null,
      variants: [],
      materials: [],
      sizes: [],
      media: [],
    }));
    g.__demo = { categories, products, orders: [], posts: [], settings: {} };
  }
  return g.__demo;
}

export const isDemo = () => db() === null;

const num = <T extends { price?: unknown; stock?: unknown; variants?: unknown; materials?: unknown; sizes?: unknown }>(r: T) => ({
  ...r,
  variants: cleanVariants(r.variants),
  materials: cleanMaterials(r.materials),
  sizes: cleanSizes(r.sizes),
  price: Number(r.price),
  stock: r.stock == null ? null : Number(r.stock),
});
const bySort = <T extends { sort: number; name: string }>(a: T, b: T) => a.sort - b.sort || a.name.localeCompare(b.name);

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/* ---------------- categories ---------------- */

export async function getCategories(opts: { includeHidden?: boolean } = {}): Promise<Category[]> {
  const s = db();
  let rows: Category[];
  if (!s) rows = [...demo().categories];
  else {
    const { data, error } = await s.from("categories").select("*");
    fail(error);
    rows = (data ?? []) as Category[];
  }
  return rows.filter((c) => opts.includeHidden || c.active).sort(bySort);
}

export async function getCategoryBySlug(slug: string) {
  return (await getCategories()).find((c) => c.slug === slug) ?? null;
}

export async function saveCategory(c: Omit<Category, "id"> & { id?: string }) {
  const s = db();
  if (!s) {
    const d = demo();
    const i = d.categories.findIndex((x) => x.id === c.id);
    if (i >= 0) d.categories[i] = { ...d.categories[i], ...c, id: d.categories[i].id };
    else d.categories.push({ ...c, id: c.slug });
    return;
  }
  const { id, ...rest } = c;
  const { error } = id ? await s.from("categories").update(rest).eq("id", id) : await s.from("categories").insert(rest);
  fail(error);
}

export async function deleteCategory(id: string) {
  const s = db();
  if (!s) {
    const d = demo();
    d.categories = d.categories.filter((c) => c.id !== id);
    d.categories.forEach((c) => c.parent_id === id && (c.parent_id = null));
    d.products.forEach((p) => p.category_id === id && (p.category_id = null));
    return;
  }
  const { error } = await s.from("categories").delete().eq("id", id);
  fail(error);
}

/* ---------------- products ---------------- */

export async function getProducts(opts: { includeHidden?: boolean } = {}): Promise<Product[]> {
  const s = db();
  let rows: Product[];
  if (!s) rows = demo().products.map((p) => ({ ...p }));
  else {
    const { data, error } = await s.from("products").select("*");
    fail(error);
    rows = (data ?? []).map(num) as Product[];
  }
  if (!opts.includeHidden) {
    const visible = new Set((await getCategories()).map((c) => c.id));
    rows = rows.filter((p) => p.active && (!p.category_id || visible.has(p.category_id)));
  }
  return rows.sort(bySort);
}

export async function getProductBySlug(slug: string, opts: { includeHidden?: boolean } = {}) {
  return (await getProducts(opts)).find((p) => p.slug === slug) ?? null;
}

export async function getProductById(id: string) {
  return (await getProducts({ includeHidden: true })).find((p) => p.id === id) ?? null;
}

export async function saveProduct(p: Omit<Product, "id"> & { id?: string }) {
  const s = db();
  if (!s) {
    const d = demo();
    const i = d.products.findIndex((x) => x.id === p.id);
    if (i >= 0) d.products[i] = { ...d.products[i], ...p, id: d.products[i].id };
    else d.products.push({ ...p, id: p.slug });
    return;
  }
  const { id, ...rest } = p;
  const write = (row: Partial<typeof rest>) => (id ? s.from("products").update(row).eq("id", id) : s.from("products").insert(row));
  let row: Partial<typeof rest> = rest;
  let { error } = await write(row);
  // Columns added by later SQL files: until that file is run, save without the column
  // (or say which file to run, if the product uses it).
  const later = [
    { col: "materials", file: "006_filament_types.sql", what: "filament types" },
    { col: "sizes", file: "009_sizes.sql", what: "sizes" },
  ] as const;
  for (let tries = 0; error && tries < later.length; tries++) {
    const hit = later.find((l) => new RegExp(`\\b${l.col}\\b`).test(error!.message) && /(does not exist|schema cache|column)/i.test(error!.message));
    if (!hit || !(hit.col in row)) break;
    if ((row[hit.col] as unknown[] | undefined)?.length)
      throw new Error(`The database needs a small update before you can add ${hit.what}: in Supabase open SQL Editor, paste supabase/migrations/${hit.file} and press Run. Then save again.`);
    const { [hit.col]: _skip, ...old } = row;
    void _skip;
    row = old;
    ({ error } = await write(row));
  }
  fail(error);
}

export async function deleteProduct(id: string) {
  const s = db();
  if (!s) {
    demo().products = demo().products.filter((p) => p.id !== id);
    return;
  }
  const { error } = await s.from("products").delete().eq("id", id);
  fail(error);
}

export { categoryTree } from "./home";

/* ---------------- stock ---------------- */

export class OutOfStockError extends Error {
  constructor(public productName: string, public left: number) {
    super(`Only ${left} left of "${productName}"`);
  }
}

type StockLine = Pick<OrderItem, "product_id" | "name" | "qty" | "colour">;
// If the stock SQL (supabase/migrations/002_stock.sql) hasn't been run yet, skip stock instead of blocking orders.
const missingFn = (e: { code?: string; message: string }) => e.code === "PGRST202" || /could not find the function/i.test(e.message);
// Lines typed in by hand (no product) have no stock to take or give back.
const isUuid = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
const stockPayload = (items: StockLine[]) => items.filter((i) => isUuid(i.product_id)).map(({ product_id, name, qty, colour }) => ({ product_id, name, qty, colour: colour ?? "" }));

/** Preview mode: where each order line's stock lives (the product, or one of its colours). */
function demoSlots(items: StockLine[]) {
  const need = new Map<string, StockLine>();
  for (const i of items) {
    const k = `${i.product_id}::${i.colour ?? ""}`;
    const cur = need.get(k);
    need.set(k, cur ? { ...cur, qty: cur.qty + i.qty } : { ...i });
  }
  const out: { label: string; qty: number; get: () => number | null; add: (n: number) => void }[] = [];
  for (const i of need.values()) {
    const p = demo().products.find((x) => x.id === i.product_id);
    if (!p) continue;
    const v = i.colour ? p.variants.find((x) => x.name === i.colour) : undefined;
    if (v) out.push({ label: `${p.name} (${v.name})`, qty: i.qty, get: () => v.stock, add: (n) => { if (v.stock !== null) v.stock += n; } });
    else out.push({ label: p.name, qty: i.qty, get: () => p.stock, add: (n) => { if (p.stock !== null) p.stock += n; } });
  }
  return out;
}

/** Takes stock for a whole order at once. Throws OutOfStockError (and changes nothing) if anything is short. */
export async function takeStock(items: StockLine[]) {
  const s = db();
  if (!s) {
    const slots = demoSlots(items);
    for (const x of slots) {
      const left = x.get();
      if (left !== null && left < x.qty) throw new OutOfStockError(x.label, left);
    }
    for (const x of slots) x.add(-x.qty);
    return;
  }
  const { error } = await s.rpc("take_stock", { p_items: stockPayload(items) });
  if (error && !missingFn(error)) {
    const m = /OUT_OF_STOCK\|(.*)\|(\d+)/.exec(error.message);
    if (m) throw new OutOfStockError(m[1], Number(m[2]));
    throw new Error(error.message);
  }
}

/** Puts stock back (cancelled order, or an order that failed to save). */
export async function returnStock(items: StockLine[]) {
  const s = db();
  if (!s) {
    for (const x of demoSlots(items)) x.add(x.qty);
    return;
  }
  const { error } = await s.rpc("return_stock", { p_items: stockPayload(items) });
  if (error && !missingFn(error)) fail(error);
}

/* ---------------- orders ---------------- */

export type NewOrder = Pick<Order, "customer_name" | "phone" | "city" | "address" | "notes"> & {
  items: OrderItem[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  /** Defaults to website. */
  source?: OrderSource;
  /** Defaults to new. */
  status?: OrderStatus;
};

// Before supabase/migrations/007_order_tracking.sql is run the orders table has no source column.
const missingSource = (e: { message: string } | null) => !!e && /source/i.test(e.message) && /column/i.test(e.message);

export async function createOrder(o: NewOrder): Promise<Order> {
  const s = db();
  if (!s) {
    const d = demo();
    const order: Order = {
      ...o,
      id: crypto.randomUUID(),
      number: d.orders.length + 1,
      currency: "USD",
      payment_method: "cash_on_delivery",
      status: o.status ?? "new",
      source: o.source ?? "website",
      delivery_status: "not_sent",
      delivery_ref: null,
      delivery_error: null,
      created_at: new Date().toISOString(),
    };
    d.orders.unshift(order);
    return order;
  }
  let { data, error } = await s.from("orders").insert(o).select("*").single();
  if (missingSource(error)) {
    // Keep the order; note where it came from until the SQL is run.
    const { source, ...rest } = o;
    const label = source && source !== "website" ? `[${source}] ` : "";
    ({ data, error } = await s.from("orders").insert({ ...rest, notes: label + rest.notes }).select("*").single());
  }
  fail(error);
  return normalizeOrder(data);
}

const normalizeOrder = (r: Record<string, unknown>) =>
  ({
    ...r,
    number: Number(r.number),
    subtotal: Number(r.subtotal),
    delivery_fee: Number(r.delivery_fee),
    total: Number(r.total),
    wakilni_fee: r.wakilni_fee === null || r.wakilni_fee === undefined ? null : Number(r.wakilni_fee),
    walletMissing: !("wakilni_paid_at" in r),
    source: (r.source as string) || "website",
    sourceMissing: !("source" in r),
  }) as Order & { sourceMissing?: boolean; walletMissing?: boolean };

export async function getOrders(): Promise<Order[]> {
  const s = db();
  if (!s) return [...demo().orders];
  const { data, error } = await s.from("orders").select("*").order("created_at", { ascending: false }).limit(500);
  fail(error);
  return (data ?? []).map(normalizeOrder);
}

export async function getOrder(id: string): Promise<Order | null> {
  const s = db();
  if (!s) return demo().orders.find((o) => o.id === id) ?? null;
  const { data, error } = await s.from("orders").select("*").eq("id", id).maybeSingle();
  fail(error);
  return data ? normalizeOrder(data) : null;
}

export async function updateOrder(
  id: string,
  patch: Partial<Pick<Order, "status" | "delivery_status" | "delivery_ref" | "delivery_error" | "items" | "courier" | "wakilni_fee" | "wakilni_paid_at" | "delivery_fee" | "total" | "subtotal" | "customer_name" | "phone" | "city" | "address" | "notes">>,
) {
  const s = db();
  if (!s) {
    const o = demo().orders.find((x) => x.id === id);
    if (o) Object.assign(o, patch);
    return;
  }
  const { error } = await s.from("orders").update(patch).eq("id", id);
  if (error && /orders_status_check/.test(error.message))
    throw new Error("The new order stages need supabase/migrations/007_order_tracking.sql. Run it once in Supabase > SQL Editor.");
  if (error && /(courier|wakilni_fee|wakilni_paid_at)/.test(error.message))
    throw new Error("The Wakilni wallet needs supabase/migrations/008_wakilni_wallet.sql. Run it once in Supabase > SQL Editor.");
  fail(error);
}

export async function deleteOrder(id: string) {
  const s = db();
  if (!s) {
    const d = demo();
    d.orders = d.orders.filter((o) => o.id !== id);
    return;
  }
  const { error } = await s.from("orders").delete().eq("id", id);
  fail(error);
}

/* ---------------- Instagram posts ---------------- */

const normalizePost = (r: Record<string, unknown>) =>
  ({
    ...r,
    number: Number(r.number),
    product_ids: Array.isArray(r.product_ids) ? (r.product_ids as unknown[]).map(String) : [],
  }) as Post;

export async function getPosts(opts: { includeHidden?: boolean } = {}): Promise<Post[]> {
  const s = db();
  let rows: Post[];
  if (!s) rows = demo().posts.map((p) => ({ ...p }));
  else {
    const { data, error } = await s.from("posts").select("*").order("created_at", { ascending: false }).limit(300);
    // Before the posts SQL is run the table doesn't exist yet; show no posts instead of an error.
    if (error && /posts/.test(error.message) && /(does not exist|schema cache)/i.test(error.message)) return [];
    fail(error);
    rows = (data ?? []).map(normalizePost);
  }
  const covers = await getPostCovers();
  for (const r of rows) if (covers[r.id]) r.cover = covers[r.id];
  rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
  // The order set in admin > Instagram posts. Posts not in it yet (new ones) go first, newest first.
  const order = await getPostOrder();
  if (order.length) {
    const at = (id: string) => order.indexOf(id);
    rows.sort((a, b) => {
      const ia = at(a.id), ib = at(b.id);
      if (ia < 0 || ib < 0) return ia < 0 && ib < 0 ? 0 : ia < 0 ? -1 : 1;
      return ia - ib;
    });
  }
  return opts.includeHidden ? rows : rows.filter((p) => p.active);
}

const cleanPostOrder = (raw: unknown): string[] =>
  Array.isArray(raw) ? [...new Set(raw.filter((x): x is string => typeof x === "string").map((x) => x.slice(0, 64)))].slice(0, 300) : [];

const getPostOrder = async () => cleanPostOrder(await getSetting("post_order"));

const isUrl = (v: unknown): v is string => typeof v === "string" && /^https?:\/\//.test(v) && v.length < 1000;

/** Cover pictures for video posts, by post id. Kept in settings so the posts table needs no new column. */
async function getPostCovers(): Promise<Record<string, string>> {
  const raw = await getSetting("post_covers");
  const out: Record<string, string> = {};
  if (raw && typeof raw === "object") for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (isUrl(v)) out[k.slice(0, 64)] = v;
  return out;
}

async function setPostCover(id: string, cover: string | undefined) {
  const covers = await getPostCovers();
  if (isUrl(cover)) covers[id] = cover;
  else if (covers[id]) delete covers[id];
  else return;
  await saveSetting("post_covers", covers);
}

/** Moves a post one place up (-1) or down (+1) on the /ig page. */
export async function movePost(id: string, dir: -1 | 1) {
  const ids = (await getPosts({ includeHidden: true })).map((p) => p.id);
  const i = ids.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await saveSetting("post_order", ids);
}

export async function getPostByNumber(n: number, opts: { includeHidden?: boolean } = {}) {
  return (await getPosts(opts)).find((p) => p.number === n) ?? null;
}

export async function getPostById(id: string) {
  return (await getPosts({ includeHidden: true })).find((p) => p.id === id) ?? null;
}

export type PostInput = Pick<Post, "title" | "caption" | "image" | "product_ids" | "active"> & { id?: string; cover?: string };

export async function savePost({ cover, ...p }: PostInput) {
  const s = db();
  if (!s) {
    const d = demo();
    const i = d.posts.findIndex((x) => x.id === p.id);
    const id = i >= 0 ? d.posts[i].id : crypto.randomUUID();
    if (i >= 0) d.posts[i] = { ...d.posts[i], ...p, id };
    else
      d.posts.push({
        ...p,
        id,
        number: d.posts.reduce((m, x) => Math.max(m, x.number), 0) + 1,
        created_at: new Date().toISOString(),
      });
    await setPostCover(id, cover);
    return;
  }
  const { id, ...rest } = p;
  let savedId = id;
  if (id) fail((await s.from("posts").update(rest).eq("id", id)).error);
  else {
    const { data, error } = await s.from("posts").insert(rest).select("id").single();
    fail(error);
    savedId = String(data?.id ?? "");
  }
  if (savedId) await setPostCover(savedId, cover);
}

export async function deletePost(id: string) {
  const s = db();
  if (!s) {
    demo().posts = demo().posts.filter((p) => p.id !== id);
    return;
  }
  const { error } = await s.from("posts").delete().eq("id", id);
  fail(error);
  await setPostCover(id, undefined);
}

/* ---------------- site settings ---------------- */

/** Shown until a banner is saved in admin > Banner: the 3D printing studio picture, faint behind every slide
 *  and fainter still behind the whole page. */
export const DEFAULT_BANNER: BannerSettings = { image: "/banner-studio.jpg", opacity: 20, x: 50, y: 50, all: true, slides: {}, page: 6, products: [] };

const pct = (v: unknown, d: number) => {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n) ? d : Math.max(0, Math.min(100, Math.round(n)));
};

function cleanSlideBg(raw: unknown): SlideBackground {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  // A web link, or a picture that ships with the site (e.g. /banner-studio.jpg).
  const image = typeof r.image === "string" && /^(https?:\/\/|\/[\w.-])/.test(r.image) ? r.image : "";
  return { image, opacity: pct(r.opacity, 20), x: pct(r.x, 50), y: pct(r.y, 50) };
}

export function cleanBanner(raw: unknown): BannerSettings {
  if (raw === undefined || raw === null) return { ...DEFAULT_BANNER };
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const slides: Record<string, SlideBackground> = {};
  if (r.slides && typeof r.slides === "object")
    for (const [k, v] of Object.entries(r.slides as Record<string, unknown>).slice(0, 50)) {
      const s = cleanSlideBg(v);
      if (s.image) slides[k.slice(0, 64)] = s;
    }
  const products: BannerPick[] = [];
  if (Array.isArray(r.products))
    for (const v of r.products as unknown[]) {
      const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
      const id = typeof o.id === "string" ? o.id.slice(0, 64) : "";
      if (!id || products.some((x) => x.id === id)) continue;
      const image = typeof o.image === "string" && /^(https?:\/\/|\/[\w.-])/.test(o.image) ? o.image : "";
      products.push({ id, image });
      if (products.length >= MAX_BANNER_PRODUCTS) break;
    }
  return { ...cleanSlideBg(r), all: !!r.all, slides, page: pct(r.page, DEFAULT_BANNER.page), products };
}


async function getSetting(key: string): Promise<unknown> {
  const s = db();
  if (!s) return demo().settings[key];
  const { data, error } = await s.from("settings").select("value").eq("key", key).maybeSingle();
  // Before supabase/migrations/005_settings.sql is run there is no settings table: use the defaults.
  if (error && /settings/.test(error.message) && /(does not exist|schema cache)/i.test(error.message)) return undefined;
  fail(error);
  return data?.value;
}

async function saveSetting(key: string, value: unknown) {
  const s = db();
  if (!s) {
    demo().settings[key] = value;
    return;
  }
  const { error } = await s.from("settings").upsert({ key, value, updated_at: new Date().toISOString() });
  if (error && /settings/.test(error.message) && /(does not exist|schema cache)/i.test(error.message))
    throw new Error("The database needs a small update first: in Supabase open SQL Editor, paste supabase/migrations/005_settings.sql and press Run. Then save again.");
  fail(error);
}

/* ---------------- Wakilni charges ---------------- */

const cleanCharges = (raw: unknown): WakilniCharge[] =>
  (Array.isArray(raw) ? raw : [])
    .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
    .map((c) => ({
      id: String(c.id ?? ""),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(c.date)) ? String(c.date) : new Date().toISOString().slice(0, 10),
      label: String(c.label ?? "").slice(0, 120),
      amount: Math.round((Number(c.amount) || 0) * 100) / 100,
      paid_at: c.paid_at ? String(c.paid_at) : null,
    }))
    .filter((c) => c.id);

export const getWakilniCharges = async () => cleanCharges(await getSetting("wakilni_charges"));
export const saveWakilniCharges = async (charges: WakilniCharge[]) => saveSetting("wakilni_charges", cleanCharges(charges).slice(-500));

export const getBanner = async () => cleanBanner(await getSetting("banner"));
export const saveBanner = (b: BannerSettings) => saveSetting("banner", cleanBanner(b));

export type { OrderStatus };

export const getHome = async () => cleanHome(await getSetting("home"));
export const saveHome = (h: HomeSettings) => saveSetting("home", cleanHome(h));

/** Google title and description typed in admin for each product (by product id). */
export const getSeo = async () => cleanSeo(await getSetting("seo"));
export const getProductSeo = async (id: string): Promise<SeoText | undefined> => (await getSeo()).products[id];

/** Saves one product's Google text; empty strings go back to the automatic text. */
export async function saveProductSeo(id: string, text: SeoText) {
  const seo = await getSeo();
  const title = text.title.trim();
  const description = text.description.trim();
  if (!title && !description) {
    if (!seo.products[id]) return;
    delete seo.products[id];
  } else seo.products[id] = { title, description };
  await saveSetting("seo", cleanSeo(seo));
}

/* ---------------- costs (admin only: kept in settings, never sent to the shop) ---------------- */

const cleanCosts = (raw: unknown) => {
  const out: Record<string, number> = {};
  if (raw && typeof raw === "object")
    for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 5000)) {
      const n = Number(v);
      if (Number.isFinite(n) && n >= 0) out[k.slice(0, 120)] = Math.round(n * 100) / 100;
    }
  return out;
};

/** Key of one size's cost in the product costs: product id + "::" + size name. */
export const sizeCostKey = (productId: string, size: string) => `${productId}::${size}`;

/** What one piece of each product costs you to make (by product id, and by sizeCostKey for each size). */
export const getProductCosts = async () => cleanCosts(await getSetting("product_costs"));
/** What a whole sale cost you, typed on the Sales page (by order id). Wins over the product costs. */
export const getOrderCosts = async () => cleanCosts(await getSetting("order_costs"));

async function setCost(key: "product_costs" | "order_costs", id: string, cost: number | null) {
  const all = cleanCosts(await getSetting(key));
  if (cost === null || !Number.isFinite(cost) || cost < 0) delete all[id];
  else all[id] = Math.round(cost * 100) / 100;
  await saveSetting(key, all);
}
export const saveProductCost = (id: string, cost: number | null) => setCost("product_costs", id, cost);

/** Replaces the cost of each size of a product (size name -> cost, null = not known). Sizes not listed lose their cost. */
export async function saveSizeCosts(id: string, costs: Record<string, number | null>) {
  const all = cleanCosts(await getSetting("product_costs"));
  const before = JSON.stringify(all);
  for (const k of Object.keys(all)) if (k.startsWith(`${id}::`)) delete all[k];
  for (const [size, cost] of Object.entries(costs))
    if (cost !== null && Number.isFinite(cost) && cost >= 0) all[sizeCostKey(id, size)] = Math.round(cost * 100) / 100;
  if (JSON.stringify(all) !== before) await saveSetting("product_costs", all);
}
export const saveOrderCost = (id: string, cost: number | null) => setCost("order_costs", id, cost);

/* ---------------- other delivery companies (admin only, kept in settings) ---------------- */

/** An order delivered by a company other than Wakilni: its name and what it charged you. */
export type OtherDelivery = { company: string; cost: number };

const cleanOther = (raw: unknown) => {
  const out: Record<string, OtherDelivery> = {};
  if (raw && typeof raw === "object")
    for (const [k, v] of Object.entries(raw as Record<string, unknown>).slice(0, 5000)) {
      const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
      const cost = Number(o.cost);
      out[k.slice(0, 64)] = {
        company: typeof o.company === "string" ? o.company.trim().slice(0, 60) : "",
        cost: Number.isFinite(cost) && cost >= 0 ? Math.round(cost * 100) / 100 : 0,
      };
    }
  return out;
};

/** Orders delivered by another company (by order id). Not in the list = delivered by you, or by Wakilni. */
export const getOtherDeliveries = async () => cleanOther(await getSetting("other_delivery"));

export async function saveOtherDelivery(id: string, d: OtherDelivery | null) {
  const all = cleanOther(await getSetting("other_delivery"));
  if (d) all[id] = d;
  else if (all[id]) delete all[id];
  else return;
  await saveSetting("other_delivery", cleanOther(all));
}
