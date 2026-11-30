import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    serverActions: {
      // Leave headroom for multipart/form-data boundaries and headers around
      // the actual file. The application still enforces a 100 MB file limit.
      bodySizeLimit: "110mb"
    }
  }
};

export default nextConfig;
