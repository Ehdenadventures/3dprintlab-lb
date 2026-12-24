import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getOrders, getWakilniCharges } from "@/lib/data";
import { money } from "@/lib/site";
import type { Order, WakilniCharge } from "@/lib/types";
import { byWakilni, defaultFeeFor, defaultWakilniFee, feeOf, netOf, onTheWayOrders, isLbp, openCharges, owedOrders, sum, sumCharges, sumLbp } from "@/lib/wallet";
import AdminNav from "../AdminNav";
import { addWakilniChargeAction, deleteWakilniChargeAction, wakilniChargeUnpaidAction, wakilniFeeAction, wakilniPaidAction, wakilniUnpaidAction } from "../actions";

export const dynamic = "force-dynamic";

/** A charge as it reads on the cashbox: "−$12" for a fee, "+$4" for money added. */
const chargeMoney = (c: WakilniCharge) => (isLbp(c) ? `${money(Math.abs(c.amount))} in LBP` : `${c.amount > 0 ? "−" : "+"}${money(Math.abs(c.amount))}`);

/** "$54" or, when part came in LBP, "$50 cash + $4 in LBP". */
const splitLbp = (total: number, lbp: number) => (lbp > 0 ? `${money(Math.round((total - lbp) * 100) / 100)} cash + ${money(lbp)} in LBP` : "");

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
  const charges = await getWakilniCharges();
  const open = openCharges(charges);
  const paidCharges = charges.filter((c) => c.paid_at);
  const owedTotal = Math.round((sum(owed, netOf) - sumCharges(open)) * 100) / 100;
  const paidTotal = Math.round((sum(paid, netOf) - sumCharges(paidCharges)) * 100) / 100;
  const payouts = new Map<string, { orders: Order[]; charges: WakilniCharge[] }>();
  const slot = (d: string) => payouts.get(d) ?? payouts.set(d, { orders: [], charges: [] }).get(d)!;
  for (const o of paid) slot(day(o.wakilni_paid_at!)).orders.push(o);
  for (const c of paidCharges) slot(day(c.paid_at!)).charges.push(c);
  const payoutNet = (p: { orders: Order[]; charges: WakilniCharge[] }) => Math.round((sum(p.orders, netOf) - sumCharges(p.charges)) * 100) / 100;
  const today = day(new Date().toISOString());

  return (
    <>
      <AdminNav active="wakilni" />
      <main className="mx-auto max-w-4xl px-4 py-6">
        <h1 className="text-2xl font-bold">Wakilni wallet</h1>
        <p className="text-sm text-ink-3">Cash Wakilni collected from your customers, minus what Wakilni keeps per delivery ({money(defaultWakilniFee())} all over Lebanon, as in Wakilni&apos;s contract, or the order&apos;s own delivery fee when that is higher, unless you change it on an order), minus other charges on its cashbox.</p>

        {needsSql && (
          <p className="mt-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink-2">
            One step left: run <b>supabase/migrations/008_wakilni_wallet.sql</b> once in Supabase → SQL Editor. Until then payouts and fees can&apos;t be saved.
          </p>
        )}

        <section className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border-2 border-accent bg-accent-soft p-4">
            <p className="text-sm font-semibold text-accent">Wakilni owes you</p>
            <p className="text-3xl font-extrabold">{money(owedTotal)}</p>
            <p className="text-xs text-ink-2">{owed.length} delivered order{owed.length === 1 ? "" : "s"} · {money(sum(owed, (o) => o.total))} collected − {money(sum(owed, feeOf))} delivery fees{sumCharges(open) !== 0 && <> − {money(sumCharges(open))} other charges</>}{sumLbp(open) > 0 && <> · {splitLbp(owedTotal, sumLbp(open))}</>}</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm font-semibold text-ink-2">On the way</p>
            <p className="text-2xl font-bold">{money(sum(coming, netOf))}</p>
            <p className="text-xs text-ink-3">{coming.length} order{coming.length === 1 ? "" : "s"} with Wakilni, not delivered yet</p>
          </div>
          <div className="rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm font-semibold text-ink-2">Paid to you so far</p>
            <p className="text-2xl font-bold">{money(paidTotal)}</p>
            {sumLbp(paidCharges) > 0 && <p className="text-xs text-ink-2">{splitLbp(paidTotal, sumLbp(paidCharges))}</p>}
            <p className="text-xs text-ink-3">{paid.length} order{paid.length === 1 ? "" : "s"} in {payouts.size} payment{payouts.size === 1 ? "" : "s"}</p>
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-line bg-surface p-4">
          <h2 className="font-bold">Waiting for Wakilni to pay</h2>
          {owed.length || open.length ? (
            <>
              <p className="mt-1 text-sm text-ink-3">When Wakilni pays you, leave ticked the orders and charges on its cashbox and press the button. Change the fee on an order if Wakilni kept a different amount.</p>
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
                    {open.map((c) => (
                      <tr key={c.id} className="border-t border-line">
                        <td className="py-2 pr-2"><input type="checkbox" name="charge" value={c.id} form="payout" defaultChecked aria-label={`Paid: ${c.label}`} className="h-4 w-4" /></td>
                        <td className="pr-2" colSpan={3}>
                          {c.label} <span className="text-xs text-ink-3">· {nice(c.date)}</span>
                          <form action={deleteWakilniChargeAction} className="inline"><input type="hidden" name="id" value={c.id} /><button className="ml-2 text-xs text-ink-3 underline hover:text-bad">Remove</button></form>
                        </td>
                        <td className="text-right font-bold">{chargeMoney(c)}</td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-line font-bold">
                      <td></td><td className="py-2" colSpan={3}>Total</td><td className="text-right">{money(owedTotal)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <form id="payout" action={wakilniPaidAction} className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
                <label className="text-sm text-ink-2">Paid on <input type="date" name="date" defaultValue={today} max={today} className="input ml-1 py-1.5 text-sm" /></label>
                <button className="btn btn-primary py-1.5 text-sm">Wakilni paid the ticked lines</button>
              </form>
            </>
          ) : (
            <p className="mt-2 text-sm text-ink-3">Nothing owed. Orders show here once you mark them <b>Delivered by Wakilni</b> in <Link href="/admin" className="underline">Orders</Link>.</p>
          )}
        </section>

        <section className="mt-6 rounded-2xl border border-line bg-surface p-4">
          <h2 className="font-bold">Other Wakilni charges</h2>
          <p className="mt-1 text-sm text-ink-3">Lines on Wakilni&apos;s cashbox that aren&apos;t a delivery, like the annual service fee. They come off what Wakilni owes you. Use a minus amount for money added. A line with &quot;LBP&quot; in its name (dollars Wakilni paid you in LBP instead) doesn&apos;t come off: it counts as part of the payment.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              { label: "Annual service fee", amount: 12 },
              { label: "Returned order (half the delivery fee)", amount: 2.5 },
              { label: "Failed delivery (customer not available)", amount: 5 },
            ].map((q) => (
              <form key={q.label} action={addWakilniChargeAction}>
                <input type="hidden" name="label" value={q.label} />
                <input type="hidden" name="amount" value={q.amount} />
                <input type="hidden" name="date" value={today} />
                <button className="btn py-1.5 text-sm">+ {q.label} {money(q.amount)}</button>
              </form>
            ))}
          </div>
          <form action={addWakilniChargeAction} className="mt-3 flex flex-wrap items-end gap-2">
            <label className="text-sm text-ink-2">What
              <input name="label" required list="charge-labels" placeholder="Annual service fee" className="input mt-1 py-1.5 text-sm" style={{ width: "16rem" }} />
            </label>
            <datalist id="charge-labels">
              <option value="Annual service fee" />
              <option value="Paid in LBP (exchange rounding)" />
            </datalist>
            <label className="text-sm text-ink-2">Amount ($)
              <input name="amount" type="number" step="0.01" required inputMode="decimal" className="input mt-1 py-1.5 text-sm" style={{ width: "7rem" }} />
            </label>
            <label className="text-sm text-ink-2">Date
              <input name="date" type="date" defaultValue={today} className="input mt-1 py-1.5 text-sm" style={{ width: "10rem" }} />
            </label>
            <button className="btn py-1.5 text-sm">Add charge</button>
          </form>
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
              {[...payouts.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([d, p]) => (
                <div key={d}>
                  <p className="flex justify-between border-b border-line pb-1 font-semibold"><span>{nice(d)}</span><span>{money(payoutNet(p))}{sumLbp(p.charges) > 0 && <span className="ml-2 text-sm font-normal text-ink-3">({splitLbp(payoutNet(p), sumLbp(p.charges))})</span>}</span></p>
                  <ul className="mt-1 space-y-1 text-sm">
                    {p.charges.map((c) => (
                      <li key={c.id} className="flex items-center justify-between gap-3">
                        <span>{c.label}</span>
                        <span className="flex items-center gap-3">
                          {chargeMoney(c)}
                          <form action={wakilniChargeUnpaidAction}><input type="hidden" name="id" value={c.id} /><button className="text-xs text-ink-3 underline hover:text-bad">Undo</button></form>
                        </span>
                      </li>
                    ))}
                    {p.orders.map((o) => (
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
