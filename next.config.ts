import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["mongodb", "bcryptjs"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
