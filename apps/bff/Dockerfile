# syntax=docker/dockerfile:1
# GraphQL BFF image. Build from the repository root (npm workspaces):
#   docker build -f apps/bff/Dockerfile -t booking-bff .

ARG NODE_VERSION=26

# ---- Dependencies: every workspace manifest, so `npm ci` matches the lockfile ----
FROM node:${NODE_VERSION}-alpine AS manifests
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/bff/package.json apps/bff/
COPY apps/web/package.json apps/web/
COPY apps/e2e/package.json apps/e2e/
COPY packages/graphql/package.json packages/graphql/

# ---- Build: compile TypeScript to dist/ ----
FROM manifests AS build
RUN --mount=type=cache,target=/root/.npm \
    npm ci --workspace @booking-web/bff --ignore-scripts --no-audit --no-fund
COPY tsconfig.base.json ./
COPY apps/bff/ apps/bff/
RUN npm run build --workspace @booking-web/bff

# ---- Production dependencies only ----
FROM manifests AS prod-deps
RUN --mount=type=cache,target=/root/.npm \
    npm ci --workspace @booking-web/bff --omit=dev --ignore-scripts --no-audit --no-fund

# ---- Runtime: plain Node.js, non-root ----
FROM node:${NODE_VERSION}-alpine
# Package managers are not needed at runtime: less to patch.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn* \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg
ENV NODE_ENV=production \
    NODE_OPTIONS=--enable-source-maps \
    PORT=4000
WORKDIR /app
COPY --from=prod-deps /repo/node_modules ./node_modules
COPY --from=build /repo/apps/bff/package.json ./apps/bff/
COPY --from=build /repo/apps/bff/dist ./apps/bff/dist
WORKDIR /app/apps/bff
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=3 \
    CMD wget -qO- "http://127.0.0.1:${PORT}/health" > /dev/null || exit 1
CMD ["node", "--import", "./dist/instrumentation.js", "dist/main.js"]
