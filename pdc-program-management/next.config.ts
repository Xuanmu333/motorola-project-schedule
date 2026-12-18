import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  output: "standalone",
  webpack(config, { isServer }) {
    if (isServer) config.resolve.alias["googleapis$"] = path.resolve("src/lib/google-runtime.mjs");
    return config;
  },
  turbopack: {},
};

export default nextConfig;
