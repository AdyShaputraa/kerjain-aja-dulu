import path from "node:path";

import createNextIntlPlugin from "next-intl/plugin";

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: {
    agentUpgrade: false,
  },
  output: "standalone",
  outputFileTracingRoot: path.join(process.cwd(), "../.."),
  transpilePackages: ["@kad/shared", "@kad/ui"],
};

const withNextIntl = createNextIntlPlugin();

export default withNextIntl(nextConfig);
