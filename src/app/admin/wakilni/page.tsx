import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getOrders } from "@/lib/data";
import { money } from "@/lib/site";
import type { Order } from "@/lib/types";
import { byWakilni, defaultFeeFor, defaultWakilniFee, feeOf, netOf, onTheWayOrders, owedOrders, sum } from "@/lib/wallet";
import AdminNav from "../AdminNav";
import { wakilniFeeAction, wakilniPaidAction, wakilniUnpaidAction } from "../actions";

export const dynamic = "force-dynamic";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Beirut" });
const nice = (d: string) => new Date(`${d}T12:00:00+02:00`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Beirut" });

function FeeForm({ o }: { o: Order }) {
  return (
    <form action={wakilniFeeAction} className="flex items-center justify-end gap-1">
      <input type="hidden" name="id" value={o.id} />
      <span className="text-ink-3">−</span>
      <input
        name="fee" type="number" min="0" step="0.01" inputMode="decimal"
        defaultValue={o.wakilni_fee ?? ""} placeholder={String(defaultFeeFor(o))}
        aria-label={`Wakilni fee for order #${o.number}`}
        style={{ width: "5rem" }}
        className="input py-1 text-right text-sm"
      />
      <button className="btn px-2 py-1 text-xs">Save</button>
    </form>
  );
}

export default async function WakilniWalletPage() {
  await requireAdmin();
  const orders = await getOrders();
  const needsSql = orders.some((o) => (o as Order & { walletMissing?: boolean }).walletMissing);
  const owed = owedOrders(orders);
  const coming = onTheWayOrders(orders);
  const paid = orders.filter((o) => o.status === "delivered" && byWakilni(o) && o.wakilni_paid_at);
  const payouts = new Map<string, Order[]>();
  for (const o of paid) {
    const d = day(o.wakilni_paid_at!);
    payouts.set(d, [...(payouts.get(d) ?? []), o]);
  }
  const today = day(new Date().toISOString());

  return (
    <>
      <AdminNav active="wakilni" />
      <main className="mx-auto max-w-4xl px-4 py-6">
        <h1 className="text-2xl font-bold">Wakilni wallet</h1>
        <p className="text-sm text-ink-3">Cash Wakilni collected from your customers, minus what Wakilni keeps per delivery ({money(defaultWakilniFee())} unless you change it on an order).</p>

        {needsSql && (
          <p className="mt-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-2">
            One step left: run <b>supabase/migrations/008_wakilni_wallet.sql</b> once in Supabase → SQL Editor. Until then payouts and fees can&apos;t be saved.
          </p>
        )}

        <section className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border-2 border-accent bg-accent-soft p-4">
            <p className="text-sm font-semibold text-accent">Wakilni owes you</p>
            <p className="text-3xl font-extrabold">{money(sum(owed, netOf))}</p>
            <p className="text-xs text-ink-2">{owed.length} delivered order{owed.length === 1 ? "" : "s"} · {money(sum(owed, (o) => o.total))} collected − {money(sum(owed, feeOf))} fees</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm font-semibold text-ink-2">On the way</p>
            <p className="text-2xl font-bold">{money(sum(coming, netOf))}</p>
            <p className="text-xs text-ink-3">{coming.length} order{coming.length === 1 ? "" : "s"} with Wakilni, not delivered yet</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm font-semibold text-ink-2">Paid to you so far</p>
            <p className="text-2xl font-bold">{money(sum(paid, netOf))}</p>
            <p className="text-xs text-ink-3">{paid.length} order{paid.length === 1 ? "" : "s"} in {payouts.size} payment{payouts.size === 1 ? "" : "s"}</p>
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-line bg-surface p-4">
          <h2 className="font-bold">Waiting for Wakilni to pay</h2>
          {owed.length ? (
            <>
              <p className="mt-1 text-sm text-ink-3">When Wakilni pays you, leave ticked the orders it paid for and press the button. Change the fee on an order if Wakilni kept a different amount.</p>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-ink-3">
                    <tr><th className="py-1 pr-2"></th><th className="pr-2">Order</th><th className="pr-2 text-right">Collected</th><th className="pr-2 text-right">Wakilni fee</th><th className="text-right">You get</th></tr>
                  </thead>
                  <tbody>
                    {owed.map((o) => (
                      <tr key={o.id} className="border-t border-line">
                        <td className="py-2 pr-2"><input type="checkbox" name="order" value={o.id} form="payout" defaultChecked aria-label={`Paid: order #${o.number}`} className="h-4 w-4" /></td>
                        <td className="pr-2">
                          <b>#{o.number}</b> · {o.customer_name}
                          <span className="block text-xs text-ink-3">{[o.city, o.delivery_ref, nice(day(o.created_at))].filter(Boolean).join(" · ")}</span>
                        </td>
                        <td className="pr-2 text-right">{money(o.total)}</td>
                        <td className="pr-2"><FeeForm o={o} /></td>
                        <td className="text-right font-bold">{money(netOf(o))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <form id="payout" action={wakilniPaidAction} className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
                <label className="text-sm text-ink-2">Paid on <input type="date" name="date" defaultValue={today} max={today} className="input ml-1 py-1.5 text-sm" /></label>
                <button className="btn btn-primary py-1.5 text-sm">Wakilni paid the ticked orders</button>
              </form>
            </>
          ) : (
            <p className="mt-2 text-sm text-ink-3">Nothing owed. Orders show here once you mark them <b>Delivered by Wakilni</b> in <Link href="/admin" className="underline">Orders</Link>.</p>
          )}
        </section>

        {coming.length > 0 && (
          <section className="mt-6 rounded-2xl border border-line bg-surface p-4">
            <h2 className="font-bold">On the way with Wakilni</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {coming.map((o) => (
                <li key={o.id} className="flex justify-between gap-3">
                  <span><b>#{o.number}</b> · {o.customer_name} <span className="text-ink-3">· {o.status === "picked_up" ? "picked up" : "waiting for pick-up"}</span></span>
                  <span>{money(o.total)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {payouts.size > 0 && (
          <section className="mt-6 rounded-2xl border border-line bg-surface p-4">
            <h2 className="font-bold">Payments from Wakilni</h2>
            <div className="mt-2 space-y-4">
              {[...payouts.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([d, list]) => (
                <div key={d}>
                  <p className="flex justify-between border-b border-line pb-1 font-semibold"><span>{nice(d)}</span><span>{money(sum(list, netOf))}</span></p>
                  <ul className="mt-1 space-y-1 text-sm">
                    {list.map((o) => (
                      <li key={o.id} className="flex items-center justify-between gap-3">
                        <span><b>#{o.number}</b> · {o.customer_name} <span className="text-ink-3">· {money(o.total)} − {money(feeOf(o))}</span></span>
                        <span className="flex items-center gap-3">
                          {money(netOf(o))}
                          <form action={wakilniUnpaidAction}><input type="hidden" name="id" value={o.id} /><button className="text-xs text-ink-3 underline hover:text-bad">Undo</button></form>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
