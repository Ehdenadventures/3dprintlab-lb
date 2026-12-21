import type { Order } from "./types";

/** Wakilni raised its fee from $4 to $5 on this day (Beirut time). Orders placed before it keep the old $4. */
export const WAKILNI_FEE_CHANGED = "2026-12-21T00:00:00+02:00";
const OLD_WAKILNI_FEE = 4;

/** What Wakilni keeps per delivery now, unless an order says otherwise. Set WAKILNI_FEE_USD in Vercel to change it. */
export const defaultWakilniFee = () => {
  const n = Number(process.env.WAKILNI_FEE_USD ?? process.env.NEXT_PUBLIC_DELIVERY_FEE_USD ?? 5);
  return Number.isFinite(n) && n >= 0 ? n : 5;
};

/** The default fee for one order: the old $4 for orders placed before the change, the current fee after. */
export const defaultFeeFor = (o: Order) =>
  new Date(o.created_at).getTime() < new Date(WAKILNI_FEE_CHANGED).getTime() ? OLD_WAKILNI_FEE : defaultWakilniFee();

/**
 * Delivered by Wakilni: marked so, or not marked as delivered by hand and either sent to Wakilni or delivered
 * to an address (orders marked Delivered from the stage menu, or before the wallet existed, count as Wakilni).
 */
export const byWakilni = (o: Order) =>
  o.courier ? o.courier === "wakilni" : o.delivery_status === "sent" || (o.status === "delivered" && !!o.address?.trim());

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
