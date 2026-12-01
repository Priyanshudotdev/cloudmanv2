FROM node:22-bookworm-slim AS base
WORKDIR /app

# Docker CLI for building/pushing user app images during deploy
COPY --from=docker:27-cli /usr/local/bin/docker /usr/local/bin/docker

# CA certs for TLS in corporate/proxied environments + bun + git + opencode for repo imports/analysis
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g bun@1.3.14 @opencode/cli@2.3.2

FROM base AS deps
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile || bun install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Avoid baking secrets; provide env at runtime
ENV NEXT_TELEMETRY_DISABLED=1
RUN bun run build

FROM base AS run
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/next.config.ts ./next.config.ts
COPY --from=build /app/.next ./.next
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/src ./src
COPY --from=build /app/tsconfig.json ./tsconfig.json
# Runtime data
RUN mkdir -p /app/data /app/workspaces
EXPOSE 3002
CMD ["bun", "run", "start"]
