import type { Order } from "./types";

/** What Wakilni keeps per delivery unless an order says otherwise. Set WAKILNI_FEE_USD in Vercel to change it. */
export const defaultWakilniFee = () => {
  const n = Number(process.env.WAKILNI_FEE_USD ?? process.env.NEXT_PUBLIC_DELIVERY_FEE_USD ?? 4);
  return Number.isFinite(n) && n >= 0 ? n : 4;
};

/**
 * Delivered by Wakilni: marked so, or not marked as delivered by hand and either sent to Wakilni or delivered
 * to an address (orders marked Delivered from the stage menu, or before the wallet existed, count as Wakilni).
 */
export const byWakilni = (o: Order) =>
  o.courier ? o.courier === "wakilni" : o.delivery_status === "sent" || (o.status === "delivered" && !!o.address?.trim());

export const feeOf = (o: Order) => (o.wakilni_fee ?? defaultWakilniFee());

/** Cash Wakilni collected for the order, minus what it keeps. */
export const netOf = (o: Order) => Math.round((o.total - feeOf(o)) * 100) / 100;

/** Delivered by Wakilni and not paid out yet. */
export const owedOrders = (orders: Order[]) =>
  orders.filter((o) => o.status === "delivered" && byWakilni(o) && !o.wakilni_paid_at);

/** Sent with Wakilni but not delivered yet (cash still on its way). */
export const onTheWayOrders = (orders: Order[]) =>
  orders.filter((o) => byWakilni(o) && ["awaiting_pickup", "picked_up"].includes(o.status));

export const sum = (orders: Order[], f: (o: Order) => number) => Math.round(orders.reduce((a, o) => a + f(o), 0) * 100) / 100;
