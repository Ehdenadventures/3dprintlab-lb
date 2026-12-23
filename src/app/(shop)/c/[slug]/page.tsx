import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import ProductCard from "@/components/ProductCard";
import { getCategories, getCategoryBySlug, getProducts } from "@/lib/data";
import { cover } from "@/components/ProductCard";
import { CubeIcon } from "@/components/Icons";
import { imgProps } from "@/lib/img";
import { DEFAULT_SHARE_IMAGE, breadcrumbJsonLd, categoryDescription, categoryJsonLd, categoryTitle, ldJson } from "@/lib/seo";

export const revalidate = 60;
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = (await params).slug;
  const [c, cats, products] = await Promise.all([getCategoryBySlug(slug), getCategories(), getProducts()]);
  if (!c) return {};
  const parent = cats.find((x) => x.id === c.parent_id);
  const subs = cats.filter((x) => x.parent_id === c.id);
  const ids = new Set([c.id, ...subs.map((s) => s.id)]);
  const img = products.filter((p) => p.category_id && ids.has(p.category_id)).map(cover).find(Boolean);
  const title = categoryTitle(c);
  const description = categoryDescription(c, parent, subs);
  const empty = !products.some((p) => p.category_id && ids.has(p.category_id));
  return {
    title,
    description,
    alternates: { canonical: `/c/${c.slug}` },
    // An empty category is a thin page: keep it out of Google until it has products.
    ...(empty && { robots: { index: false, follow: true } }),
    openGraph: { title, description, url: `/c/${c.slug}`, images: [img ? { url: img, alt: c.name } : DEFAULT_SHARE_IMAGE] },
  };
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  const [cat, cats, products] = await Promise.all([getCategoryBySlug(slug), getCategories(), getProducts()]);
  if (!cat) notFound();
  const parent = cat.parent_id ? cats.find((c) => c.id === cat.parent_id) : null;
  const subs = cats.filter((c) => c.parent_id === cat.id);
  const own = products.filter((p) => p.category_id === cat.id);
  // Subcategories that have something to show, each with how many items it holds and a cover photo.
  const tiles = subs
    .map((s) => {
      const items = products.filter((p) => p.category_id === s.id);
      return { c: s, count: items.length, img: items.map(cover).find(Boolean) };
    })
    .filter((t) => t.count);
  const all = [...own, ...subs.flatMap((s) => products.filter((p) => p.category_id === s.id))];

  const crumbs = [
    { name: "Home", path: "/" },
    ...(parent ? [{ name: parent.name, path: `/c/${parent.slug}` }] : []),
    { name: cat.name, path: `/c/${cat.slug}` },
  ];

  return (
    <div className="pt-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={ldJson([categoryJsonLd(cat, all), breadcrumbJsonLd(crumbs)])} />
      <nav className="text-sm text-ink-3" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-ink">Home</Link>
        {parent && <> / <Link href={`/c/${parent.slug}`} className="hover:text-ink">{parent.name}</Link></>}
      </nav>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{cat.name}</h1>
      {cat.description && <p className="mt-1 text-ink-2">{cat.description}</p>}

      {tiles.length > 0 && (
        <section className="mt-8" aria-label={`${cat.name} categories`}>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
            {tiles.map(({ c, count, img }) => (
              <Link key={c.id} href={`/c/${c.slug}`} className="group relative flex aspect-[4/3] flex-col justify-end overflow-hidden rounded-2xl border border-line bg-surface-2 transition hover:border-ink-3">
                {img ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img {...imgProps(img, "(min-width: 768px) 25vw, 50vw", 1080)} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                ) : (
                  <div className="layers absolute inset-0 flex items-center justify-center pb-12 text-ink-3"><CubeIcon /></div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                <div className="relative p-3 text-white">
                  <h2 className="text-lg font-bold leading-tight">{c.name}</h2>
                  <p className="text-sm text-white/85">{count} {count === 1 ? "item" : "items"} →</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {own.length > 0 && (
        <section className="mt-10">
          {tiles.length > 0 && <h2 className="mb-4 text-xl font-bold">More in {cat.name}</h2>}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
            {own.map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
        </section>
      )}
      {!own.length && !tiles.length && <p className="mt-10 text-ink-3">No items here yet.</p>}
    </div>
  );
}
