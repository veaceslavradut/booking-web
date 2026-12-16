# syntax=docker/dockerfile:1
# SPA image: Vite build served by nginx, which also proxies /graphql to the BFF (same origin,
# so the httpOnly session cookie stays first-party). Build from the repository root:
#   docker build -f apps/web/Dockerfile -t booking-web .
#   docker build -f apps/web/Dockerfile --build-arg VITE_DEMO_MODE=true -t booking-web:demo .

ARG NODE_VERSION=26

# ---- Build: static files in apps/web/dist ----
FROM node:${NODE_VERSION}-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/bff/package.json apps/bff/
COPY apps/web/package.json apps/web/
COPY apps/e2e/package.json apps/e2e/
COPY packages/graphql/package.json packages/graphql/
RUN --mount=type=cache,target=/root/.npm \
    npm ci --workspace @booking-web/web --include-workspace-root --ignore-scripts --no-audit --no-fund
COPY tsconfig.base.json ./
COPY packages/graphql/ packages/graphql/
COPY apps/web/ apps/web/
# Baked into the bundle at build time (see apps/web/.env.example).
ARG VITE_DEMO_MODE=false \
    VITE_GRAPHQL_URL=/graphql \
    VITE_CURRENCY=EUR
ENV VITE_DEMO_MODE=${VITE_DEMO_MODE} \
    VITE_GRAPHQL_URL=${VITE_GRAPHQL_URL} \
    VITE_CURRENCY=${VITE_CURRENCY}
RUN npm run build --workspace @booking-web/web

# ---- Runtime: nginx as a non-root user, listening on 8080 ----
FROM nginxinc/nginx-unprivileged:1.29-alpine
# BFF_URL is read when the container starts (envsubst on the template); in demo mode the
# browser never calls /graphql, so the BFF does not have to exist.
# Only these variables are substituted, so no environment variable can clash with nginx's own.
ENV BFF_URL=http://bff:4000 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1 \
    NGINX_ENVSUBST_FILTER="^(BFF_URL|NGINX_LOCAL_RESOLVERS)$"
COPY --chmod=755 apps/web/nginx/30-real-ip.sh /docker-entrypoint.d/30-real-ip.sh
COPY apps/web/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY apps/web/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/healthz > /dev/null || exit 1
