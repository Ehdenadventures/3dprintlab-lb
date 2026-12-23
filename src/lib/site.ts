// Shop settings. Change them in .env (or in Vercel > Settings > Environment Variables).
const env = (k: string, d = "") => process.env[k] || d;

export const site = {
  name: "3D PrintLab LB",
  tagline: "Designed and 3D printed in Lebanon",
  // The address the shop is served on. Vercel sends 3dprintlab-lb.com to www, so Google must be told the www
  // address in canonical links and the sitemap. Set here so an old Vercel setting can't override it.
  url: "https://www.3dprintlab-lb.com",
  // WhatsApp number in international format without + or spaces, e.g. 96170123456
  // Shop WhatsApp (country code + number, no + or spaces). Set here so an old Vercel setting can't override it.
  whatsapp: "96179499268",
  // Instagram username (no @). Set here so an old Vercel setting can't override it.
  instagram: "3dprintlab.lb",
  facebook: env("NEXT_PUBLIC_FACEBOOK_URL"),
  tiktok: env("NEXT_PUBLIC_TIKTOK_URL"),
  // Where the shop is and its phone, for Google. Keep these exactly as on the Google Business Profile.
  address: {
    street: env("NEXT_PUBLIC_SHOP_STREET", "Main street"),
    locality: env("NEXT_PUBLIC_SHOP_TOWN", "Zgharta"),
    region: env("NEXT_PUBLIC_SHOP_REGION"),
  },
  phone: "+961 79 499 268",
  currency: "USD",
  deliveryFee: Number(env("NEXT_PUBLIC_DELIVERY_FEE_USD", "5")),
};

// Free delivery offer: orders with at least `minItems` items (any products) ship free until `ends`.
// Beirut is UTC+2 in winter, so this ends at midnight Sunday night 20 Dec 2026, Beirut time.
export const freeDeliveryOffer = {
  minItems: 3,
  ends: "2026-12-20T23:59:59+02:00",
  endsLabel: "Sunday 20 Dec at midnight",
};

export const offerActive = (now = Date.now()) => now <= Date.parse(freeDeliveryOffer.ends);

/** Delivery fee for an order with this many items, after the free delivery offer. */
export const deliveryFeeFor = (itemCount: number, now = Date.now()) =>
  offerActive(now) && itemCount >= freeDeliveryOffer.minItems ? 0 : site.deliveryFee;

// Extra products always offered on a product page ("Add these too"), by product link name (/p/<name>).
export const alsoBuy: Record<string, string[]> = {
  "ski-clamp": ["cycling-organizer-white", "hexa-medal-display-set-of-5"],
};

// Videos shown on a product page, by product link name. Files live in public/video.
export const productVideos: Record<string, { src: string; poster: string; title?: string }> = {
  "ski-clamp": { src: "/video/ski-clamp.mp4", poster: "/video/ski-clamp.jpg", title: "See it on the slopes" },
  "cycling-organizer-white": { src: "/video/cycling-organizer.mp4", poster: "/video/cycling-organizer.jpg", title: "See it on the wall" },
  "soft-flask-dryer": { src: "/video/hydration-drying-rack.mp4", poster: "/video/hydration-drying-rack.jpg", title: "See it dry" },
  "hydration-drying-rack-3items": { src: "/video/hydration-drying-rack.mp4", poster: "/video/hydration-drying-rack.jpg", title: "See it dry" },
};

export const whatsappLink = (text: string) =>
  site.whatsapp ? `https://wa.me/${site.whatsapp}?text=${encodeURIComponent(text)}` : "";

export const instagramUrl = `https://www.instagram.com/${site.instagram}/`;

export const money = (n: number) => `$${(Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, "")}`;
