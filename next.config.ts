import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Don't let `next dev` write AI-agent instruction files (AGENTS.md) into the repo.
  agentRules: false,
  experimental: { agentUpgrade: false },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      // The admin and previews must never be indexed or framed by other sites.
      {
        source: '/(admin|preview)/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
