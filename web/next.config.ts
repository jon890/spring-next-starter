import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 이미지에는 실행에 필요한 파일만 담는다. 켜면 `pnpm start` 를 쓸 수 없어 Dockerfile 만 켠다.
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
