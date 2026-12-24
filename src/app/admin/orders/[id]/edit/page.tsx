import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { getOrder, getProducts } from "@/lib/data";
import { site } from "@/lib/site";
import { byWakilni } from "@/lib/wallet";
import AdminNav from "../../../AdminNav";
import OrderForm from "../../new/OrderForm";

export const dynamic = "force-dynamic";

export default async function EditOrder({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const [o, all] = await Promise.all([getOrder(id), getProducts({ includeHidden: true })]);
  if (!o) notFound();
  const products = all
    .map((p) => ({
      id: p.id, name: p.name, price: p.price,
      colours: p.variants.map((v) => ({ name: v.name, extra: v.extra ?? 0 })),
      materials: p.materials.map((m) => ({ name: m.name, extra: m.extra })),
      sizes: p.sizes.map((s) => ({ name: s.name, price: s.price })),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <AdminNav active="orders" />
      <main className="mx-auto max-w-3xl px-4 py-6">
        <OrderForm
          products={products}
          deliveryFee={site.deliveryFee}
          order={{
            id: o.id, number: o.number, source: o.source, status: o.status,
            name: o.customer_name, phone: o.phone, city: o.city, address: o.address, notes: o.notes, delivery_fee: o.delivery_fee,
            withWakilni: o.delivery_status === "sent" || (o.status === "delivered" && byWakilni(o)),
            items: o.items.map((i) => ({
              product_id: i.product_id, name: i.name, qty: i.qty, price: i.price, printed: i.printed,
              colour: i.colour ?? "", material: i.material ?? "", size: i.size ?? "", personalization: i.personalization ?? "",
            })),
          }}
        />
      </main>
    </>
  );
}
