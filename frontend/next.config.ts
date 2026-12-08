import type { NextConfig } from "next";

// Local development only: send /api/* to the FastAPI server started with uvicorn.
// In production, vercel.json routes /api/* to the backend service before Next.js
// sees the request, so this rewrite is not registered there.
const localApi = process.env.LOCAL_API_URL ?? "http://127.0.0.1:8000";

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
  async rewrites() {
    if (process.env.NODE_ENV !== "development") return [];
    return [{ source: "/api/:path*", destination: `${localApi}/api/:path*` }];
  },
};

export default nextConfig;
