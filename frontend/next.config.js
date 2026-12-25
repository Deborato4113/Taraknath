/** @type {import('next').NextConfig} */
const nextConfig = {
  // The Docker image sets NEXT_OUTPUT=standalone to produce a small,
  // self-contained server. Normal `next build` (and Vercel) is unaffected.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,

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
