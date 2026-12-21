import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The gingerbread house pages are static HTML in public/gingerbread-house/.
  // These rewrites serve them at clean URLs without a trailing index.html.
  async rewrites() {
    return [
      { source: "/gingerbread-house", destination: "/gingerbread-house/index.html" },
      { source: "/gingerbread-house/app", destination: "/gingerbread-house/app/index.html" },
      { source: "/gingerbread-house/story", destination: "/gingerbread-house/story/index.html" },
    ];
  },
};

export default nextConfig;
