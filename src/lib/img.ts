/**
 * Smaller pictures, less Supabase bandwidth.
 *
 * Photos uploaded in admin are the original phone photos (often 2 to 6 MB) and live in Supabase Storage.
 * Showing them as they are makes every visitor download every original from Supabase, which used up
 * the free plan's 5.5 GB of "cached egress". These helpers send Supabase photos through Vercel's image
 * optimizer instead: Vercel fetches each original from Supabase once, shrinks it to the size shown
 * (a WebP of roughly 30 to 150 KB), keeps that copy for a month or more and serves it to everyone after.
 *
 * Only Supabase Storage photos are rewritten. Local files and links to other sites stay as they are.
 * The widths here must also be listed in next.config.ts (images.deviceSizes / imageSizes).
 */
export const IMAGE_WIDTHS = [256, 384, 640, 1080, 1600] as const;

const SUPABASE_PUBLIC = /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\//i;
const PHOTO = /\.(jpe?g|png|webp|avif)(\?|#|$)/i;

/** True for a photo in Supabase Storage that Vercel can shrink. */
export const canOptimize = (url?: string | null): url is string => !!url && SUPABASE_PUBLIC.test(url) && PHOTO.test(url);

/** The address of `url` shrunk to `width` pixels wide (a width from IMAGE_WIDTHS). */
export function sized(url: string, width: number, quality = 75) {
  if (!canOptimize(url)) return url;
  return `/_next/image?url=${encodeURIComponent(url)}&w=${width}&q=${quality}`;
}

/**
 * src, srcSet and sizes for a plain <img>, so the browser picks the smallest copy that looks sharp.
 * `sizes` says how wide the picture shows on screen, e.g. "(min-width: 1024px) 25vw, 50vw" or "80px".
 * `max` caps the largest copy offered.
 */
export function imgProps(url: string | null | undefined, sizes: string, max = 1600) {
  if (!url) return { src: undefined };
  if (!canOptimize(url)) return { src: url };
  const widths = IMAGE_WIDTHS.filter((w) => w <= max);
  return {
    src: sized(url, widths[widths.length - 1]),
    srcSet: widths.map((w) => `${sized(url, w)} ${w}w`).join(", "),
    sizes,
  };
}
