"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addOrderAction, editOrderAction, type ManualOrderInput } from "../../actions";
import { ORDER_SOURCES, SOURCE_LABEL } from "@/lib/types";

type Opt = { name: string; extra: number };
type P = { id: string; name: string; price: number; colours: Opt[]; materials: Opt[]; sizes: { name: string; price: number }[] };
type Line = ManualOrderInput["items"][number] & { key: number; /** Where this line was in the order being edited. */ orig?: number };

/** The order being changed, when the form edits one instead of adding one. */
export type EditingOrder = {
  id: string;
  number: number;
  source: string;
  name: string;
  phone: string;
  city: string;
  address: string;
  notes: string;
  delivery_fee: number;
  items: (ManualOrderInput["items"][number] & { printed?: boolean })[];
  /** Already handed to Wakilni, so it collects the amount it was given then. */
  withWakilni: boolean;
  status: string;
};

let nextKey = 1;
const blank = (): Line => ({ key: nextKey++, product_id: "", name: "", qty: 1, price: NaN, colour: "", material: "", size: "", personalization: "" });
const round = (n: number) => Math.round(n * 100) / 100;

export default function OrderForm({ products, deliveryFee, initialSource = "whatsapp", order }: { products: P[]; deliveryFee: number; initialSource?: string; order?: EditingOrder }) {
  const router = useRouter();
  const [source, setSource] = useState<string>(order?.source ?? initialSource);
  const inShop = source === "shop";
  const [name, setName] = useState(order?.name ?? "");
  const [phone, setPhone] = useState(order?.phone ?? "");
  const [city, setCity] = useState(order?.city ?? "");
  const [address, setAddress] = useState(order?.address ?? "");
  const [notes, setNotes] = useState(order?.notes ?? "");
  const [fee, setFee] = useState(String(order?.delivery_fee ?? deliveryFee));
  // When editing, each line keeps the price it was sold at until something about it is changed.
  const [lines, setLines] = useState<Line[]>(() =>
    order?.items.length
      ? order.items.map((i, n) => {
          const known = products.some((p) => p.id === i.product_id);
          return { ...i, product_id: known ? i.product_id : "", colour: i.colour ?? "", material: i.material ?? "", size: i.size ?? "", key: nextKey++, orig: n };
        })
      : [blank()],
  );
  const [error, setError] = useState("");
  const [busy, start] = useTransition();

  const product = (id: string) => products.find((p) => p.id === id);
  // Price from the catalogue for this product, colour and filament, until it's typed over.
  const autoPrice = (l: Line) => {
    const p = product(l.product_id);
    if (!p) return 0;
    const base = p.sizes.find((s) => s.name === l.size)?.price ?? p.price;
    return round(base + (p.colours.find((c) => c.name === l.colour)?.extra ?? 0) + (p.materials.find((m) => m.name === l.material)?.extra ?? 0));
  };
  const priceOf = (l: Line) => (Number.isNaN(l.price) ? autoPrice(l) : l.price);
  const set = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const subtotal = round(lines.reduce((a, l) => a + priceOf(l) * (l.qty || 0), 0));
  const total = round(subtotal + (inShop ? 0 : Number(fee) || 0));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const items = lines
      .filter((l) => l.product_id || l.name.trim())
      .map((l) => ({
        product_id: l.product_id, name: l.name, qty: l.qty, price: priceOf(l),
        colour: l.colour, material: l.material, size: l.size, personalization: l.personalization, orig: l.orig,
      }));
    start(async () => {
      const input = { source, name, phone, city, address, notes, delivery_fee: inShop ? 0 : Number(fee) || 0, items };
      const r = order ? await editOrderAction(order.id, input) : await addOrderAction(input);
      if (r.error) setError(r.error);
      else if (order) router.push(inShop ? `/admin/sales?edited=${r.number}` : `/admin?tab=all&edited=${r.number}#order-${r.number}`);
      else router.push(inShop ? `/admin/sales?added=${r.number}` : `/admin?tab=new&added=${r.number}`);
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{order ? `Edit ${inShop ? "sale" : "order"} #${order.number}` : inShop ? "Shop sale" : "Add order"}</h1>
        <Link href={inShop && order ? "/admin/sales" : "/admin"} className="text-sm text-ink-2 underline">{inShop && order ? "Back to sales" : "Back to orders"}</Link>
      </div>

      {order?.withWakilni && (
        <p className="rounded-xl border border-line bg-[#f59e0b]/15 px-4 py-3 text-sm">
          This order is already with Wakilni. If the total changes, tell Wakilni the new amount to collect.
        </p>
      )}
      {order?.status === "cancelled" && <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-2">This order is cancelled, so changing it doesn&apos;t touch your stock.</p>}

      {!order && <fieldset>
        <legend className="text-sm font-semibold">Where did it come from?</legend>
        {inShop && <p className="mt-1 text-sm text-ink-3">Someone bought it at the shop: no delivery, and it&apos;s saved as done and paid.</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          {ORDER_SOURCES.map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => setSource(s)}
              className={`btn py-1.5 text-sm ${source === s ? "btn-primary" : ""}`}
            >
              {SOURCE_LABEL[s]}
            </button>
          ))}
        </div>
      </fieldset>}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">Customer name{inShop ? " (optional)" : " *"}
          <input className="input mt-1 w-full" value={name} onChange={(e) => setName(e.target.value)} required={!inShop} />
        </label>
        <label className="block text-sm font-semibold">Phone
          <input className="input mt-1 w-full" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="70 123 456" />
        </label>
        {!inShop && (
          <>
            <label className="block text-sm font-semibold">Area / city
              <input className="input mt-1 w-full" value={city} onChange={(e) => setCity(e.target.value)} />
            </label>
            <label className="block text-sm font-semibold">Address
              <input className="input mt-1 w-full" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Leave empty for pick-up" />
            </label>
          </>
        )}
      </div>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Items</h2>
        {lines.map((l) => {
          const p = product(l.product_id);
          return (
            <div key={l.key} className="rounded-2xl border border-line bg-surface p-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_6rem_7rem]">
                <select
                  className="input col-span-2 w-full self-end sm:col-span-1"
                  value={l.product_id}
                  onChange={(e) => set(l.key, { product_id: e.target.value, colour: "", material: "", size: product(e.target.value)?.sizes[0]?.name ?? "", price: NaN })}
                  aria-label="Product"
                >
                  <option value="">Custom item (type it below)</option>
                  {products.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
                <label className="block text-xs font-semibold text-ink-3">Qty
                  <input className="input mt-0.5 w-full" type="number" min={1} value={l.qty} onChange={(e) => set(l.key, { qty: Math.max(1, Number(e.target.value) || 1) })} />
                </label>
                <label className="block text-xs font-semibold text-ink-3">Price each ($)
                  <input
                    className="input mt-0.5 w-full"
                    type="number"
                    min={0}
                    step="0.01"
                    value={Number.isNaN(l.price) ? autoPrice(l) : l.price}
                    onChange={(e) => set(l.key, { price: e.target.value === "" ? NaN : Number(e.target.value) })}
                  />
                </label>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-3">
                {p && p.sizes.length > 0 && (
                  <select className="input w-full sm:col-span-3" value={l.size} onChange={(e) => set(l.key, { size: e.target.value, price: NaN })} aria-label="Size">
                    {p.sizes.map((s) => <option key={s.name} value={s.name}>{s.name} · ${s.price}</option>)}
                  </select>
                )}
                {!p && <input className="input w-full sm:col-span-3" value={l.name} onChange={(e) => set(l.key, { name: e.target.value })} placeholder="What to print, e.g. Keychain with logo" />}
                {p && p.colours.length > 0 ? (
                  <select className="input w-full" value={l.colour} onChange={(e) => set(l.key, { colour: e.target.value, price: NaN })}>
                    <option value="">Colour…</option>
                    {p.colours.map((c) => <option key={c.name}>{c.name}</option>)}
                  </select>
                ) : (
                  <input className="input w-full" value={l.colour} onChange={(e) => set(l.key, { colour: e.target.value })} placeholder="Colour" />
                )}
                {p && p.materials.length > 0 ? (
                  <select className="input w-full" value={l.material} onChange={(e) => set(l.key, { material: e.target.value, price: NaN })}>
                    <option value="">Filament…</option>
                    {p.materials.map((m) => <option key={m.name}>{m.name}</option>)}
                  </select>
                ) : (
                  <input className="input w-full" value={l.material} onChange={(e) => set(l.key, { material: e.target.value })} placeholder="Filament (PLA, PETG…)" />
                )}
                <input className="input w-full" value={l.personalization} onChange={(e) => set(l.key, { personalization: e.target.value })} placeholder="Name to print (optional)" />
              </div>
              {l.orig !== undefined && order?.items[l.orig]?.printed && <p className="mt-2 text-xs text-ink-3">✓ Already printed. Stays ticked unless you change this item or raise its quantity.</p>}
              {lines.length > 1 && (
                <button type="button" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="mt-2 text-sm text-ink-3 underline hover:text-bad">Remove item</button>
              )}
            </div>
          );
        })}
        <button type="button" onClick={() => setLines((ls) => [...ls, blank()])} className="btn text-sm">+ Another item</button>
      </section>

      <div className={`grid gap-3 ${inShop ? "" : "sm:grid-cols-[10rem_1fr]"}`}>
        {!inShop && (
          <label className="block text-sm font-semibold">Delivery fee ($)
            <input className="input mt-1 w-full" type="number" min={0} step="0.01" value={fee} onChange={(e) => setFee(e.target.value)} />
          </label>
        )}
        <label className="block text-sm font-semibold">Note
          <input className="input mt-1 w-full" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Deadline, paid already, gift…" />
        </label>
      </div>

      {error && <p className="text-sm text-bad">{error}</p>}
      <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-lg font-bold">Total ${total}</p>
        <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : order ? "Save changes" : inShop ? "Save sale" : "Save order"}</button>
      </div>
    </form>
  );
}
