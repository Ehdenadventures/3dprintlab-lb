import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import ProductCard from "@/components/ProductCard";
import { getCategories, getCategoryBySlug, getProducts } from "@/lib/data";
import { cover } from "@/components/ProductCard";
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
  const groups = [
    { c: cat, items: products.filter((p) => p.category_id === cat.id) },
    ...subs.map((s) => ({ c: s, items: products.filter((p) => p.category_id === s.id) })),
  ].filter((g) => g.items.length);

  const crumbs = [
    { name: "Home", path: "/" },
    ...(parent ? [{ name: parent.name, path: `/c/${parent.slug}` }] : []),
    { name: cat.name, path: `/c/${cat.slug}` },
  ];

  return (
    <div className="pt-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={ldJson([categoryJsonLd(cat, groups.flatMap((g) => g.items)), breadcrumbJsonLd(crumbs)])} />
      <nav className="text-sm text-ink-3" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-ink">Home</Link>
        {parent && <> / <Link href={`/c/${parent.slug}`} className="hover:text-ink">{parent.name}</Link></>}
      </nav>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{cat.name}</h1>
      {cat.description && <p className="mt-1 text-ink-2">{cat.description}</p>}

      {subs.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2">
          {subs.map((s) => (
            <a key={s.id} href={`#${s.slug}`} className="rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium hover:border-ink-3">{s.name}</a>
          ))}
        </div>
      )}

      {groups.map(({ c, items }) => (
        <section key={c.id} id={c.slug} className="mt-10 scroll-mt-28">
          {c.id !== cat.id && <h2 className="mb-4 text-xl font-bold">{c.name}</h2>}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
            {items.map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
        </section>
      ))}
      {!groups.length && <p className="mt-10 text-ink-3">No items here yet.</p>}
    </div>
  );
}
