import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the workspace root pinned so Turbopack does not walk up to the home folder.
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
