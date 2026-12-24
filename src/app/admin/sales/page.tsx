import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getOrderCosts, getOrders, getOtherDeliveries, getProductCosts, sizeCostKey, type OtherDelivery } from "@/lib/data";
import { money } from "@/lib/site";
import type { Order } from "@/lib/types";
import { byWakilni, feeOf, sum } from "@/lib/wallet";
import AdminNav from "../AdminNav";
import { orderCostAction } from "../actions";

export const dynamic = "force-dynamic";

type Channel = "wakilni" | "self" | "other" | "shop";

const CHANNELS: { key: Channel; label: string; hint: string }[] = [
  { key: "wakilni", label: "Delivered by Wakilni", hint: "Wakilni keeps its fee from each one" },
  { key: "self", label: "Delivered by me", hint: "You delivered it and kept the delivery fee" },
  { key: "other", label: "Another delivery company", hint: "What the company charged comes off what you keep" },
  { key: "shop", label: "Sold in the shop", hint: "Walk-ins and pick-ups, no delivery" },
];

/** An order, with the other delivery company that took it (if any) attached when the page loads. */
type WithOther = Order & { other?: OtherDelivery };
const otherOf = (o: Order) => (o as WithOther).other;

/** How a finished order reached the customer. A pick-up (no address, not Wakilni) counts as a shop sale. */
const channelOf = (o: Order): Channel =>
  o.source === "shop" ? "shop" : byWakilni(o) ? "wakilni" : otherOf(o) ? "other" : o.address?.trim() ? "self" : "shop";

/** What the delivery company kept on this order: Wakilni's fee, the other company's charge, or nothing. */
const wakilniKept = (o: Order) => {
  const c = channelOf(o);
  return c === "wakilni" ? feeOf(o) : c === "other" ? otherOf(o)!.cost : 0;
};
const youKeep = (o: Order) => Math.round((o.total - wakilniKept(o)) * 100) / 100;

/** "2026-12-23" in Beirut time. */
const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Beirut" });
const shiftDay = (d: string, n: number) => {
  const t = new Date(`${d}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};
const monthName = (ym: string) => new Date(`${ym}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

/** The periods to pick from, each as [first day, last day] in Beirut time. */
function periods(today: string) {
  const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  const month = today.slice(0, 7);
  const lastMonthEnd = shiftDay(`${month}-01`, -1);
  return [
    { key: "today", label: "Today", from: today, to: today },
    { key: "week", label: "This week", from: shiftDay(today, -weekday), to: today },
    { key: "month", label: "This month", from: `${month}-01`, to: today },
    { key: "lastmonth", label: "Last month", from: `${lastMonthEnd.slice(0, 7)}-01`, to: lastMonthEnd },
    { key: "year", label: "This year", from: `${today.slice(0, 4)}-01-01`, to: today },
    { key: "all", label: "All time", from: "0000-01-01", to: "9999-12-31" },
  ];
}

type Costs = { product: Record<string, number>; order: Record<string, number> };

/** What a sale cost you: the cost typed for the sale, else each item's product cost × qty. null = not known. */
const costOf = (o: Order, c: Costs): number | null => {
  if (c.order[o.id] !== undefined) return c.order[o.id];
  let total = 0;
  for (const i of o.items) {
    // A size's own cost if it has one, else the product's cost.
    const each = !i.product_id ? undefined : (i.size ? c.product[sizeCostKey(i.product_id, i.size)] : undefined) ?? c.product[i.product_id];
    if (each === undefined) return null;
    total += each * i.qty;
  }
  return Math.round(total * 100) / 100;
};

function totals(orders: Order[], c: Costs) {
  const costed = orders.filter((o) => costOf(o, c) !== null);
  return {
    noCost: orders.length - costed.length,
    cost: sum(costed, (o) => costOf(o, c)!),
    profit: sum(costed, (o) => youKeep(o) - costOf(o, c)!),
    count: orders.length,
    items: sum(orders, (o) => o.subtotal),
    delivery: sum(orders, (o) => o.delivery_fee),
    paid: sum(orders, (o) => o.total),
    wakilni: sum(orders, wakilniKept),
    keep: sum(orders, youKeep),
  };
}

export default async function SalesPage({ searchParams }: { searchParams: Promise<{ p?: string; added?: string; edited?: string }> }) {
  await requireAdmin();
  const { p, added, edited } = await searchParams;
  const [orders, product, order, other] = await Promise.all([getOrders(), getProductCosts(), getOrderCosts(), getOtherDeliveries()]);
  const all: WithOther[] = orders.map((o) => ({ ...o, other: other[o.id] }));
  const costs: Costs = { product, order };
  const today = day(new Date().toISOString());
  const list = periods(today);
  const period = list.find((x) => x.key === p) ?? list.find((x) => x.key === "month")!;
  const inPeriod = (o: Order) => {
    const d = day(o.created_at);
    return d >= period.from && d <= period.to;
  };
  const sold = all.filter((o) => o.status === "delivered" && inPeriod(o));
  const pending = all.filter((o) => !["delivered", "cancelled"].includes(o.status) && inPeriod(o));
  const t = totals(sold, costs);
  const byChannel = CHANNELS.map((c) => ({ ...c, ...totals(sold.filter((o) => channelOf(o) === c.key), costs) }));

  // Month by month, over everything sold.
  const months = new Map<string, Order[]>();
  for (const o of all.filter((o) => o.status === "delivered")) {
    const m = day(o.created_at).slice(0, 7);
    months.set(m, [...(months.get(m) ?? []), o]);
  }
  const monthRows = [...months.entries()].sort((a, b) => b[0].localeCompare(a[0]));

  return (
    <>
      <AdminNav active="sales" />
      <main className="mx-auto max-w-5xl px-4 py-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Sales</h1>
            <p className="text-sm text-ink-3">Everything you sold: Wakilni deliveries, your own deliveries and shop sales together.</p>
          </div>
          <Link href="/admin/orders/new?source=shop" className="btn btn-primary">+ Shop sale</Link>
        </div>
        {added && <p className="mt-3 rounded-xl border border-line bg-accent-soft px-4 py-3 text-sm">Shop sale #{added} added.</p>}
        {edited && <p className="mt-3 rounded-xl border border-line bg-accent-soft px-4 py-3 text-sm">Sale #{edited} saved.</p>}

        <nav className="mt-4 flex gap-1 overflow-x-auto border-b border-line pb-px">
          {list.map((x) => (
            <Link
              key={x.key}
              href={`/admin/sales?p=${x.key}`}
              className={`whitespace-nowrap rounded-t-lg px-3 py-2 text-sm font-semibold ${x.key === period.key ? "border-b-2 border-accent text-accent" : "text-ink-2 hover:bg-surface-2"}`}
            >
              {x.label}
            </Link>
          ))}
        </nav>

        <section className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm text-ink-3">Products sold</p>
            <p className="text-3xl font-bold">{money(t.items)}</p>
            <p className="text-xs text-ink-3">{t.count} {t.count === 1 ? "sale" : "sales"}, without delivery fees</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm text-ink-3">Customers paid</p>
            <p className="text-3xl font-bold">{money(t.paid)}</p>
            <p className="text-xs text-ink-3">products + {money(t.delivery)} delivery fees</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm text-ink-3">You keep</p>
            <p className="text-3xl font-bold">{money(t.keep)}</p>
            <p className="text-xs text-ink-3">after {money(t.wakilni)} paid to Wakilni and other delivery companies</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm text-ink-3">Profit</p>
            <p className="text-3xl font-bold">{money(t.profit)}</p>
            <p className="text-xs text-ink-3">
              what you keep − {money(t.cost)} costs
              {t.noCost > 0 && <b className="block text-[#a86400]">{t.noCost} {t.noCost === 1 ? "sale has" : "sales have"} no cost yet and {t.noCost === 1 ? "isn't" : "aren't"} in the profit</b>}
            </p>
          </div>
        </section>

        <section className="mt-4 overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full text-sm">
            <thead className="text-left text-ink-3">
              <tr className="border-b border-line">
                <th className="p-3">How it was sold</th>
                <th className="p-3 text-right">Sales</th>
                <th className="p-3 text-right">Products</th>
                <th className="p-3 text-right">Delivery fees</th>
                <th className="p-3 text-right">Customers paid</th>
                <th className="p-3 text-right">Courier kept</th>
                <th className="p-3 text-right">You keep</th>
                <th className="p-3 text-right">Costs</th>
                <th className="p-3 text-right">Profit</th>
              </tr>
            </thead>
            <tbody>
              {byChannel.map((c) => (
                <tr key={c.key} className="border-b border-line">
                  <td className="p-3"><b>{c.label}</b><br /><span className="text-xs text-ink-3">{c.hint}</span></td>
                  <td className="p-3 text-right">{c.count}</td>
                  <td className="p-3 text-right">{money(c.items)}</td>
                  <td className="p-3 text-right">{money(c.delivery)}</td>
                  <td className="p-3 text-right">{money(c.paid)}</td>
                  <td className="p-3 text-right">{c.wakilni ? `−${money(c.wakilni)}` : "—"}</td>
                  <td className="p-3 text-right font-bold">{money(c.keep)}</td>
                  <td className="p-3 text-right">{money(c.cost)}</td>
                  <td className="p-3 text-right font-bold">{money(c.profit)}{c.noCost > 0 && <span className="block text-xs font-normal text-[#a86400]">{c.noCost} without cost</span>}</td>
                </tr>
              ))}
              <tr className="font-bold">
                <td className="p-3">Total</td>
                <td className="p-3 text-right">{t.count}</td>
                <td className="p-3 text-right">{money(t.items)}</td>
                <td className="p-3 text-right">{money(t.delivery)}</td>
                <td className="p-3 text-right">{money(t.paid)}</td>
                <td className="p-3 text-right">{t.wakilni ? `−${money(t.wakilni)}` : "—"}</td>
                <td className="p-3 text-right">{money(t.keep)}</td>
                <td className="p-3 text-right">{money(t.cost)}</td>
                <td className="p-3 text-right">{money(t.profit)}</td>
              </tr>
            </tbody>
          </table>
        </section>
        <p className="mt-2 text-xs text-ink-3">
          Counts orders marked Delivered, by the day the order was placed (Beirut time). Cancelled orders aren&apos;t counted.
          {pending.length > 0 && <> {pending.length} more {pending.length === 1 ? "order" : "orders"} from this period worth {money(sum(pending, (o) => o.total))} {pending.length === 1 ? "isn't" : "aren't"} delivered yet, so {pending.length === 1 ? "it isn't" : "they aren't"} counted.</>}
          {" "}Profit = what you keep − your costs. A sale&apos;s cost comes from each product&apos;s cost (set it in Products) unless you type one for the sale below; sales with no cost are left out of the profit until you add one.
          {" "}Whether Wakilni has paid you yet is on the <Link href="/admin/wakilni" className="underline">Wakilni wallet</Link>.
        </p>

        {sold.length > 0 && (
          <section className="mt-6">
            <h2 className="font-bold">Sales in {period.label.toLowerCase()}</h2>
            <ul className="mt-2 divide-y divide-line rounded-2xl border border-line bg-surface text-sm">
              {sold.map((o) => {
                const cost = costOf(o, costs);
                return (
                <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <span>
                    <b>#{o.number}</b> · {o.customer_name}
                    <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-semibold text-ink-2">{channelOf(o) === "other" && otherOf(o)!.company ? `Delivered by ${otherOf(o)!.company}` : CHANNELS.find((c) => c.key === channelOf(o))!.label}</span>
                    <br />
                    <span className="text-ink-3">{day(o.created_at)} · {o.items.map((i) => `${i.qty} × ${i.name}${i.size ? ` (${i.size})` : ""}`).join(", ")}</span>
                    {" "}<Link href={`/admin/orders/${o.id}/edit`} className="text-xs text-ink-2 underline">Edit</Link>
                  </span>
                  <span className="flex flex-wrap items-center justify-end gap-3">
                    <span className="text-right">
                      <b>{money(o.total)}</b>
                      <span className={`block text-xs ${cost === null ? "font-semibold text-[#a86400]" : "text-ink-3"}`}>
                        {cost === null ? "No cost yet" : `Profit ${money(youKeep(o) - cost)}`}
                      </span>
                    </span>
                    <form action={orderCostAction} className="flex items-center gap-1">
                      <input type="hidden" name="id" value={o.id} />
                      <label className="text-xs text-ink-3" htmlFor={`cost-${o.id}`}>Cost $</label>
                      <input
                        id={`cost-${o.id}`} name="cost" type="number" min="0" step="0.01" inputMode="decimal"
                        defaultValue={costs.order[o.id] ?? ""} placeholder={cost === null ? "?" : String(cost)}
                        style={{ width: "5rem" }} className="input py-1 text-right text-sm"
                      />
                      <button className="btn px-2 py-1 text-xs">Save</button>
                    </form>
                  </span>
                </li>
                );
              })}
            </ul>
          </section>
        )}

        {monthRows.length > 0 && (
          <section className="mt-6 overflow-x-auto rounded-2xl border border-line bg-surface">
            <h2 className="p-3 font-bold">Month by month</h2>
            <table className="w-full text-sm">
              <thead className="text-left text-ink-3">
                <tr className="border-b border-line">
                  <th className="p-3">Month</th>
                  {CHANNELS.map((c) => <th key={c.key} className="p-3 text-right">{c.label}</th>)}
                  <th className="p-3 text-right">Customers paid</th>
                  <th className="p-3 text-right">You keep</th>
                  <th className="p-3 text-right">Profit</th>
                </tr>
              </thead>
              <tbody>
                {monthRows.map(([m, os]) => (
                  <tr key={m} className="border-b border-line last:border-0">
                    <td className="p-3 font-semibold">{monthName(m)}</td>
                    {CHANNELS.map((c) => <td key={c.key} className="p-3 text-right">{money(sum(os.filter((o) => channelOf(o) === c.key), (o) => o.total))}</td>)}
                    <td className="p-3 text-right">{money(sum(os, (o) => o.total))}</td>
                    <td className="p-3 text-right font-bold">{money(sum(os, youKeep))}</td>
                    <td className="p-3 text-right font-bold">{money(totals(os, costs).profit)}{totals(os, costs).noCost > 0 && <span className="block text-xs font-normal text-[#a86400]">{totals(os, costs).noCost} without cost</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </main>
    </>
  );
}
