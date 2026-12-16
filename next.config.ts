import type { NextConfig } from "next";

const config: NextConfig = {
  // Lets a second server (browser tests) run beside `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // PGlite ships a WASM binary and data files that must stay plain Node requires.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  turbopack: { root: __dirname },
  poweredByHeader: false,
  devIndicators: false,
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "same-origin" },
      ],
    }];
  },
};
export default config;
