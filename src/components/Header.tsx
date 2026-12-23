import Link from "next/link";
import { getCategories } from "@/lib/data";
import { instagramUrl, site } from "@/lib/site";
import { InstagramIcon } from "./Icons";
import CartButton from "./CartButton";
import Logo from "./Logo";

export default async function Header() {
  const cats = await getCategories();
  const top = cats.filter((c) => !c.parent_id);
  const subsOf = (id: string) => cats.filter((c) => c.parent_id === id);
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3">
        <Link href="/" aria-label={`${site.name} home`}>
          <Logo height={28} />
        </Link>
        <nav className="ml-auto hidden items-center gap-1 md:flex" aria-label="Categories">
          {top.map((c) => {
            const subs = subsOf(c.id);
            if (!subs.length)
              return (
                <Link key={c.id} href={`/c/${c.slug}`} className="rounded-lg px-3 py-2 text-sm font-medium text-ink-2 hover:bg-surface-2 hover:text-ink">
                  {c.name}
                </Link>
              );
            // Hover (or keyboard focus) opens a list of its subcategories.
            return (
              <div key={c.id} className="group relative">
                <Link href={`/c/${c.slug}`} aria-haspopup="true" className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-ink-2 group-hover:bg-surface-2 group-hover:text-ink">
                  {c.name}
                  <svg aria-hidden viewBox="0 0 20 20" className="h-3.5 w-3.5 transition group-hover:rotate-180" fill="currentColor"><path d="M5.5 7.5 10 12l4.5-4.5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </Link>
                <div className="invisible absolute left-0 top-full z-40 pt-1 opacity-0 transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                  <ul className="min-w-48 rounded-xl border border-line bg-surface p-1.5 shadow-lg">
                    {subs.map((s) => (
                      <li key={s.id}>
                        <Link href={`/c/${s.slug}`} className="block whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-ink-2 hover:bg-surface-2 hover:text-ink">
                          {s.name}
                        </Link>
                      </li>
                    ))}
                    <li className="mt-1 border-t border-line pt-1">
                      <Link href={`/c/${c.slug}`} className="block whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold text-accent hover:bg-surface-2">
                        All {c.name}
                      </Link>
                    </li>
                  </ul>
                </div>
              </div>
            );
          })}
          <Link href="/custom" className="rounded-lg px-3 py-2 text-sm font-medium text-ink-2 hover:bg-surface-2 hover:text-ink">
            Custom orders
          </Link>
        </nav>
        <div className="ml-auto flex items-center gap-1 md:ml-2">
          <a
            href={instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Instagram @${site.instagram}`}
            title={`@${site.instagram} on Instagram`}
            className="rounded-lg p-2 text-ink-2 hover:bg-surface-2 hover:text-ink"
          >
            <InstagramIcon className="h-6 w-6" />
          </a>
          <CartButton />
        </div>
      </div>
      <nav className="flex gap-1 overflow-x-auto px-4 pb-2 md:hidden" aria-label="Categories">
        {top.map((c) => (
          <Link key={c.id} href={`/c/${c.slug}`} className="shrink-0 rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium">
            {c.name}
          </Link>
        ))}
        <Link href="/custom" className="shrink-0 rounded-full border border-line bg-surface px-3 py-1.5 text-sm font-medium">
          Custom orders
        </Link>
      </nav>
    </header>
  );
}
