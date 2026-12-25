/* eslint-disable @next/next/no-img-element */
import { imgProps } from "@/lib/img";

/** True when a post's media link is a video (mp4, webm, mov, m4v). */
export const isVideoUrl = (url: string) => /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url);

/**
 * An Instagram post's picture, or its video playing silently on a loop.
 * `still` (for grids of posts): a video shows its first frame with a play mark and does not play,
 * so a page of many posts doesn't download every whole video. The full video plays on the post's own page.
 * `poster`: a video's cover picture, shown in place of its first frame (and before it starts playing).
 */
export default function PostMedia({ src, alt, className, lazy, still, poster, sizes = "(min-width: 768px) 40vw, 100vw" }: {
  src: string; alt: string; className?: string; lazy?: boolean; still?: boolean; poster?: string; sizes?: string;
}) {
  if (isVideoUrl(src)) {
    if (still)
      return (
        <span className="relative block h-full w-full">
          {poster
            ? <img {...imgProps(poster, sizes)} alt={alt} loading={lazy ? "lazy" : undefined} className={className} />
            : <video src={`${src}#t=0.1`} aria-label={alt} className={className} muted playsInline preload="metadata" />}
          <span aria-hidden className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-sm text-white">▶</span>
        </span>
      );
    return <video src={`${src}#t=0.1`} poster={poster} aria-label={alt} className={className} muted loop autoPlay playsInline preload="metadata" />;
  }
  return <img {...imgProps(src, sizes)} alt={alt} loading={lazy ? "lazy" : undefined} className={className} />;
}
