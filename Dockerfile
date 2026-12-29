FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --omit=dev --no-audit --no-fund
COPY apps/server/ apps/server/
COPY apps/simulator/ apps/simulator/
COPY scripts/smoke.mjs scripts/
USER node
CMD ["node", "apps/server/index.ts"]
