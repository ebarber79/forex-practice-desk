/** @type {import('next').NextConfig} */
const nextConfig = {
  webpack: (config) => {
    config.module.rules.push({
      test: /\.html$/,
      type: "asset/source",
    });
    return config;
  },
  outputFileTracingIncludes: {
    "/": ["./index.html"],
  },
  async rewrites() {
    return [{ source: "/index.html", destination: "/" }];
  },
};

export default nextConfig;
