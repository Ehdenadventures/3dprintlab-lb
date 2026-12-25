import Link from "next/link";
import type { Metadata } from "next";
import Logo from "@/components/Logo";
import PostMedia from "@/components/PostMedia";
import { InstagramIcon, WhatsAppIcon } from "@/components/Icons";
import { getPosts, getProducts } from "@/lib/data";
import { priceLabel } from "@/lib/stock";
import { instagramUrl, site, whatsappLink } from "@/lib/site";

export const revalidate = 60;
export const metadata: Metadata = {
  title: "Shop our Instagram",
  description: `Shop the 3D printed items from our Instagram @${site.instagram}. Tap a video or post to order, cash on delivery all over Lebanon.`,
  alternates: { canonical: "/ig" },
};

/** The page the Instagram bio links to: one big card per Reel or post, in the order set in admin. */
export default async function InstagramShop() {
  const [posts, products] = await Promise.all([getPosts(), getProducts()]);
  const cards = posts
    .map((post) => {
      const items = post.product_ids.map((id) => products.find((p) => p.id === id)).filter((p) => !!p);
      if (!items.length) return null;
      // One product: go straight to its page. Several: the post's page lists them.
      const one = items.length === 1 ? items[0] : null;
      return {
        id: post.id,
        image: post.image,
        cover: post.cover,
        title: post.title || one?.name || "Shop this post",
        sub: one ? priceLabel(one) : `${items.length} items`,
        href: one ? `/p/${one.slug}` : `/ig/${post.number}`,
      };
    })
    .filter((c) => !!c);
  const wa = whatsappLink("Hi 3D PrintLab LB, I saw your Instagram and I have a question");

  return (
    <div className="mx-auto max-w-xl pt-6 pb-10">
      <div className="flex flex-col items-center text-center">
        <Logo height={30} />
        <p className="mt-2 text-sm text-ink-2">{site.tagline}. Cash on delivery all over Lebanon.</p>
        <a href={instagramUrl} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-accent">
          <InstagramIcon className="h-4 w-4" /> @{site.instagram}
        </a>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <Link href="/" className="btn btn-primary w-full justify-center">Shop all products</Link>
        {wa ? (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="btn w-full justify-center gap-2 hover:brightness-105" style={{ background: "#25D366", borderColor: "#25D366", color: "#fff" }}>
            <WhatsAppIcon className="h-5 w-5" /> WhatsApp us
          </a>
        ) : (
          <Link href="/custom" className="btn w-full justify-center">Custom order</Link>
        )}
      </div>

      <h1 className="mt-7 text-center text-lg font-bold">Seen it in our videos? Tap to order</h1>
      {cards.length ? (
        <div className="mt-3 grid grid-cols-2 gap-3">
          {cards.map((c) => (
            <Link key={c.id} href={c.href} className="group overflow-hidden rounded-2xl border border-line bg-surface transition hover:border-ink-3">
              <div className="aspect-[4/5] overflow-hidden bg-surface-2">
                <PostMedia src={c.image} poster={c.cover} alt={c.title} lazy still sizes="(min-width: 640px) 280px, 50vw" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
              </div>
              <div className="p-3">
                <p className="line-clamp-2 font-semibold leading-snug">{c.title}</p>
                <p className="mt-0.5 text-sm text-ink-3">{c.sub}</p>
                <span className="mt-2 block rounded-full bg-accent py-1.5 text-center text-sm font-semibold text-accent-ink">Shop now</span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <p className="mt-6 text-center text-ink-2">New videos are coming soon.</p>
      )}

      <div className="mt-6 grid gap-2">
        <Link href="/custom" className="btn w-full justify-center">Want something custom? Ask us</Link>
      </div>
    </div>
  );
}
