import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // GitHub Codespaces serves the dev server through a forwarded *.app.github.dev host.
  allowedDevOrigins: ['*.app.github.dev'],
};

export default nextConfig;
