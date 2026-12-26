import type { NextConfig } from 'next';
const nextConfig: NextConfig = {
  transpilePackages: ['@mandab/config', '@mandab/domain', '@mandab/i18n', '@mandab/ui'],
  experimental: { cpus: 2, workerThreads: false },
};
export default nextConfig;
