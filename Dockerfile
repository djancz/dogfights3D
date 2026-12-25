# The game and its server in one image:
#   docker build -t dogfights3d .
# How to run it: docs/server.md

FROM node:24-alpine AS sources
WORKDIR /game
RUN corepack enable
COPY . .

FROM sources AS client
RUN pnpm install --frozen-lockfile --filter "@df3d/web..." && pnpm build

FROM sources AS server
RUN pnpm install --frozen-lockfile --prod --filter "@df3d/server..."

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /game
COPY LICENSE docs/ATTRIBUTIONS.md ./
COPY --from=server /game/package.json ./
COPY --from=server /game/node_modules ./node_modules
COPY --from=server /game/packages ./packages
COPY --from=server /game/apps/server ./apps/server
COPY --from=client /game/apps/web/dist ./apps/web/dist
USER node
EXPOSE 5188
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -q -O /dev/null "http://127.0.0.1:${DF3D_PORT:-5188}/health"
CMD ["node", "apps/server/src/main.ts"]
