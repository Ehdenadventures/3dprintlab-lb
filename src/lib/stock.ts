import type { Material, Product, Size, Variant } from "./types";
import { money } from "./site";

/** Safe to use in the browser and on the server. null = no limit. */
export const hasColours = (p: Pick<Product, "variants">) => p.variants.length > 0;

export function stockFor(p: Pick<Product, "stock" | "variants">, colour?: string): number | null {
  if (hasColours(p)) {
    const v = p.variants.find((x) => x.name === colour);
    return v ? v.stock : 0;
  }
  return p.stock;
}

export function isSoldOut(p: Pick<Product, "stock" | "variants">) {
  return hasColours(p) ? p.variants.every((v) => v.stock === 0) : p.stock === 0;
}

export function cleanVariants(raw: unknown): Variant[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Variant[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const name = String(r?.name ?? "").trim().slice(0, 40);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    const hex = /^#[0-9a-f]{6}$/i.test(String(r?.hex)) ? String(r.hex) : "#888888";
    const s = r?.stock;
    const stock = s === null || s === undefined || s === "" ? null : Math.max(0, Math.floor(Number(s)) || 0);
    const image = typeof r?.image === "string" && /^https?:\/\//.test(r.image) ? r.image : undefined;
    const extra = cleanExtra(r?.extra);
    out.push({ name, hex, stock, ...(image ? { image } : {}), ...(extra ? { extra } : {}) });
  }
  return out.slice(0, 30);
}

/** An extra price: a number rounded to cents, 0 when empty or not a number. */
function cleanExtra(v: unknown) {
  const n = Number(v);
  return v === null || v === undefined || v === "" || !Number.isFinite(n) ? 0 : Math.max(-100000, Math.min(100000, Math.round(n * 100) / 100));
}

export function cleanMaterials(raw: unknown): Material[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Material[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const name = String(r?.name ?? "").trim().slice(0, 40);
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({ name, extra: cleanExtra(r?.extra) });
  }
  return out.slice(0, 20);
}

export function cleanSizes(raw: unknown): Size[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: Size[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const name = String(r?.name ?? "").trim().slice(0, 40);
    const price = Number(r?.price);
    if (!name || seen.has(name.toLowerCase()) || r?.price === "" || r?.price == null || !Number.isFinite(price) || price < 0) continue;
    seen.add(name.toLowerCase());
    out.push({ name, price: Math.min(1000000, Math.round(price * 100) / 100) });
  }
  return out.slice(0, 20);
}

type Priced = Pick<Product, "price" | "variants" | "materials"> & { sizes?: Size[] };
const cents = (n: number) => Math.max(0, Math.round(n * 100) / 100);

/** Price of one piece with the picked size, filament type and colour. A size's price replaces the product price. */
export function unitPrice(p: Priced, colour?: string, material?: string, size?: string) {
  const base = (p.sizes ?? []).find((s) => s.name === size)?.price ?? p.price;
  const c = p.variants.find((v) => v.name === colour)?.extra ?? 0;
  const m = (p.materials ?? []).find((x) => x.name === material)?.extra ?? 0;
  return cents(base + c + m);
}

/** Cheapest and dearest price over the sizes, the filament types and the colours still in stock. */
export function priceRange(p: Priced) {
  const sizes = (p.sizes ?? []).map((s) => s.price);
  const mats = (p.materials ?? []).map((m) => m.extra);
  const cols = p.variants.filter((v) => v.stock !== 0).map((v) => v.extra ?? 0);
  const lo = (xs: number[]) => (xs.length ? Math.min(...xs) : 0);
  const hi = (xs: number[]) => (xs.length ? Math.max(...xs) : 0);
  const base = sizes.length ? sizes : [p.price];
  return { min: cents(lo(base) + lo(mats) + lo(cols)), max: cents(hi(base) + hi(mats) + hi(cols)) };
}

/** "$12", or "From $12" when the options change the price. */
export function priceLabel(p: Priced) {
  const { min, max } = priceRange(p);
  return max > min ? `From ${money(min)}` : money(min);
}

/** "+$3" / "−$2" next to an option, or "" when it doesn't change the price. */
export const extraLabel = (n?: number) => (!n ? "" : n > 0 ? `+${money(n)}` : `−${money(-n)}`);
