"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, login, logout } from "@/lib/auth";
import {
  deleteCategory, deletePost, movePost, deleteProduct, savePost, type PostInput, getOrder, deleteOrder, getProducts, OutOfStockError, returnStock, saveCategory, saveProduct, saveProductSeo, getProductBySlug,
  takeStock, updateOrder, getWakilniCharges, saveProductCost, saveSizeCosts, saveOrderCost, saveOtherDelivery, saveWakilniCharges, saveBanner, saveHome, createOrder, getProductById,
} from "@/lib/data";
import { db, MEDIA_BUCKET } from "@/lib/supabase";
import { cleanMaterials, cleanSizes, cleanVariants, unitPrice } from "@/lib/stock";
import { ORDER_SOURCES, ORDER_STATUSES, type Courier, type BannerSettings, type Media, type Material, type Size, type OrderItem, type OrderSource, type OrderStatus, type Variant } from "@/lib/types";
import { sendToWakilni } from "@/lib/wakilni";
import { byWakilni } from "@/lib/wallet";
import type { HomeSettings } from "@/lib/home";
import type { SeoText } from "@/lib/seo";

const slugify = (s: string) =>
  s.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

function refreshShop() {
  revalidatePath("/", "layout");
}

/* ---------- session ---------- */

export async function loginAction(_: unknown, fd: FormData) {
  if (!process.env.ADMIN_PASSWORD) return { error: "Set ADMIN_PASSWORD in your environment first." };
  if (!(await login(String(fd.get("password") ?? "")))) return { error: "Wrong password." };
  redirect("/admin");
}

export async function logoutAction() {
  await logout();
  redirect("/admin/login");
}

/* ---------- products ---------- */

export type ProductInput = {
  id?: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  category_id: string | null;
  active: boolean;
  personalizable: boolean;
  sort: number;
  stock: number | null;
  variants: Variant[];
  materials: Material[];
  /** Sizes, each with its own price. */
  sizes?: Size[];
  /** What one piece of each size costs you (size name -> cost, null = not known). Admin only. */
  sizeCosts?: Record<string, number | null>;
  media: Media[];
  /** Google title and description; empty = written automatically. */
  seo?: SeoText;
  /** What one piece costs you to make; null = not known. Admin only. */
  cost?: number | null;
};

export async function saveProductAction(p: ProductInput): Promise<{ error?: string }> {
  await requireAdmin();
  const name = p.name.trim();
  const slug = slugify(p.slug || name);
  if (!name || !slug) return { error: "Name is required." };
  const sizes = cleanSizes(p.sizes);
  if ((p.sizes ?? []).some((s) => String(s?.name ?? "").trim()) && sizes.length < (p.sizes ?? []).filter((s) => String(s?.name ?? "").trim()).length)
    return { error: "Each size needs its own name and a price of 0 or more." };
  // With sizes, the product price is the cheapest size (used for "From $..." and Google).
  const price = sizes.length ? Math.min(...sizes.map((s) => s.price)) : p.price;
  if (!(price >= 0)) return { error: "Price must be 0 or more." };
  const stock = p.stock === null ? null : Math.floor(Number(p.stock));
  if (stock !== null && !(stock >= 0)) return { error: "Stock must be 0 or more, or empty for no limit." };
  const clash = (await getProducts({ includeHidden: true })).find((x) => x.slug === slug && x.id !== p.id);
  if (clash) return { error: `Another product already uses the link "${slug}".` };
  const list = (p.media || []).filter((m) => m && /^https?:\/\//.test(m.url) && ["image", "video", "model"].includes(m.type));
  // Up to 20 photos and videos, plus one 3D file.
  const media = [...list.filter((m) => m.type !== "model").slice(0, 20), ...list.filter((m) => m.type === "model").slice(0, 1)];
  try {
    await saveProduct({
      id: p.id, name, slug, description: p.description.trim(), price: Math.round(price * 100) / 100,
      category_id: p.category_id || null, active: !!p.active, personalizable: !!p.personalizable,
      sort: Math.floor(p.sort) || 0, stock, variants: cleanVariants(p.variants), materials: cleanMaterials(p.materials), sizes, media,
    });
    const id = p.id ?? (await getProductBySlug(slug, { includeHidden: true }))?.id;
    if (id && p.seo) await saveProductSeo(id, { title: String(p.seo.title ?? ""), description: String(p.seo.description ?? "") });
    if (id && p.cost !== undefined) await saveProductCost(id, p.cost === null ? null : Number(p.cost));
    if (id && p.sizeCosts)
      await saveSizeCosts(id, Object.fromEntries(sizes.map((s) => {
        const c = p.sizeCosts![s.name];
        return [s.name, c === null || c === undefined ? null : Number(c)];
      })));
  } catch (e) {
    return { error: (e as Error).message };
  }
  refreshShop();
  redirect("/admin/products");
}

export async function deleteProductAction(id: string) {
  await requireAdmin();
  await deleteProduct(id);
  refreshShop();
  redirect("/admin/products");
}

/** Gives the browser a one-time URL to upload a photo, video or 3D file straight to Supabase Storage. */
export async function createUploadUrl(fileName: string, folder: "products" | "posts" | "banner" | "models" = "products"): Promise<{ uploadUrl: string; publicUrl: string } | { error: string }> {
  await requireAdmin();
  const s = db();
  if (!s) return { error: "Uploads need Supabase. Paste an image URL instead, or connect Supabase." };
  const ext = (fileName.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
  const base = slugify(fileName.replace(/\.[^.]+$/, "")) || "file";
  const path = `${folder}/${Date.now()}-${base}.${ext}`;
  const { data, error } = await s.storage.from(MEDIA_BUCKET).createSignedUploadUrl(path);
  if (error || !data) return { error: error?.message ?? "Could not create upload URL" };
  const { data: pub } = s.storage.from(MEDIA_BUCKET).getPublicUrl(path);
  return { uploadUrl: data.signedUrl, publicUrl: pub.publicUrl };
}

/* ---------- look of the shop ---------- */

export async function saveBannerAction(b: BannerSettings): Promise<{ error?: string; ok?: boolean }> {
  await requireAdmin();
  try {
    await saveBanner(b);
  } catch (e) {
    return { error: (e as Error).message };
  }
  refreshShop();
  return { ok: true };
}

export async function saveHomeAction(h: HomeSettings): Promise<{ error?: string; ok?: boolean }> {
  await requireAdmin();
  try {
    await saveHome(h);
  } catch (e) {
    return { error: (e as Error).message };
  }
  refreshShop();
  return { ok: true };
}

/* ---------- Instagram posts ---------- */

export async function savePostAction(p: PostInput): Promise<{ error?: string }> {
  await requireAdmin();
  if (!/^https?:\/\//.test(p.image)) return { error: "Add the post picture or video first." };
  const known = new Set((await getProducts({ includeHidden: true })).map((x) => x.id));
  const product_ids = [...new Set(p.product_ids.map(String))].filter((id) => known.has(id)).slice(0, 30);
  if (!product_ids.length) return { error: "Pick at least one product that appears in the post." };
  try {
    await savePost({
      id: p.id, title: String(p.title ?? "").trim().slice(0, 120), caption: String(p.caption ?? "").trim().slice(0, 2200),
      image: p.image, cover: /^https?:\/\//.test(String(p.cover ?? "")) ? String(p.cover) : undefined, product_ids, active: !!p.active,
    });
  } catch (e) {
    return { error: (e as Error).message };
  }
  refreshShop();
  redirect("/admin/posts");
}

export async function movePostAction(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id") ?? "");
  const dir = fd.get("dir") === "up" ? -1 : 1;
  await movePost(id, dir);
  refreshShop();
  revalidatePath("/admin/posts");
}

export async function deletePostAction(id: string) {
  await requireAdmin();
  await deletePost(id);
  refreshShop();
  redirect("/admin/posts");
}

/* ---------- categories ---------- */

export async function saveCategoryAction(fd: FormData) {
  await requireAdmin();
  const name = String(fd.get("name") ?? "").trim();
  if (!name) return;
  const id = String(fd.get("id") ?? "") || undefined;
  await saveCategory({
    id,
    name,
    slug: slugify(String(fd.get("slug") ?? "") || name),
    description: String(fd.get("description") ?? "").trim(),
    parent_id: String(fd.get("parent_id") ?? "") || null,
    sort: Number(fd.get("sort") ?? 0) || 0,
    active: fd.get("active") === "on",
  });
  refreshShop();
}

export async function deleteCategoryAction(fd: FormData) {
  await requireAdmin();
  await deleteCategory(String(fd.get("id")));
  refreshShop();
}

/* ---------- orders ---------- */

export async function setOrderStatusAction(fd: FormData) {
  await requireAdmin();
  const status = String(fd.get("status")) as OrderStatus;
  if (!ORDER_STATUSES.includes(status)) return;
  const o = await getOrder(String(fd.get("id")));
  const courier = String(fd.get("courier") ?? "") as Courier;
  if (o && o.status === status && ["wakilni", "self"].includes(courier) && o.courier !== courier) {
    await updateOrder(o.id, { courier });
    revalidatePath("/admin");
    return;
  }
  if (!o || o.status === status) return;
  // Cancelling puts the items back in stock; un-cancelling takes them again if there is enough.
  if (status === "cancelled") await returnStock(o.items);
  else if (o.status === "cancelled") {
    try {
      await takeStock(o.items);
    } catch (e) {
      if (!(e instanceof OutOfStockError)) throw e;
    }
  }
  await updateOrder(o.id, ["wakilni", "self"].includes(courier) ? { status, courier } : { status });
  if (courier === "self" && fd.get("other")) await saveOtherDelivery(o.id, { company: "", cost: 0 });
  refreshShop();
}

/**
 * Who delivered an order that didn't go with Wakilni (you, or another company), what the customer paid for
 * delivery, and what the other company charged you.
 */
export async function deliveryDetailsAction(fd: FormData) {
  await requireAdmin();
  const o = await getOrder(String(fd.get("id")));
  if (!o) return;
  const money = (k: string) => {
    const n = Number(String(fd.get(k) ?? "").trim() || 0);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0;
  };
  const fee = money("fee");
  const patch: Parameters<typeof updateOrder>[1] = {};
  if (o.courier !== "self") patch.courier = "self";
  if (fee !== o.delivery_fee) Object.assign(patch, { delivery_fee: fee, total: Math.round((o.subtotal + fee) * 100) / 100 });
  if (Object.keys(patch).length) await updateOrder(o.id, patch);
  await saveOtherDelivery(o.id, fd.get("by") === "other" ? { company: String(fd.get("company") ?? "").trim().slice(0, 60), cost: money("charged") } : null);
  revalidatePath("/admin");
  revalidatePath("/admin/sales");
}

/** Ticks one line of an order as printed (or not), and moves the order along with it. */
export async function toggleItemPrintedAction(fd: FormData) {
  await requireAdmin();
  const o = await getOrder(String(fd.get("id")));
  const k = Number(fd.get("item"));
  if (!o || !o.items[k]) return;
  const items = o.items.map((i, n) => (n === k ? { ...i, printed: !i.printed } : i));
  const done = items.filter((i) => i.printed).length;
  let status = o.status;
  if (["new", "printing"].includes(o.status) && done === items.length) status = "printed";
  else if (o.status === "new" && done > 0) status = "printing";
  else if (o.status === "printed" && done < items.length) status = "printing";
  await updateOrder(o.id, status === o.status ? { items } : { items, status });
  revalidatePath("/admin");
}

/** The cost of one sale, typed on the Sales page. Empty = work it out from the product costs. */
export async function orderCostAction(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id") ?? "");
  const raw = String(fd.get("cost") ?? "").trim();
  if (!id) return;
  await saveOrderCost(id, raw === "" ? null : Number(raw));
  revalidatePath("/admin/sales");
}

export type ManualOrderInput = {
  source: string;
  name: string;
  phone: string;
  city: string;
  address: string;
  notes: string;
  delivery_fee: number;
  /** product_id empty = a custom line typed by hand. */
  items: { product_id: string; name: string; qty: number; price: number; colour: string; material: string; size?: string; personalization: string; /** When editing: where this line was in the order. */ orig?: number }[];
};

const clip = (s: unknown, max: number) => String(s ?? "").trim().slice(0, max);

/** Turns the lines typed in the order form into order items (catalogue price unless one was typed). */
async function cleanItems(lines: ManualOrderInput["items"]): Promise<OrderItem[]> {
  const items: OrderItem[] = [];
  for (const it of (lines ?? []).slice(0, 50)) {
    const qty = Math.max(1, Math.min(999, Math.floor(Number(it.qty) || 1)));
    const colour = clip(it.colour, 40);
    const material = clip(it.material, 40);
    const size = clip(it.size, 40);
    const personalization = clip(it.personalization, 60);
    const p = it.product_id ? await getProductById(String(it.product_id)) : null;
    const label = p?.name ?? clip(it.name, 120);
    if (!label) continue;
    const typed = Number(it.price);
    const price = Math.max(0, Math.round((Number.isFinite(typed) && String(it.price) !== "" ? typed : p ? unitPrice(p, colour, material, size) : 0) * 100) / 100);
    items.push({
      product_id: p?.id ?? "", slug: p?.slug ?? "", name: label, price, qty, personalization,
      ...(colour ? { colour } : {}), ...(material ? { material } : {}), ...(size ? { size } : {}),
    });
  }
  return items;
}

const outOfStockMessage = (e: OutOfStockError) =>
  `Only ${e.left} left of "${e.productName}" in stock. Lower the quantity, or raise the stock in Products.`;

/** An order taken on WhatsApp, Instagram, Facebook or in person, typed in by hand. */
export async function addOrderAction(input: ManualOrderInput): Promise<{ error?: string; number?: number }> {
  await requireAdmin();
  const t = clip;
  const source = (ORDER_SOURCES as readonly string[]).includes(input.source) ? (input.source as OrderSource) : "other";
  const inShop = source === "shop";
  const name = t(input.name, 80) || (inShop ? "Shop customer" : "");
  if (!name) return { error: "Add the customer's name." };
  const items = await cleanItems(input.items);
  if (!items.length) return { error: "Add at least one item." };
  const subtotal = Math.round(items.reduce((a, i) => a + i.price * i.qty, 0) * 100) / 100;
  // A sale in the shop has no delivery and is done the moment it's paid.
  const delivery_fee = inShop ? 0 : Math.max(0, Math.round((Number(input.delivery_fee) || 0) * 100) / 100);
  try {
    await takeStock(items);
  } catch (e) {
    if (e instanceof OutOfStockError) return { error: outOfStockMessage(e) };
    return { error: (e as Error).message };
  }
  try {
    const o = await createOrder({
      customer_name: name, phone: t(input.phone, 40), city: t(input.city, 80), address: t(input.address, 300), notes: t(input.notes, 500),
      items, subtotal, delivery_fee, total: subtotal + delivery_fee, source,
      ...(inShop ? { status: "delivered" as const, address: "" } : {}),
    });
    refreshShop();
    return { number: o.number };
  } catch (e) {
    await returnStock(items).catch(() => {});
    return { error: (e as Error).message };
  }
}

/**
 * Changes an order after it was added: its items (add, remove, change qty, size, colour, price), the customer's
 * details, the delivery fee and the note. Stock follows the change, and the total (so the Wakilni wallet and
 * the Sales page) is worked out again. A line stays ticked as printed if it's the same item and not more of it.
 */
export async function editOrderAction(id: string, input: ManualOrderInput): Promise<{ error?: string; number?: number }> {
  await requireAdmin();
  const o = await getOrder(String(id));
  if (!o) return { error: "This order is gone." };
  const inShop = o.source === "shop";
  const name = clip(input.name, 80) || (inShop ? "Shop customer" : "");
  if (!name) return { error: "Add the customer's name." };
  const lines = (input.items ?? []).slice(0, 50);
  const cleaned = await cleanItems(lines);
  if (!cleaned.length) return { error: "An order needs at least one item. To drop the whole order, set it to Cancelled." };
  // Match each kept line to the line it was, to keep its printed tick.
  const kept = lines.filter((l) => (l.product_id || clip(l.name, 120)));
  const same = (a: OrderItem, b: OrderItem) =>
    a.product_id === b.product_id && a.name === b.name && (a.size ?? "") === (b.size ?? "") && (a.colour ?? "") === (b.colour ?? "") &&
    (a.material ?? "") === (b.material ?? "") && a.personalization === b.personalization;
  const items = cleaned.map((it, n) => {
    const was = typeof kept[n]?.orig === "number" ? o.items[kept[n].orig!] : undefined;
    return was?.printed && same(it, was) && it.qty <= was.qty ? { ...it, printed: true } : it;
  });
  const subtotal = Math.round(items.reduce((a, i) => a + i.price * i.qty, 0) * 100) / 100;
  const delivery_fee = inShop ? 0 : Math.max(0, Math.round((Number(input.delivery_fee) || 0) * 100) / 100);
  // Stock: put the old items back and take the new ones (a cancelled order holds no stock).
  if (o.status !== "cancelled") {
    await returnStock(o.items);
    try {
      await takeStock(items);
    } catch (e) {
      await takeStock(o.items).catch(() => {});
      if (e instanceof OutOfStockError) return { error: outOfStockMessage(e) };
      return { error: (e as Error).message };
    }
  }
  const done = items.filter((i) => i.printed).length;
  let status = o.status;
  if (o.status === "printed" && done < items.length) status = "printing";
  else if (o.status === "printing" && done === items.length) status = "printed";
  try {
    await updateOrder(o.id, {
      customer_name: name, phone: clip(input.phone, 40), notes: clip(input.notes, 500),
      ...(inShop ? {} : { city: clip(input.city, 80), address: clip(input.address, 300) }),
      items, subtotal, delivery_fee, total: Math.round((subtotal + delivery_fee) * 100) / 100,
      ...(status !== o.status ? { status } : {}),
    });
  } catch (e) {
    if (o.status !== "cancelled") {
      await returnStock(items).catch(() => {});
      await takeStock(o.items).catch(() => {});
    }
    return { error: (e as Error).message };
  }
  refreshShop();
  revalidatePath("/admin/sales");
  revalidatePath("/admin/wakilni");
  return { number: o.number };
}

export async function deleteOrderAction(fd: FormData) {
  await requireAdmin();
  const o = await getOrder(String(fd.get("id")));
  // Only finished orders can be removed, so stock is never lost by mistake.
  if (!o || !["cancelled", "delivered"].includes(o.status)) return;
  // Keep orders Wakilni still owes money for, so the wallet stays right.
  if (o.status === "delivered" && byWakilni(o) && !o.wakilni_paid_at) return;
  await deleteOrder(o.id);
  revalidatePath("/admin");
}

export async function sendToWakilniAction(fd: FormData) {
  await requireAdmin();
  const o = await getOrder(String(fd.get("id")));
  if (!o) return;
  try {
    const ref = await sendToWakilni(o);
    await updateOrder(o.id, { delivery_status: "sent", delivery_ref: ref, delivery_error: null, status: ["new", "in_stock", "printing", "printed", "packed"].includes(o.status) ? "awaiting_pickup" : o.status });
  } catch (e) {
    await updateOrder(o.id, { delivery_status: "failed", delivery_error: (e as Error).message });
  }
  revalidatePath("/admin");
}

/* ---------- Wakilni wallet ---------- */

/** Marks the ticked orders as paid out by Wakilni (today, or the date picked). */
export async function wakilniPaidAction(fd: FormData) {
  await requireAdmin();
  const ids = fd.getAll("order").map(String).slice(0, 500);
  const day = String(fd.get("date") ?? "");
  const at = /^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T12:00:00+02:00`).toISOString() : new Date().toISOString();
  for (const id of ids) {
    const o = await getOrder(id);
    if (o && o.status === "delivered" && byWakilni(o) && !o.wakilni_paid_at) await updateOrder(o.id, { wakilni_paid_at: at });
  }
  const chargeIds = new Set(fd.getAll("charge").map(String));
  if (chargeIds.size) {
    const charges = await getWakilniCharges();
    await saveWakilniCharges(charges.map((c) => (chargeIds.has(c.id) && !c.paid_at ? { ...c, paid_at: at } : c)));
  }
  revalidatePath("/admin");
  revalidatePath("/admin/wakilni");
}

/** Undo a payout: the order goes back to "Wakilni owes". */
export async function wakilniUnpaidAction(fd: FormData) {
  await requireAdmin();
  const o = await getOrder(String(fd.get("id")));
  if (o) await updateOrder(o.id, { wakilni_paid_at: null });
  revalidatePath("/admin");
  revalidatePath("/admin/wakilni");
}

/** What Wakilni keeps for one order (empty = the default fee). */
export async function wakilniFeeAction(fd: FormData) {
  await requireAdmin();
  const o = await getOrder(String(fd.get("id")));
  const raw = String(fd.get("fee") ?? "").trim();
  const n = Number(raw);
  if (!o || (raw && !(n >= 0))) return;
  await updateOrder(o.id, { wakilni_fee: raw ? Math.round(n * 100) / 100 : null });
  revalidatePath("/admin/wakilni");
}

/** Adds a cashbox line that isn't a delivery (annual service fee, part paid in LBP…). */
export async function addWakilniChargeAction(fd: FormData) {
  await requireAdmin();
  const label = String(fd.get("label") ?? "").trim().slice(0, 120);
  const amount = Number(fd.get("amount"));
  const date = String(fd.get("date") ?? "");
  if (!label || !Number.isFinite(amount) || amount === 0) return;
  const charges = await getWakilniCharges();
  charges.push({
    id: crypto.randomUUID(), label, amount: Math.round(amount * 100) / 100, paid_at: null,
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10),
  });
  await saveWakilniCharges(charges);
  revalidatePath("/admin");
  revalidatePath("/admin/wakilni");
}

export async function deleteWakilniChargeAction(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id") ?? "");
  await saveWakilniCharges((await getWakilniCharges()).filter((c) => c.id !== id));
  revalidatePath("/admin");
  revalidatePath("/admin/wakilni");
}

/** Undo a payment for a charge: it goes back to open. */
export async function wakilniChargeUnpaidAction(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id") ?? "");
  await saveWakilniCharges((await getWakilniCharges()).map((c) => (c.id === id ? { ...c, paid_at: null } : c)));
  revalidatePath("/admin");
  revalidatePath("/admin/wakilni");
}
