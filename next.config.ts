import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fotos enviadas pelo painel passam pela Server Action.
  experimental: { serverActions: { bodySizeLimit: '9mb' } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
