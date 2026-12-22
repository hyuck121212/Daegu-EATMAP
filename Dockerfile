# 앱과 서버를 함께 실행한다. 회원 DB는 /data 볼륨에 남는다.
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4180 APP_DB=/data/app.sqlite
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/package.json /app/tsconfig.json ./
COPY server ./server
COPY src/lib/types.ts ./src/lib/types.ts
COPY data/eatmap.sqlite ./data/eatmap.sqlite
RUN mkdir /data && chown node:node /data /app/data
USER node
VOLUME /data
EXPOSE 4180
HEALTHCHECK --interval=30s CMD node -e "fetch('http://127.0.0.1:4180/Daegu-EATMAP/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "--import", "tsx", "server/index.ts"]
