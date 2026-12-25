import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getPosts, getProducts } from "@/lib/data";
import { site } from "@/lib/site";
import AdminNav from "../AdminNav";
import CopyLink from "./CopyLink";
import PostMedia from "@/components/PostMedia";
import { movePostAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function PostsAdmin() {
  await requireAdmin();
  const [posts, products] = await Promise.all([getPosts({ includeHidden: true }), getProducts({ includeHidden: true })]);
  const name = (id: string) => products.find((p) => p.id === id)?.name ?? "(deleted product)";
  const host = site.url.replace(/^https?:\/\//, "");
  return (
    <>
      <AdminNav active="posts" />
      <main className="mx-auto max-w-6xl space-y-4 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Instagram posts <span className="text-base font-normal text-ink-3">({posts.length})</span></h1>
          <Link href="/admin/posts/new" className="btn btn-primary">Add post</Link>
        </div>
        <div className="rounded-2xl bg-accent-soft p-4 text-sm">
          <p className="font-semibold">Your Instagram bio link: <span className="font-mono">{host}/ig</span> <CopyLink url={`${site.url}/ig`} /></p>
          <p className="mt-1 text-ink-2">
            Put this link in your Instagram bio. It opens a page with a big card for each video or post below, plus Shop all and WhatsApp buttons.
            Add each Reel here with its cover picture and pick the product in it. A card with one product opens that product directly.
          </p>
          <p className="mt-1 text-ink-2">
            Use the <b>↑ ↓</b> buttons to set the order on the page. New posts show first. To link one video on its own (for a Story link sticker), copy the link under it.
          </p>
        </div>
        {posts.length === 0 && <p className="text-ink-2">No posts yet. Press <b>Add post</b> to add your first one.</p>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((p, i) => (
            <div key={p.id} className="overflow-hidden rounded-2xl border border-line bg-surface">
              <Link href={`/admin/posts/${p.id}`} className="block aspect-square bg-surface-2">
                {p.image && <PostMedia src={p.image} poster={p.cover} alt="" lazy still sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="h-full w-full object-cover" />}
              </Link>
              <div className="space-y-1 p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <Link href={`/admin/posts/${p.id}`} className="font-semibold hover:underline">{p.title || `Post ${p.number}`}</Link>
                  {!p.active && <span className="text-ink-3">Hidden</span>}
                </div>
                <p className="text-ink-2">{p.product_ids.map(name).join(", ")}</p>
                <p className="text-ink-3"><span className="font-mono">{host}/ig/{p.number}</span> <CopyLink url={`${site.url}/ig/${p.number}`} /></p>
                <div className="flex gap-2 pt-1">
                  {(["up", "down"] as const).map((dir) => (
                    <form key={dir} action={movePostAction}>
                      <input type="hidden" name="id" value={p.id} />
                      <input type="hidden" name="dir" value={dir} />
                      <button className="btn px-3 py-1 text-sm" disabled={dir === "up" ? i === 0 : i === posts.length - 1}
                        aria-label={dir === "up" ? "Move up" : "Move down"}>{dir === "up" ? "↑ Up" : "↓ Down"}</button>
                    </form>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
