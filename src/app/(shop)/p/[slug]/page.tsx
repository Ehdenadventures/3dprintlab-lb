import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import AddToCart from "@/components/AddToCart";
import ProductCard, { cover } from "@/components/ProductCard";
import ProductMedia from "@/components/ProductMedia";
import FreeDeliveryNote from "@/components/FreeDeliveryNote";
import LivePrice from "@/components/LivePrice";
import { ColourProvider } from "@/components/ColourContext";
import { WhatsAppIcon } from "@/components/Icons";
import { getCategories, getProductBySlug, getProductSeo, getProducts } from "@/lib/data";
import { DEFAULT_SHARE_IMAGE, breadcrumbJsonLd, ldJson, productDescription, productJsonLd, productTitle } from "@/lib/seo";
import { alsoBuy, productVideos, site, whatsappLink } from "@/lib/site";
import { isSoldOut, priceLabel } from "@/lib/stock";
import { imgProps } from "@/lib/img";

export const revalidate = 60;
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await getProductBySlug((await params).slug);
  if (!p) return {};
  const [cats, seo] = await Promise.all([getCategories(), getProductSeo(p.id)]);
  const cat = cats.find((c) => c.id === p.category_id);
  const title = productTitle(p, seo);
  const description = productDescription(p, cat, seo);
  const images = p.media.filter((m) => m.type === "image").slice(0, 4).map((m) => ({ url: m.url, alt: p.name }));
  return {
    title,
    description,
    alternates: { canonical: `/p/${p.slug}` },
    openGraph: { title, description, url: `/p/${p.slug}`, images: images.length ? images : [DEFAULT_SHARE_IMAGE] },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [p, cats, all] = await Promise.all([getProductBySlug(slug), getCategories(), getProducts()]);
  if (!p) notFound();
  const seo = await getProductSeo(p.id);
  const cat = cats.find((c) => c.id === p.category_id);
  const parent = cat?.parent_id ? cats.find((c) => c.id === cat.parent_id) : null;
  const extras = (alsoBuy[p.slug] ?? []).map((s) => all.find((x) => x.slug === s)).filter((x): x is NonNullable<typeof x> => !!x && x.id !== p.id);
  const related = all.filter((x) => x.category_id === p.category_id && x.id !== p.id && !extras.some((e) => e.id === x.id)).slice(0, 4);
  const video = productVideos[p.slug];
  const ask = whatsappLink(`Hi ${site.name}, I have a question about "${p.name}" (${site.url}/p/${p.slug})`);

  const crumbs = [
    { name: "Home", path: "/" },
    ...(parent ? [{ name: parent.name, path: `/c/${parent.slug}` }] : []),
    ...(cat ? [{ name: cat.name, path: parent ? `/c/${parent.slug}#${cat.slug}` : `/c/${cat.slug}` }] : []),
    { name: p.name, path: `/p/${p.slug}` },
  ];

  return (
    <div className="pt-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={ldJson([productJsonLd(p, cat, parent, seo), breadcrumbJsonLd(crumbs)])} />
      <nav className="text-sm text-ink-3" aria-label="Breadcrumb">
        <Link href="/" className="hover:text-ink">Home</Link>
        {parent && <> / <Link href={`/c/${parent.slug}`} className="hover:text-ink">{parent.name}</Link></>}
        {cat && <> / <Link href={`/c/${(parent ?? cat).slug}#${cat.slug}`} className="hover:text-ink">{cat.name}</Link></>}
      </nav>
      <ColourProvider initial={p.variants.find((v) => v.stock !== 0)?.name ?? ""} initialMaterial={p.materials[0]?.name ?? ""} initialSize={p.sizes[0]?.name ?? ""}>
      <div className="mt-4 grid gap-8 md:grid-cols-2">
        <ProductMedia media={p.media} name={p.name} colourImages={Object.fromEntries(p.variants.filter((v) => v.image).map((v) => [v.name, v.image!]))} colourHex={Object.fromEntries(p.variants.map((v) => [v.name, v.hex]))} />
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">{p.name}</h1>
          <LivePrice p={{ price: p.price, variants: p.variants, materials: p.materials, sizes: p.sizes }} />
          <p className="mt-4 whitespace-pre-line text-ink-2">{p.description}</p>
          {!p.variants.length && p.stock !== null && p.stock > 0 && p.stock <= 5 && (
            <p className="mt-3 text-sm font-semibold text-[#c44a16] dark:text-pink">Only {p.stock} left</p>
          )}
          {isSoldOut(p) ? (
            <p className="mt-6 rounded-xl bg-surface-2 px-4 py-3 font-semibold">Sold out for now. Message us on WhatsApp and we can print one for you.</p>
          ) : (
            <AddToCart productId={p.id} slug={p.slug} name={p.name} price={p.price} image={cover(p)} personalizable={p.personalizable} stock={p.stock} colours={p.variants} materials={p.materials} sizes={p.sizes} />
          )}
          <FreeDeliveryNote className="mt-6" />
          <ul className="mt-6 space-y-1 text-sm text-ink-2">
            <li>• Pay cash on delivery</li>
            <li>• Delivery all over Lebanon with Wakilni</li>
            <li>• Want another colour or size? Ask us on WhatsApp</li>
          </ul>
          {ask && (
            <a href={ask} target="_blank" rel="noopener noreferrer" className="btn mt-4">
              <WhatsAppIcon /> Ask about this item
            </a>
          )}
        </div>
      </div>
      </ColourProvider>
      {video && (
        <section className="mt-14" aria-labelledby="watch">
          <h2 id="watch" className="text-xl font-bold">{video.title ?? "See it in action"}</h2>
          <p className="mt-1 text-sm text-ink-2">Tap the video for sound.</p>
          <video src={video.src} poster={video.poster} className="mt-4 w-full max-w-sm rounded-2xl border border-line bg-surface-2"
            controls muted playsInline preload="metadata" aria-label={`${p.name} video`} />
        </section>
      )}
      {extras.length > 0 && (
        <section className="mt-14" aria-labelledby="also-buy">
          <h2 id="also-buy" className="text-xl font-bold">Add these too</h2>
          <p className="mt-1 text-sm text-ink-2">Pick one or both, they go in the same order and delivery.</p>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {extras.map((x) => {
              const img = cover(x);
              return (
                <div key={x.id} className="rounded-2xl border border-line bg-surface p-4">
                  <Link href={`/p/${x.slug}`} className="group flex items-center gap-4">
                    <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-surface-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {img && <img {...imgProps(img, "96px", 384)} alt={x.name} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />}
                    </div>
                    <div>
                      <h3 className="font-semibold leading-snug group-hover:underline">{x.name}</h3>
                      <p className="mt-1 font-bold text-accent">{priceLabel(x)}</p>
                      <p className="mt-1 text-xs text-ink-3">See photos and details</p>
                    </div>
                  </Link>
                  {isSoldOut(x) ? (
                    <p className="mt-4 rounded-xl bg-surface-2 px-4 py-3 text-sm font-semibold">Sold out for now. Ask us on WhatsApp.</p>
                  ) : (
                    <AddToCart productId={x.id} slug={x.slug} name={x.name} price={x.price} image={cover(x)} personalizable={x.personalizable} stock={x.stock} colours={x.variants} materials={x.materials} sizes={x.sizes} />
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
      {related.length > 0 && (
        <section className="mt-14">
          <h2 className="mb-4 text-xl font-bold">More in {cat?.name}</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
            {related.map((x) => <ProductCard key={x.id} p={x} />)}
          </div>
        </section>
      )}
    </div>
  );
}
