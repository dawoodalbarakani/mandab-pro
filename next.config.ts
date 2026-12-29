import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["node:sqlite"],
  transpilePackages: ["@mandab/domain"],
};

export default nextConfig;
