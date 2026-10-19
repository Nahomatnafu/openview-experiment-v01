import type { NextConfig } from "next";

// Server runtime (no static export): sign-in, sessions and cloud routes need
// per-request cookies, Server Actions and route handlers.
const authPaths = ["/login", "/auth/:path*", "/accept-invite", "/account/:path*", "/account", "/operator/:path*", "/operator", "/spaces", "/spaces/:path*", "/api/spaces/:path*"];

const config: NextConfig = {
  outputFileTracingRoot: process.cwd(),
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Content-Type-Options", value: "nosniff" }],
      },
      ...authPaths.map((source) => ({
        source,
        headers: [
          // Invitation tokens and email-link hashes appear in these URLs.
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      })),
    ];
  },
};
export default config;
