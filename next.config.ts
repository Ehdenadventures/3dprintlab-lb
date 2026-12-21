import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Photos from Supabase Storage are shrunk by Vercel and cached there, so Supabase sends each original
    // only once instead of to every visitor (see src/lib/img.ts). Few sizes = few conversions, which keeps
    // well inside Vercel's free 5,000 image conversions a month.
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" }],
    deviceSizes: [640, 1080, 1600],
    imageSizes: [256, 384],
    formats: ["image/webp"],
    qualities: [75],
    // Uploaded files never change (each upload gets a new name), so keep shrunk copies for at least 31 days.
    minimumCacheTTL: 2678400,
  },
};

export default nextConfig;
