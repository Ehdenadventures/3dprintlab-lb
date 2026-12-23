import { requireAdmin } from "@/lib/auth";
import { getProducts } from "@/lib/data";
import { site } from "@/lib/site";
import AdminNav from "../../AdminNav";
import OrderForm from "./OrderForm";

export const dynamic = "force-dynamic";

export default async function NewOrder({ searchParams }: { searchParams: Promise<{ source?: string }> }) {
  await requireAdmin();
  const { source } = await searchParams;
  const products = (await getProducts({ includeHidden: true }))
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
        <OrderForm products={products} deliveryFee={site.deliveryFee} initialSource={source === "shop" ? "shop" : undefined} />
      </main>
    </>
  );
}
