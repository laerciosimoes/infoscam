import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';
import { CLERK_PROXIED, frontendApiHost } from './lib/clerk-config';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

const dev = process.env.NODE_ENV === 'development';

/**
 * Clerk (accounts): the bare minimum it needs. With the Frontend API proxy (production instance)
 * clerk-js, its UI bundle and every API call come from our own origin under /__clerk, so 'self'
 * covers them; on the development instance the Frontend API host from the publishable key is named
 * explicitly. Plus: avatars (img.clerk.com), bot protection (Cloudflare Turnstile, script + iframe)
 * and the Web Worker clerk-js starts from a blob: URL.
 */
const clerkFapi = CLERK_PROXIED ? '' : frontendApiHost();
const clerkHost = clerkFapi ? ` https://${clerkFapi}` : '';
const turnstile = 'https://challenges.cloudflare.com';
if (!dev && !CLERK_PROXIED && !clerkFapi) {
  console.warn(
    '[next.config] NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ausente ou inválida: a CSP sai sem o host do Clerk e o login não vai carregar. ' +
      'Rode `vercel env pull apps/web/.env.local` antes de um build de produção.',
  );
}

/**
 * CSP: everything from our own origin. Next.js streams its RSC payload in inline <script> tags and
 * sets inline styles, so 'unsafe-inline' is kept for both (no nonce middleware: pages stay static).
 * Dev mode also needs 'unsafe-eval' for React's debugging tools.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}${clerkHost} ${turnstile}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://img.clerk.com",
  "font-src 'self' data:",
  `connect-src 'self'${clerkHost}${dev ? ' ws: wss:' : ''}`,
  `frame-src 'self' ${turnstile}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const nextConfig: NextConfig = {
  transpilePackages: ['@pegafraude/core', '@pegafraude/security-lab'],
  // sharp (LGPL binaries) is intentionally not installed; no image optimization needed.
  images: { unoptimized: true },
  poweredByHeader: false,
  // Clerk telemetry off everywhere: the provider gets telemetry={false}; the server SDK (proxy,
  // auth()) only reads this variable, so it is inlined at build time.
  env: { NEXT_PUBLIC_CLERK_TELEMETRY_DISABLED: '1' },
  turbopack: { root: repoRoot },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: csp },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
          { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
        ],
      },
    ];
  },
};

export default nextConfig;
