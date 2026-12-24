import type { Order, WakilniCharge } from "./types";

/** What Wakilni keeps per delivery now, unless an order says otherwise. Set WAKILNI_FEE_USD in Vercel to change it. */
export const defaultWakilniFee = () => {
  const n = Number(process.env.WAKILNI_FEE_USD ?? process.env.NEXT_PUBLIC_DELIVERY_FEE_USD ?? 5);
  return Number.isFinite(n) && n >= 0 ? n : 5;
};

/**
 * The default fee for one order: Wakilni's fee ($5, as on its cashbox of 20 Dec 2026), or the order's own delivery
 * fee when that is higher (a bigger or farther delivery the customer paid more for, e.g. $12).
 */
export const defaultFeeFor = (o: Order) => Math.max(defaultWakilniFee(), Number(o.delivery_fee) || 0);

/**
 * Delivered by Wakilni: marked so, or not marked as delivered by hand and either sent to Wakilni or delivered
 * to an address (orders marked Delivered from the stage menu, or before the wallet existed, count as Wakilni).
 * A sale made in the shop is never Wakilni's.
 */
export const byWakilni = (o: Order) =>
  o.source === "shop" ? false : o.courier ? o.courier === "wakilni" : o.delivery_status === "sent" || (o.status === "delivered" && !!o.address?.trim());

export const feeOf = (o: Order) => (o.wakilni_fee ?? defaultFeeFor(o));

/** Cash Wakilni collected for the order, minus what it keeps. */
export const netOf = (o: Order) => Math.round((o.total - feeOf(o)) * 100) / 100;

/** Delivered by Wakilni and not paid out yet. */
export const owedOrders = (orders: Order[]) =>
  orders.filter((o) => o.status === "delivered" && byWakilni(o) && !o.wakilni_paid_at);

/** Sent with Wakilni but not delivered yet (cash still on its way). */
export const onTheWayOrders = (orders: Order[]) =>
  orders.filter((o) => byWakilni(o) && ["awaiting_pickup", "picked_up"].includes(o.status));

export const sum = (orders: Order[], f: (o: Order) => number) => Math.round(orders.reduce((a, o) => a + f(o), 0) * 100) / 100;

/** Cashbox lines that aren't a delivery (annual service fee, returns, part paid in LBP…), not paid yet. */
export const openCharges = (charges: WakilniCharge[]) => charges.filter((c) => !c.paid_at);

/**
 * A line for dollars Wakilni paid in LBP instead (its "Exchange Rounding Adjustment"). That's money you got,
 * so it doesn't come off what Wakilni owes: it only says how part of the payment came.
 */
export const isLbp = (c: WakilniCharge) => /\blbp\b/i.test(c.label);

/** What the charges take off what Wakilni owes (LBP lines take nothing). */
export const sumCharges = (charges: WakilniCharge[]) =>
  Math.round(charges.filter((c) => !isLbp(c)).reduce((a, c) => a + c.amount, 0) * 100) / 100;

/** Dollars paid in LBP among these lines. */
export const sumLbp = (charges: WakilniCharge[]) =>
  Math.round(charges.filter(isLbp).reduce((a, c) => a + Math.abs(c.amount), 0) * 100) / 100;
