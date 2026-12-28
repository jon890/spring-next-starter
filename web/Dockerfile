# 이렇게 만든 까닭과 검사는 scripts/checks/check-images.ts 가 갖는다. Node 버전은 .tool-versions 와 같게 둔다. 검사가 맞춰 본다.
FROM node:24.24.0-alpine AS builder
WORKDIR /app

# pnpm 의 버전은 Corepack 이 package.json 의 packageManager 에서 읽는다.
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
ENV BUILD_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

FROM node:24.24.0-alpine
WORKDIR /app

# 기본 이미지가 만들어진 뒤에 나온 보안 수정을 받는다. 실행할 때 쓰지 않는 패키지 관리자는 뺀다.
RUN apk upgrade --no-cache \
  && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn-* /usr/local/bin/yarn*
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static
# public 폴더를 만들면 아래 줄을 켠다. standalone 에는 들어 있지 않다.
# COPY --from=builder --chown=node:node /app/public ./public
USER node

ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=3 \
  CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:3000/healthz"]

CMD ["node", "server.js"]
