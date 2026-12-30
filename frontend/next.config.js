/** @type {import('next').NextConfig} */
const nextConfig = {
  // The Docker image sets NEXT_OUTPUT=standalone to produce a small,
  // self-contained server. Normal `next build` (and Vercel) is unaffected.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,

  // Leaves room for lib/api.ts to wait for a sleeping backend during a build
  // (the default is 60 seconds per page).
  staticPageGenerationTimeout: 180,

  // Font files never change under the same name, so browsers can keep them.
  async headers() {
    return [
      {
        source: "/fonts/:file*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
};
module.exports = nextConfig;
