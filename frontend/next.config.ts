import type { NextConfig } from "next";

/**
 * Configured with `output: 'export'` so the Next.js app compiles to static HTML/CSS/JS
 * in `frontend/out/`, enabling 100% free hosting on Firebase Hosting (Spark plan)
 * without Cloud Functions or Cloud Run.
 */
const nextConfig: NextConfig = {
  output: "export",
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
