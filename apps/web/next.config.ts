import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@velport/config", "@velport/widget-sdk", "@velport/validation"],
  poweredByHeader: false,
  async headers() {
    return [{
      source: "/((?!embed/widget/?$).*)",
      headers: [
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin" },
      ],
    }];
  },
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias ?? {}),
      ".js": [".ts", ".tsx", ".js"],
    };
    return config;
  },
};

export default nextConfig;
