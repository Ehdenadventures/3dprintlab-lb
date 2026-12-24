import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getOrders, getOtherDeliveries, getWakilniCharges } from "@/lib/data";
import { money } from "@/lib/site";
import { ORDER_STATUSES, SOURCE_LABEL, STATUS_LABEL, type Order, type OrderStatus } from "@/lib/types";
import { wakilniConfigured, wakilniMissing } from "@/lib/wakilni";
import { byWakilni, netOf, openCharges, owedOrders, sum, sumCharges } from "@/lib/wallet";
import AdminNav from "./AdminNav";
import DeleteOrderButton from "./DeleteOrderButton";
import { deleteOrderAction, deliveryDetailsAction, sendToWakilniAction, setOrderStatusAction, toggleItemPrintedAction } from "./actions";

export const dynamic = "force-dynamic";

const OPEN: OrderStatus[] = ["new", "in_stock", "printing", "printed", "packed", "awaiting_pickup", "picked_up"];

/** The board's tabs: "Open" first, then one per stage. */
const TABS: { key: string; label: string; statuses: readonly OrderStatus[] }[] = [
  { key: "open", label: "Open", statuses: OPEN },
  ...ORDER_STATUSES.map((s) => ({ key: s, label: STATUS_LABEL[s], statuses: [s] })),
  { key: "all", label: "All", statuses: ORDER_STATUSES },
];

/** One-tap buttons that move an order to its next stage. */
const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; label: string; courier?: "wakilni" | "self"; other?: boolean }[]>> = {
  new: [{ to: "printing", label: "Start printing" }, { to: "in_stock", label: "Have it in stock" }],
  in_stock: [{ to: "packed", label: "Packed" }],
  printing: [{ to: "printed", label: "Printed" }],
  printed: [{ to: "packed", label: "Packed" }],
  packed: [{ to: "awaiting_pickup", label: "Waiting for pick-up" }],
  awaiting_pickup: [{ to: "picked_up", label: "Picked up" }],
  picked_up: [{ to: "delivered", label: "Delivered by Wakilni", courier: "wakilni" }, { to: "delivered", label: "Delivered by me", courier: "self" }, { to: "delivered", label: "Another company delivered it", courier: "self", other: true }],
};

const SOURCE_STYLE: Record<string, string> = {
  website: "bg-accent-soft text-accent",
  shop: "bg-[#f59e0b]/20 text-[#a86400]",
  whatsapp: "bg-[#25d366]/15 text-[#128c4a]",
  instagram: "bg-[#e1306c]/15 text-[#c1275a]",
  facebook: "bg-[#1877f2]/15 text-[#1662c4]",
};

const STATUS_STYLE: Partial<Record<OrderStatus, string>> = {
  new: "bg-[#c44a16]/15 text-[#c44a16]",
  in_stock: "bg-[#25d366]/15 text-[#128c4a]",
  printing: "bg-accent-soft text-accent",
  printed: "bg-[#25d366]/15 text-[#128c4a]",
  packed: "bg-[#8b5cf6]/15 text-[#6d3fd6]",
  awaiting_pickup: "bg-[#f59e0b]/20 text-[#a86400]",
  picked_up: "bg-[#1877f2]/15 text-[#1662c4]",
};

const waLink = (phone: string, n: number) =>
  `https://wa.me/${phone.replace(/\D/g, "").replace(/^0+/, "").replace(/^(?!961)/, "961")}?text=${encodeURIComponent(`Hi, this is 3D PrintLab LB about your order #${n}.`)}`;

/** Everything still to print, added up over the open orders. */
function printList(orders: Order[]) {
  const rows = new Map<string, { label: string; qty: number; names: string[]; orders: Set<number> }>();
  for (const o of orders) {
    if (!["new", "printing"].includes(o.status)) continue;
    for (const i of o.items) {
      if (i.printed) continue;
      const label = [i.name, i.size, i.colour, i.material].filter(Boolean).join(" · ");
      const r = rows.get(label) ?? { label, qty: 0, names: [], orders: new Set<number>() };
      r.qty += i.qty;
      if (i.personalization) r.names.push(i.personalization);
      r.orders.add(o.number);
      rows.set(label, r);
    }
  }
  return [...rows.values()].sort((a, b) => b.qty - a.qty || a.label.localeCompare(b.label));
}

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ tab?: string; added?: string; edited?: string }> }) {
  await requireAdmin();
  const { tab: tabKey, added, edited } = await searchParams;
  const [orders, others] = await Promise.all([getOrders(), getOtherDeliveries()]);
  const tab = TABS.find((t) => t.key === tabKey) ?? TABS[0];
  const shown = orders.filter((o) => (tab.statuses as readonly string[]).includes(o.status));
  const open = orders.filter((o) => OPEN.includes(o.status));
  const toPrint = printList(orders);
  const wak = wakilniConfigured();
  const needsSql = orders.some((o) => (o as Order & { sourceMissing?: boolean }).sourceMissing);
  const owed = owedOrders(orders);
  const owedTotal = Math.round((sum(owed, netOf) - sumCharges(openCharges(await getWakilniCharges()))) * 100) / 100;
  const count = (statuses: readonly string[]) => orders.filter((o) => statuses.includes(o.status)).length;
  return (
    <>
      <AdminNav active="orders" />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Orders</h1>
            <p className="text-sm text-ink-3">{open.length} open · {orders.length} total · {money(open.reduce((a, o) => a + o.total, 0))} to collect</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/wakilni" className="btn">Wakilni owes you <b className="ml-1">{money(owedTotal)}</b></Link>
            <Link href="/admin/orders/new?source=shop" className="btn">+ Shop sale</Link>
            <Link href="/admin/orders/new" className="btn btn-primary">+ Add order</Link>
          </div>
        </div>
        {added && <p className="mt-3 rounded-xl border border-line bg-accent-soft px-4 py-3 text-sm">Order #{added} added.</p>}
        {edited && <p className="mt-3 rounded-xl border border-line bg-accent-soft px-4 py-3 text-sm">Order #{edited} saved.</p>}
        {needsSql && (
          <p className="mt-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-2">
            One step left for order tracking: run <b>supabase/migrations/007_order_tracking.sql</b> once in Supabase → SQL Editor. Until then the new stages can&apos;t be saved and the order source goes into the note.
          </p>
        )}
        {!wak && <p className="mt-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-2">Wakilni isn&apos;t connected yet. This deployment can&apos;t see: <b>{wakilniMissing().join(" and ")}</b>. Add {wakilniMissing().length > 1 ? "them" : "it"} in Vercel → Settings → Environment Variables (Production), then redeploy.</p>}

        <nav className="mt-4 flex gap-1 overflow-x-auto border-b border-line pb-px">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={`/admin?tab=${t.key}`}
              className={`whitespace-nowrap rounded-t-lg px-3 py-2 text-sm font-semibold ${t.key === tab.key ? "border-b-2 border-accent text-accent" : "text-ink-2 hover:bg-surface-2"}`}
            >
              {t.label} <span className="text-ink-3">{count(t.statuses)}</span>
            </Link>
          ))}
        </nav>

        {["open", "new", "printing"].includes(tab.key) && toPrint.length > 0 && (
          <section className="mt-4 rounded-2xl border border-line bg-surface p-4">
            <h2 className="font-bold">What to print</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {toPrint.map((r) => (
                <li key={r.label}>
                  <b>{r.qty} ×</b> {r.label}
                  {r.names.length > 0 && <span> · names: <b>{r.names.join(", ")}</b></span>}
                  <span className="text-ink-3"> (order {[...r.orders].map((n) => `#${n}`).join(", ")})</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="mt-4 space-y-3">
          {shown.map((o) => {
            const next = NEXT[o.status] ?? [];
            return (
              <article key={o.id} id={`order-${o.number}`} className="scroll-mt-4 rounded-2xl border border-line bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-bold">
                      #{o.number} · {o.customer_name}
                      <span className={`ml-2 rounded-full px-2 py-0.5 align-middle text-xs font-semibold ${SOURCE_STYLE[o.source] ?? "bg-surface-2 text-ink-2"}`}>{SOURCE_LABEL[o.source] ?? o.source}</span>
                      <span className={`ml-1 rounded-full px-2 py-0.5 align-middle text-xs font-semibold ${STATUS_STYLE[o.status] ?? "bg-surface-2 text-ink-2"}`}>{STATUS_LABEL[o.status] ?? o.status}</span>
                    </h2>
                    <p className="text-sm text-ink-2">
                      {o.phone && <a href={waLink(o.phone, o.number)} target="_blank" rel="noopener noreferrer" className="underline">{o.phone}</a>}
                      {o.phone && o.city && " · "}{o.city}
                    </p>
                    {o.address && <p className="text-sm text-ink-3">{o.address}</p>}
                    {o.notes && <p className="mt-1 text-sm">Note: {o.notes}</p>}
                    <p className="mt-1 text-xs text-ink-3">{new Date(o.created_at).toLocaleString("en-GB", { timeZone: "Asia/Beirut" })}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-bold">{money(o.total)}</p>
                    {next.length > 0 && (
                      <div className="mt-2 flex flex-wrap justify-end gap-2">
                        {next.map((n, k) => (
                          <form key={n.label} action={setOrderStatusAction}>
                            <input type="hidden" name="id" value={o.id} />
                            <input type="hidden" name="status" value={n.to} />
                            {n.courier && <input type="hidden" name="courier" value={n.courier} />}
                            {n.other && <input type="hidden" name="other" value="1" />}
                            <button className={`btn py-1.5 text-sm ${k === 0 ? "btn-primary" : ""}`}>{n.label} →</button>
                          </form>
                        ))}
                      </div>
                    )}
                    <form action={setOrderStatusAction} className="mt-2 flex items-center justify-end gap-2">
                      <input type="hidden" name="id" value={o.id} />
                      <select key={o.status} name="status" defaultValue={o.status} className="input py-1.5 text-sm">
                        {ORDER_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                      </select>
                      <button className="btn py-1.5 text-sm">Save</button>
                    </form>
                  </div>
                </div>
                <ul className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
                  {o.items.map((i, k) => (
                    <li key={k}>
                      <form action={toggleItemPrintedAction} className="flex items-start gap-2">
                        <input type="hidden" name="id" value={o.id} />
                        <input type="hidden" name="item" value={k} />
                        <button
                          title={i.printed ? "Printed. Tap to undo." : "Tap when printed"}
                          aria-label={i.printed ? "Printed" : "Not printed yet"}
                          className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded border text-xs ${i.printed ? "border-accent bg-accent text-accent-ink" : "border-ink-3"}`}
                        >
                          {i.printed ? "✓" : ""}
                        </button>
                        <span className={i.printed ? "text-ink-3 line-through" : ""}>
                          {i.qty} × {i.name}{i.size && <b> · {i.size}</b>}{i.material && <b> · {i.material}</b>}{i.colour && <b> · {i.colour}</b>}{i.personalization && <b> · “{i.personalization}”</b>} <span className="text-ink-3">({money(i.price)})</span>
                        </span>
                      </form>
                    </li>
                  ))}
                </ul>
                <Link href={`/admin/orders/${o.id}/edit`} className="mt-2 inline-block text-sm text-ink-2 underline">Edit items or details</Link>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
                  <span className="text-ink-2">Wakilni: <b>{o.delivery_status.replace("_", " ")}</b>{o.delivery_ref && ` · ${o.delivery_ref}`}</span>
                  {o.delivery_error && <span className="text-bad">{o.delivery_error}</span>}
                  {wak && o.delivery_status !== "sent" && o.status !== "cancelled" && o.address && (
                    <form action={sendToWakilniAction}><input type="hidden" name="id" value={o.id} /><button className="btn py-1.5 text-sm">Send to Wakilni</button></form>
                  )}
                  {o.status === "delivered" && (
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-ink-2">{o.source === "shop" ? <b>Sold in the shop</b> : <>Delivered by <b>{byWakilni(o) ? "Wakilni" : others[o.id] ? others[o.id].company || "another company" : "me"}</b></>}</span>
                      {byWakilni(o) && (
                        <Link href="/admin/wakilni" className={`rounded-full px-2 py-0.5 text-xs font-semibold ${o.wakilni_paid_at ? "bg-[#25d366]/15 text-[#128c4a]" : "bg-[#f59e0b]/20 text-[#a86400]"}`}>
                          {o.wakilni_paid_at ? "Wakilni paid" : `Wakilni owes ${money(netOf(o))}`}
                        </Link>
                      )}
                      {o.source !== "shop" && <form action={setOrderStatusAction}>
                        <input type="hidden" name="id" value={o.id} />
                        <input type="hidden" name="status" value="delivered" />
                        <input type="hidden" name="courier" value={byWakilni(o) ? "self" : "wakilni"} />
                        <button className="text-xs text-ink-3 underline">{byWakilni(o) ? "I delivered it" : "Wakilni delivered it"}</button>
                      </form>}
                    </span>
                  )}
                  {o.status === "delivered" && o.source !== "shop" && !byWakilni(o) && (
                    <form action={deliveryDetailsAction} className="flex w-full flex-wrap items-end gap-2 rounded-xl bg-surface-2 p-2 text-xs">
                      <input type="hidden" name="id" value={o.id} />
                      <label className="flex flex-col gap-0.5 font-semibold text-ink-3">Delivered by
                        <select name="by" defaultValue={others[o.id] ? "other" : "me"} className="input py-1 text-sm">
                          <option value="me">Me</option>
                          <option value="other">Another company</option>
                        </select>
                      </label>
                      <label className="flex flex-col gap-0.5 font-semibold text-ink-3">Company (if another)
                        <input name="company" defaultValue={others[o.id]?.company ?? ""} placeholder="e.g. Toters" className="input py-1 text-sm" style={{ width: "9rem" }} />
                      </label>
                      <label className="flex flex-col gap-0.5 font-semibold text-ink-3">Customer paid delivery $
                        <input name="fee" type="number" min="0" step="0.01" inputMode="decimal" defaultValue={o.delivery_fee} className="input py-1 text-right text-sm" style={{ width: "6rem" }} />
                      </label>
                      <label className="flex flex-col gap-0.5 font-semibold text-ink-3">Company charged me $
                        <input name="charged" type="number" min="0" step="0.01" inputMode="decimal" defaultValue={others[o.id]?.cost ?? ""} placeholder="0" className="input py-1 text-right text-sm" style={{ width: "6rem" }} />
                      </label>
                      <button className="btn px-2 py-1 text-xs">Save</button>
                    </form>
                  )}
                  {(o.status === "cancelled" || (o.status === "delivered" && !(byWakilni(o) && !o.wakilni_paid_at))) && (
                    <form action={deleteOrderAction} className="ml-auto"><input type="hidden" name="id" value={o.id} /><DeleteOrderButton number={o.number} /></form>
                  )}
                </div>
              </article>
            );
          })}
          {!shown.length && <p className="py-12 text-center text-ink-3">{orders.length ? "Nothing here." : "No orders yet."}</p>}
        </div>
      </main>
    </>
  );
}
