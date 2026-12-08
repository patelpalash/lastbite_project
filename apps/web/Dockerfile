FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
RUN npm ci --no-audit --no-fund --workspace @lastbite/web --workspace @lastbite/contracts --include-workspace-root
COPY packages/contracts/tsconfig.json packages/contracts/tsconfig.json
COPY packages/contracts/src packages/contracts/src
COPY apps/web apps/web
RUN npm run build -w @lastbite/contracts && npm run build -w @lastbite/web

FROM nginx:stable-alpine AS runtime
ENV PORT=8080 BACKEND_URL=http://api:8080 NGINX_ENVSUBST_FILTER="^(PORT|BACKEND_URL)$"
COPY --chown=nginx:nginx --from=build /app/apps/web/dist /usr/share/nginx/html
COPY apps/web/default.conf.template /etc/nginx/templates/default.conf.template
EXPOSE 8080
