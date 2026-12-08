import type { NextConfig } from "next";

// Local development only: send /api/* to the FastAPI server started with uvicorn.
// In production, vercel.json routes /api/* to the backend service before Next.js
// sees the request, so this rewrite is not registered there.
const localApi = process.env.LOCAL_API_URL ?? "http://127.0.0.1:8000";

// Sites allowed to show /embed inside an iframe: the portfolio's three addresses.
// The portfolio runs on port 3001 in local development so both apps can run.
const PORTFOLIO_ORIGINS = [
  "https://vukung.me",
  "https://utkarsh-shirbhate-portfolio-website.vercel.app",
  "https://utkarshs.is-a.dev",
];
const DEV_ORIGINS = process.env.NODE_ENV === "development" ? ["http://localhost:3001"] : [];
const EMBED_ANCESTORS = ["'self'", ...PORTFOLIO_ORIGINS, ...DEV_ORIGINS].join(" ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    // A later rule overrides an earlier one with the same header key, so every
    // page blocks framing and /embed then allows only the portfolio.
    return [
      {
        source: "/:path*",
        headers: [{ key: "Content-Security-Policy", value: "frame-ancestors 'none'" }],
      },
      {
        source: "/embed",
        headers: [
          { key: "Content-Security-Policy", value: `frame-ancestors ${EMBED_ANCESTORS}` },
        ],
      },
    ];
  },
  async rewrites() {
    if (process.env.NODE_ENV !== "development") return [];
    return [{ source: "/api/:path*", destination: `${localApi}/api/:path*` }];
  },
};

export default nextConfig;
