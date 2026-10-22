# --- build: gera o site (web-dist) e o servidor empacotado (dist/server.cjs) ---
FROM node:22-slim AS build
WORKDIR /app

COPY package.json package-lock.json .npmrc ./
RUN npm ci --legacy-peer-deps

COPY . .

# Variáveis EXPO_PUBLIC_* são gravadas dentro do site na hora do build.
# (A chave "publishable" do Supabase é pública por natureza.)
ARG EXPO_PUBLIC_SUPABASE_URL
ARG EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
ENV EXPO_PUBLIC_SUPABASE_URL=$EXPO_PUBLIC_SUPABASE_URL \
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY \
    CI=1

RUN npm run build

# --- runtime: só o necessário, sem node_modules (o servidor vai empacotado) ---
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/dist ./dist
COPY --from=build /app/web-dist ./web-dist

EXPOSE 3000
CMD ["node", "dist/server.cjs"]
