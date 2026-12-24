# --- build the React client ---
FROM node:22-slim AS build
WORKDIR /app
COPY package*.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm install
COPY . .
RUN npm run build

# --- runtime: API + static client on one origin ---
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/package*.json ./
COPY --from=build /app/server ./server
COPY --from=build /app/client/dist ./client/dist
RUN npm install --omit=dev -w server && mkdir -p /app/server/data && chown -R node:node /app/server/data
USER node
EXPOSE 3001
CMD ["node", "--disable-warning=ExperimentalWarning", "server/src/index.js"]
