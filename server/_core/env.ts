export const ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  // DATABASE_SSL=false desliga SSL (útil para Postgres local). Padrão: ligado em produção.
  databaseSsl:
    process.env.DATABASE_SSL !== undefined
      ? process.env.DATABASE_SSL !== "false"
      : process.env.NODE_ENV === "production",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  supabaseUrl: process.env.SUPABASE_URL ?? process.env.EXPO_PUBLIC_SUPABASE_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
};
