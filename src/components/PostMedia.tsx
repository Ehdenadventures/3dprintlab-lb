/* eslint-disable @next/next/no-img-element */
/** True when a post's media link is a video (mp4, webm, mov, m4v). */
export const isVideoUrl = (url: string) => /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url);

/** An Instagram post's picture, or its video playing silently on a loop. */
export default function PostMedia({ src, alt, className, lazy }: { src: string; alt: string; className?: string; lazy?: boolean }) {
  if (isVideoUrl(src))
    return <video src={`${src}#t=0.1`} aria-label={alt} className={className} muted loop autoPlay playsInline preload="metadata" />;
  return <img src={src} alt={alt} loading={lazy ? "lazy" : undefined} className={className} />;
}
