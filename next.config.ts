import type { NextConfig } from "next";

// Build normal (standalone). Build para GitHub Pages:
// NEXT_OUTPUT=export NEXT_PUBLIC_BASE_PATH=/damas npm exec next build
const nextConfig: NextConfig = {
  output: process.env.NEXT_OUTPUT === "export" ? "export" : "standalone",
  distDir: process.env.NEXT_DIST_DIR || ".next",
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  typescript: {
    ignoreBuildErrors: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
