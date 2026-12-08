FROM node:24-bookworm-slim AS manifests
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json

FROM manifests AS build
RUN npm ci --no-audit --no-fund --workspace @lastbite/api --workspace @lastbite/contracts --include-workspace-root
COPY packages/contracts/tsconfig.json packages/contracts/tsconfig.json
COPY packages/contracts/src packages/contracts/src
COPY apps/api/tsconfig.json apps/api/tsconfig.json
COPY apps/api/src apps/api/src
RUN npm run build -w @lastbite/contracts && npm run build -w @lastbite/api

FROM manifests AS production-deps
RUN npm ci --omit=dev --no-audit --no-fund --workspace @lastbite/api --workspace @lastbite/contracts

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY --chown=node:node --from=production-deps /app/node_modules ./node_modules
COPY --chown=node:node --from=production-deps /app/packages/contracts ./packages/contracts
COPY --chown=node:node --from=production-deps /app/apps/api ./apps/api
COPY --chown=node:node --from=build /app/packages/contracts/dist ./packages/contracts/dist
COPY --chown=node:node --from=build /app/apps/api/dist ./apps/api/dist
USER node
EXPOSE 8080
CMD ["node", "apps/api/dist/server.js"]
