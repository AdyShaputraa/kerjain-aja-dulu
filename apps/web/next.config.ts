import path from "node:path";

import createNextIntlPlugin from "next-intl/plugin";

import { buildSecurityHeaders } from "./src/lib/security-headers";

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  output: "standalone",
  outputFileTracingRoot: path.join(process.cwd(), "../.."),
  transpilePackages: ["@kad/shared", "@kad/ui"],
  async headers() {
    const apiUrl = process.env["NEXT_PUBLIC_API_URL"] ?? "http://localhost:4000";
    const production = process.env.NODE_ENV === "production";
    const s3Url =
      process.env["NEXT_PUBLIC_S3_ENDPOINT"] ?? (production ? undefined : "http://localhost:9000");

    return [
      {
        source: "/:path*",
        headers: buildSecurityHeaders({ apiUrl, s3Url, production }),
      },
    ];
  },
};

const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
