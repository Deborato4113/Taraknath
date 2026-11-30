/** @type {import('next').NextConfig} */
const nextConfig = {
  // The Docker image sets NEXT_OUTPUT=standalone to produce a small,
  // self-contained server. Normal `next build` (and Vercel) is unaffected.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
};
module.exports = nextConfig;
