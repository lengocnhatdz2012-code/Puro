import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Legacy .doc extraction runs in a Node route handler; keep the parser out of the bundle.
  serverExternalPackages: ["word-extractor"],
};

export default nextConfig;
